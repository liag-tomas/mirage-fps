"""Blender patterns shared by the fitted garments and their in-game rig."""
from bisect import bisect_right
import json
from math import cos, exp, pi, sin


JACKET_PROFILE = (
    (.880,.151,.103,.098),(.922,.172,.111,.107),(.983,.163,.109,.119),
    (1.048,.171,.118,.118),(1.130,.181,.118,.121),(1.208,.195,.123,.129),
    (1.303,.214,.133,.133),(1.385,.227,.125,.117),(1.424,.234,.113,.107),
    (1.455,.216,.103,.093),(1.484,.171,.096,.087),(1.505,.110,.082,.077),
    (1.536,.072,.063,.063),
)

# Ankle layers are in the ankle/boot mount frame. The ends tuck below the
# padded rim. The middle rows turn the fabric inward above the leather.
ANKLE_CUFF = (
    (.221,.057,.058,.032,-.005),(.212,.061,.058,.067,-.004),
    (.204,.054,.055,.056,-.003),(.194,.049,.051,.051,-.002),
    (.184,.045,.046,.033,-.001),(.171,.041,.043,.026,0),
    (.149,.037,.039,.013,0),
)

# Position along the upper arm, cross-section, and how firmly the cloth is
# sewn to the shirt. The outer sleeve follows the arm while the seam is pinned.
SLEEVE_YOKE = (
    (0,.059,.058,1),(.052,.065,.061,.79),(.108,.070,.064,.51),
    (.175,.072,.067,.25),(.252,.073,.068,.05),(.355,.072,.067,0),
    (.500,.069,.064,0),(.655,.064,.059,0),(.770,.060,.055,0),
)

TAU = 2*pi
SIDES = 64
DENSITY = 4
PROFILE_HEIGHTS = [row[0] for row in JACKET_PROFILE]


def lerp(a, b, t):
    return a + (b-a)*t


def torso_point(y, angle):
    i = max(0, min(len(JACKET_PROFILE)-2, bisect_right(PROFILE_HEIGHTS,y)-1))
    a,b = JACKET_PROFILE[i],JACKET_PROFILE[i+1]
    before,after = JACKET_PROFILE[max(0,i-1)],JACKET_PROFILE[min(len(JACKET_PROFILE)-1,i+2)]
    width = b[0]-a[0]
    t = (y-a[0])/width
    t2,t3 = t*t,t*t*t
    values = []
    for field in range(1,4):
        tangent_a=width*(b[field]-before[field])/(b[0]-before[0])
        tangent_b=width*(after[field]-a[field])/(after[0]-a[0])
        values.append((2*t3-3*t2+1)*a[field]+(t3-2*t2+t)*tangent_a+
                      (-2*t3+3*t2)*b[field]+(t3-t2)*tangent_b)
    w,front,back = values
    s,c = sin(angle),cos(angle)
    f,r,lat = max(0,c),max(0,-c),abs(s)
    tension = exp(-((y-1.016)/.141)**2) + .78*exp(-((y-1.272)/.102)**2)*lat**4
    fold = (.0058*sin(81*(y-.99)+3.8*s+1.2*cos(3*angle)) +
            .0029*sin(145*y-4.4*s+sin(6*angle)))*tension
    abdomen = .009*f**4*exp(-((y-1.083)/.148)**2)
    sternum = -.0055*f**14*exp(-((y-1.318)/.105)**2)
    shoulder = .006*lat**3*sin(lat*2.5)*exp(-((y-1.444)/.06)**2)
    scapula = .009*r**3*lat**1.4*exp(-((y-1.357)/.129)**2)
    return (s*(w+fold),y,c*(front if c>=0 else back)+abdomen+sternum+shoulder-scapula+c*fold)


def armhole(angle):
    # The upper seam runs over the deltoid and the lower edge narrows
    # into the armpit. The rear half is slightly higher than the front.
    c,s = cos(angle),sin(angle)
    return (1.404+(.073 if c>=0 else .085)*c-.006*s,
            pi/2-(.676-.140*max(0,-c))*s)


def jacket_pattern():
    vertices,faces,uv = [],[],[]

    def vertex(y, angle):
        vertices.append(torso_point(y,angle))
        return len(vertices)-1

    def face(corners, coordinates):
        faces.append(tuple(corners))
        uv.append(tuple((angle/TAU*3,y*6) for y,angle in coordinates))

    heights=[lerp(a,b,j/DENSITY) for a,b in zip(PROFILE_HEIGHTS,PROFILE_HEIGHTS[1:])
             for j in range(DENSITY)]+[PROFILE_HEIGHTS[-1]]
    lower,upper=6*DENSITY,10*DENSITY
    windows=((8,24),(40,56))
    grid={}
    for row,y in enumerate(heights):
        for j in range(SIDES):
            if lower<row<upper and any(a<j<b for a,b in windows):
                continue
            grid[row,j]=vertex(y,j/SIDES*TAU)
    for row,y in enumerate(heights[:-1]):
        for j in range(SIDES):
            if lower<=row<upper and any(a<=j<b for a,b in windows):
                continue
            nxt=(j+1)%SIDES
            low,high=j/SIDES*TAU,(j+1)/SIDES*TAU
            face((grid[row,j],grid[row,nxt],grid[row+1,nxt],grid[row+1,j]),
                 ((y,low),(y,high),(heights[row+1],high),(heights[row+1],low)))
    for row,order in ((0,range(SIDES-1,-1,-1)),(len(heights)-1,range(SIDES))):
        corners=[grid[row,j] for j in order]
        faces.append(tuple(corners))
        uv.append(tuple((vertices[i][0]*6,vertices[i][2]*6) for i in corners))

    fits={}
    for sign in (-1,1):
        lo,hi=windows[0]
        middle=(lo+hi)//2
        # Each side uses the same perimeter measured from top to front.
        border=([(upper,j) for j in range(middle,lo,-1)] +
                [(row,lo) for row in range(upper,lower,-1)] +
                [(lower,j) for j in range(lo,hi)] +
                [(row,hi) for row in range(lower,upper)] +
                [(upper,j) for j in range(hi,middle,-1)])
        edge=[(heights[row],sign*j/SIDES*TAU) for row,j in border]
        hole=[(y,sign*a) for y,a in (armhole(i/len(border)*TAU) for i in range(len(border)))]
        previous=[grid[row,(j*sign)%SIDES] for row,j in border]
        prior=edge
        for t in (.28,.56,.79,1):
            params=[(lerp(y,ay,t),lerp(a,aa,t)) for (y,a),(ay,aa) in zip(edge,hole)]
            inner=[vertex(*q) for q in params]
            for i in range(len(inner)):
                n=(i+1)%len(inner)
                corners=(previous[i],previous[n],inner[n],inner[i])
                coords=(prior[i],prior[n],params[n],params[i])
                x,y,z=vertices[corners[0]]
                _,yb,zb=vertices[corners[1]]
                _,yc,zc=vertices[corners[2]]
                if sign*((yb-y)*(zc-z)-(zb-z)*(yc-y))<0:
                    corners,coords=corners[::-1],coords[::-1]
                face(corners,coords)
            previous,prior=inner,params
        fits[sign]=[vertices[i] for i in inner]
    return vertices,faces,uv,fits


def sleeve_seams():
    # Sleeve rings start on local +X with local +Z towards the front in
    # both poses. The negative shoulder runs down first in that frame.
    _,_,_,holes=jacket_pattern()
    positive=holes[1]
    negative=holes[-1]
    half=len(negative)//2
    return {"negative":[negative[(half-i)%len(negative)] for i in range(len(negative))],
            "positive":positive}


def write_fit(directory):
    seams={side:[[round(value,7) for value in point] for point in points]
           for side,points in sleeve_seams().items()}
    data={"armholes":seams,"shoulderBands":SLEEVE_YOKE,"ankleCuffs":ANKLE_CUFF}
    (directory/"garment-fit.json").write_text(json.dumps(data,separators=(",",":"))+"\n",encoding="utf-8")

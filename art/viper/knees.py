"""Contoured textile backing and molded knee cups for VIPER."""

from math import cos, exp, pi, sin, sqrt

from carrier import stitched
from materials import finish

# Positive X means outside of the leg before the outline is mirrored.
BACKING = (
    (.007, .076), (.033, .072), (.056, .055), (.066, .025), (.067, -.012),
    (.058, -.045), (.036, -.067), (.009, -.074), (-.024, -.071),
    (-.048, -.055), (-.060, -.029), (-.062, .004), (-.054, .037),
    (-.034, .064), (-.010, .075),
)

CUP = (
    (.007, .063), (.029, .061), (.047, .047), (.056, .022), (.057, -.010),
    (.049, -.038), (.030, -.055), (.009, -.064), (-.019, -.062),
    (-.040, -.048), (-.050, -.030), (-.052, -.002), (-.044, .029),
    (-.029, .050), (-.008, .061),
)


def outline(points, fraction):
    t = (fraction % 1) * len(points)
    i = int(t)
    f = t - i
    a, b, c, d = (points[(i + delta) % len(points)] for delta in (-1, 0, 1, 2))
    return tuple(.5 * ((2 * p) + (-m + q) * f + (2*m - 5*p + 4*q - r) * f*f
                       + (-m + 3*p - 3*q + r) * f*f*f)
                 for m, p, q, r in zip(a, b, c, d))


def knee_surface(x, y):
    # The joint is behind the slot origin. At the sides the cloth recedes
    # towards it rather than leaving the backing on a single flat plane.
    return .077 * sqrt(max(.13, 1 - (x/.082)**2 - (y/.181)**2)) - .062


def cup_depth(x, y, r):
    # A broad pressure-bearing dome blends into shallow side recesses.
    crown = .010 * max(0, 1 - ((x-.004)/.051)**2 - ((y-.004)/.071)**2)
    return_offset = .009 + .0054 * (1-r*r)
    flex_line = .0014 * exp(-((y+.029-2.5*x*x)/.005)**2) * exp(-(x/.044)**6)
    return knee_surface(x, y) + return_offset + crown - flex_line


def build_knee(name, side, materials):
    # Imported here so build_legs can select this model without an import cycle.
    from legs import curve, grid, mesh, pad

    parts = []
    tape = finish("Knee cuff herringbone binding", "#55584c", .92, surface="nylon")
    thread = finish("Knee cuff double topstitch", "#737260", .95, surface="cloth")
    edge = finish("Molded cup chamfer and wear", "#505853", .60, surface="polymer")

    def shape(profile, depth, u, radius, lift=0):
        px, py = outline(profile, u)
        x = .003 + (px-.003)*radius
        y = .004 + (py-.004)*radius
        return side*x, y, depth(x,y,radius)+lift

    def cushion_depth(x,y,r):
        stitch_pull = .0009*cos(y*176 + x*93)*r**4
        return knee_surface(x,y) + .0050 + .0026*exp(-((r-.84)/.14)**2) + stitch_pull

    def cushion(u,v):
        return shape(BACKING,cushion_depth,u,v)

    def cup(u,v):
        return shape(CUP,cup_depth,u,v)

    def disk(label, surface, mat, rings, segments=64):
        verts=[surface(0,0)]
        verts.extend(surface(i/segments,r) for r in rings for i in range(segments))
        faces=[]
        for i in range(segments):
            j = (i+1)%segments
            faces.append((0,i+1,j+1)[::-side])
            for level in range(len(rings)-1):
                a=1+level*segments+i
                b=1+level*segments+j
                faces.append((a,a+segments,b+segments,b)[::-side])
        coords=[(.5+x*6.6,.5+y*6.1) for x,y,_ in verts]
        return mesh(name+" "+label,verts,faces,mat,coords)

    parts.append(disk("shaped neoprene base",cushion,materials["woven"],
                      (.14,.28,.43,.56,.70,.82,.91,1)))
    # The foam border folds inward around a thin binding. Its contact surface
    # is behind the finished edge so it sits inside the trousers.
    def binding(u,v):
        x,y,z=cushion(u,.966+.034*sin(pi*v))
        return x,y,z-.008*v+.0015*sin(pi*v)

    parts.append(grid(name+" rolled herringbone edge",binding,tape,64,5,reverse=side<0,uv_scale=(4,1)))
    for r in (.885,.945):
        edge_points=[shape(BACKING,cushion_depth,j/40,r,.00055) for j in range(40)]
        parts.append(stitched(name+" perimeter stitches",edge_points,thread,
                              pitch=.0075,seam=.00052,closed=True))

    parts.append(disk("molded low-profile patella cup",cup,materials["shell"],
                      (.11,.23,.34,.46,.56,.66,.74,.81,.86,.90,.94,.975,1)))

    def chamfer(u,v):
        x,y,z=cup(u,.962+.038*sin(.5*pi*v))
        return x,y,z+.0006-.0037*v

    parts.append(grid(name+" narrow radiused polymer edge",chamfer,edge,64,5,reverse=side<0,uv_scale=(1.5,1)))
    # A shallow raised shoulder protects the soft upper margin from abrasion.
    def shoulder(u,v):
        a=-.125+.263*u
        r=.808+.141*v
        return shape(CUP,cup_depth,a,r,.0015*sin(pi*u)*sin(pi*v)+.00042)

    parts.append(grid(name+" upper abrasion shoulder",shoulder,edge,24,7,reverse=side<0))

    # Captive fasteners lie in faced recesses slightly above the local surface.
    for angle,radius in ((.185,.79),(.336,.80),(.668,.80),(.818,.79)):
        x,y,z=cup(angle,radius)
        base_mat=materials["rubber"]
        parts.append(pad(name+" inset cup anchor",(x,y,z+.0003),(.012,.0086,.0034),.0028,base_mat))
        parts.append(pad(name+" flush anchor head",(x,y,z+.0018),(.006,.0048,.0017),
                         .0016,materials["hardware"]))
        parts.append(pad(name+" anchor drive mark",(x,y,z+.0027),(.0036,.00065,.00075),
                         .00028,base_mat))

    # Two short elastic tabs run from each molded wing into the fabric at the
    # sides of the knee. Keep the back of the crease clear when the leg folds.
    for wing in (-1,1):
        for h in (-.040,.036):
            arc_start=.57 if h < 0 else .54

            def tab(u,v,lift=0):
                a=arc_start + (1.62-arc_start)*u
                lat=(.074+.002*sin(pi*u))*sin(a)+lift*sin(a)
                width=.021-.004*u
                z=(.080+.005*sin(pi*u)+lift)*cos(a)-.062
                bend=(.009 if h < 0 else -.006)*u
                return wing*lat, h+(v-.5)*width+bend+.0014*sin(pi*u)*cos(2*pi*v), z

            parts.append(grid(name+" tensioned retainer",tab,materials["strap"],
                              23,5,reverse=wing<0,uv_scale=(2,1)))
            for v in (.12,.88):
                parts.append(curve(name+" retainer selvage",[tab(i/20,v,.00057) for i in range(21)],
                                   .00072,tape,resolution=1))
            x,y,z=tab(.59,.5,.001)
            turn=-wing*1.13
            parts.append(pad(name+" flush ladder-lock body",(x,y,z),(.024,.026,.008),
                             .0033,materials["shell"],turn))
            # Open weave and buckle bar suggest the path of the textile.
            for dv in (-.0065,.0065):
                x,y,z=tab(.59,.5,.005)
                parts.append(pad(name+" recessed ladder-lock groove",(x,y+dv,z),
                                 (.015,.0033,.0023),.0013,materials["rubber"],turn))
    return parts

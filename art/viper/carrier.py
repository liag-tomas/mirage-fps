"""Original torso, plate carrier and field pack for the MIRAGE VIPER."""

from math import cos, exp, pi, sin, sqrt

import bpy
from mathutils import Vector

from materials import finish


TAU = 2 * pi


def point(game):
    x, y, z = game
    return x, -z, y


def mesh(name, vertices, faces, material, uv=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata([point(p) for p in vertices], [], faces)
    data.update()
    model = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(model)
    data.materials.append(material)
    if uv:
        coords = data.uv_layers.new(name="Fabric")
        for polygon, corners in zip(data.polygons, uv):
            for loop, coord in zip(polygon.loop_indices, corners):
                coords.data[loop].uv = coord
    for polygon in data.polygons:
        polygon.use_smooth = True
    return model


def catmull(a, b, c, d, t):
    return b + .5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (-a + 3*b - 3*c + d)))


def spline(points, steps=4, closed=False):
    points = [Vector(p) for p in points]
    count = len(points)
    def at(i):
        return points[i % count] if closed else points[min(max(0, i), count-1)]
    output = [
        catmull(at(i-1), at(i), at(i+1), at(i+2), j/steps)
        for i in range(count if closed else count-1)
        for j in range(steps)
    ]
    if not closed:
        output.append(points[-1])
    return output


def tube_network(name, paths, radius, material, sides=6):
    vertices, faces, uv = [], [], []
    for path in paths:
        if len(path) < 2:
            continue
        path = [Vector(p) for p in path]
        base = len(vertices)
        travel = 0
        for i, p in enumerate(path):
            tangent = (path[min(i+1, len(path)-1)] - path[max(i-1, 0)]).normalized()
            normal = Vector((0, 1, 0)).cross(tangent)
            if normal.length_squared < .01:
                normal = Vector((1, 0, 0)).cross(tangent)
            normal.normalize()
            axis = tangent.cross(normal)
            if i:
                prior = travel
                travel += (p-path[i-1]).length
            for k in range(sides):
                a = TAU*k/sides
                vertices.append(p + radius * (cos(a)*normal + sin(a)*axis))
                if i:
                    j = base+(i-1)*sides + k
                    q = base+(i-1)*sides+(k+1) % sides
                    faces.append((j, q, q+sides, j+sides))
                    uv.append(((k/sides,prior*11),((k+1)/sides,prior*11),
                               ((k+1)/sides,travel*11),(k/sides,travel*11)))
    if faces:
        return mesh(name, vertices, faces, material, uv)
    return None


def stitched(name, points, material, pitch=.008, seam=.001, closed=False):
    path = spline(points, 7, closed)
    if closed:
        path += [path[0]]
    runs = [.0]
    for a, b in zip(path, path[1:]):
        runs.append(runs[-1]+(b-a).length)
    edge = 1
    def sample(t):
        nonlocal edge
        while edge < len(runs)-1 and runs[edge] < t:
            edge += 1
        return path[edge-1].lerp(path[edge], (t-runs[edge-1])/max(.00001, runs[edge]-runs[edge-1]))
    stitches = []
    for i in range(int(runs[-1]/pitch)):
        t = i*pitch+.002
        stitches.append([sample(t), sample(t+pitch*.46)])
    return tube_network(name, stitches, seam, material, 5)


def ring_stack(name, rings, material, section, resolution=36, caps=True):
    vertices = [section(row, TAU*j/resolution) for row in rings for j in range(resolution)]
    uv, faces = [], []
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for j in range(resolution):
            m = i*resolution+j
            n = i*resolution+(j+1) % resolution
            faces.append((m, n, n+resolution, m+resolution))
            ua, ub = j/resolution*3, (j+1)/resolution*3
            va, vb = a[0]*6, b[0]*6
            uv.append(((ua,va),(ub,va),(ub,vb),(ua,vb)))
    if caps:
        for offset, order in ((0, reversed(range(resolution))),((len(rings)-1)*resolution,range(resolution))):
            cap = [offset+j for j in order]
            faces.append(tuple(cap))
            uv.append(tuple((vertices[j][0]*6,vertices[j][2]*6) for j in cap))
    return mesh(name, vertices, faces, material, uv)


def sample_profiles(rings, steps):
    count = len(rings)
    def at(i):
        return rings[min(count-1,max(i,0))]
    return [
        tuple(catmull(a,b,c,d,j/steps) for a,b,c,d in zip(at(i-1),at(i),at(i+1),at(i+2)))
        for i in range(count-1)
        for j in range(steps)
    ] + [rings[-1]]


def fabric_torso(m):
    # Cross sections are a clothed rib cage, scapula, waist and arm-hole.
    rings = [(.880,.151,.103,.098),(.922,.172,.111,.107),(.983,.163,.109,.119),
             (1.048,.171,.118,.118),(1.130,.181,.118,.121),(1.208,.195,.123,.129),
             (1.303,.214,.133,.133),(1.385,.227,.125,.117),(1.424,.234,.113,.107),
             (1.455,.216,.103,.093),(1.484,.171,.096,.087),(1.505,.110,.082,.077),
             (1.536,.072,.063,.063)]
    def section(row, a):
        y, w, f, b = row
        s, c = sin(a), cos(a)
        front = max(0,c)
        rear = max(0,-c)
        lat = abs(s)
        # Midriff gathers are strongest beside the belt and under the armholes.
        tension = exp(-((y-1.016)/.141)**2) + .78*exp(-((y-1.272)/.102)**2)*lat**4
        folds = (.0058 * sin(81*(y-.99)+3.8*s+1.2*cos(3*a))
                 + .0029 * sin(145*y - 4.4*s + sin(6*a))) * tension
        abdomen = .009*front**4*exp(-((y-1.083)/.148)**2)
        sternum = -.0055*front**14*exp(-((y-1.318)/.105)**2)
        shoulder = .006*lat**3*sin(lat*2.5)*exp(-((y-1.444)/.06)**2)
        scapula = .009*rear**3*lat**1.4*exp(-((y-1.357)/.129)**2)
        return (s*(w+folds),y,
                c*(f if c>=0 else b) + abdomen + sternum + shoulder - scapula + c*folds)
    ring_stack("Anatomical combat jacket",sample_profiles(rings,4),m["shirt"],section,56)
    for side in (-1,1):
        front = [(side*.065,1.499,.059),(side*.131,1.475,.079),(side*.185,1.44,.079),
                 (side*.208,1.398,.067),(side*.201,1.341,.077),(side*.173,1.282,.082)]
        back = [(side*.065,1.499,-.057),(side*.128,1.476,-.072),(side*.177,1.441,-.078),
                (side*.207,1.397,-.070),(side*.197,1.34,-.085)]
        tube_network("Flat-felled shirt joins", [spline(front),spline(back)],.0017,m["shirtDark"])


def panel(name, outline, material, bulge=.011, back=False):
    rim = spline(outline,4,True)
    center = sum(rim, Vector((0,0,0)))/len(rim)
    direction = -1 if back else 1
    ring_scales = (1,.95,.83,.63,.38,.14)
    vertices, faces = [], []
    for level, radius in enumerate(ring_scales):
        for p in rim:
            v = center.lerp(p,radius)
            v.z += direction * bulge * sqrt(max(0,1-radius*radius)) - direction*(.003 if not level else 0)
            vertices.append(v)
    count=len(rim)
    for i in range(len(ring_scales)-1):
        for j in range(count):
            a=i*count+j
            b=i*count+(j+1)%count
            faces.append((a,b,b+count,a+count))
    faces.append(tuple(range(len(vertices)-count,len(vertices))))
    # Each outline may be authored clockwise or counterclockwise.
    va,vb,vc = (vertices[j] for j in faces[0][:3])
    if (vb-va).cross(vc-va).z * direction < 0:
        faces = [f[::-1] for f in faces]
    uv = [tuple((vertices[j].x*7,vertices[j].y*7) for j in face) for face in faces]
    return mesh(name,vertices,faces,material,uv)


def ribbon(name, path, width, material, stitches=None, across=(1,0,0)):
    points = spline(path,5)
    preferred = Vector(across)
    vertices, faces, uv = [], [], []
    edges = [[],[]]
    for i, p in enumerate(points):
        tangent = (points[min(i+1,len(points)-1)] - points[max(0,i-1)]).normalized()
        sideways = (preferred - tangent*preferred.dot(tangent)).normalized()
        normal = sideways.cross(tangent)
        for j in range(5):
            q = (j-2)/2
            v = p + q*width*.5*sideways + normal*(.0025 if abs(q)<.8 else 0)
            vertices.append(v)
            if abs(q)==1:
                edges[j//4].append(v + normal*.0015 - q*sideways*.002)
            if i and j:
                q1=(i-1)*5+j-1
                faces.append((q1,q1+1,q1+6,q1+5))
                uv.append((((j-1)/4,(i-1)*.13),(j/4,(i-1)*.13),(j/4,i*.13),((j-1)/4,i*.13)))
    strip = mesh(name,vertices,faces,material,uv)
    solid = strip.modifiers.new("Rolled fabric edge","SOLIDIFY")
    solid.thickness = .0026
    if stitches:
        for edge in edges:
            stitched(name+" edge stitch", edge[::2]+[edge[-1]],stitches,.007,.00067)
    return strip


def pouch(name, x, y, z, w, h, d, m, material, yaw=0, mode="front"):
    # The soft exterior only rounds at filled corners and pulls in at seams.
    c,s = cos(yaw),sin(yaw)
    def local(p):
        u,v,r=p
        return (x+c*u+s*r,y+v,z-s*u+c*r)
    rows = [(-.5,.72,.60),(-.482,.93,.82),(-.42,1,.99),(-.24,1.012,1.03),
            (0,.996,1.024),(.24,.975,1),(.40,.92,.90),(.49,.81,.72),(.502,.62,.47)]
    def section(row,a):
        f,wf,df=row
        sa,ca=sin(a),cos(a)
        wrinkle=1+.022*sin(13*f+4*sa)+.018*sin(28*f+2*ca)
        u=.5*w*wf*(1 if sa>=0 else -1)*abs(sa)**.58*wrinkle
        r=.5*d*df*(1 if ca>=0 else -1)*abs(ca)**.61*wrinkle
        return local((u,h*f,r))
    ring_stack(name,sample_profiles(rows,2),material,section,32)
    if mode=="zip":
        seam = [(-w*.4,h*.16,d*.42),(-w*.28,h*.34,d*.48),(0,h*.365,d*.49),
                (w*.30,h*.31,d*.47),(w*.41,h*.13,d*.43)]
        path = [local(p) for p in seam]
        tube_network(name+" zipper tape",[spline(path)],.0032,m["binding"])
        stitched(name+" zipper teeth",path,m["hardware"],.006,.0010)
        ux,uy,uz=seam[-1]
        tube_network(name+" zipper pull",[spline([local(p) for p in [(ux,uy,uz+.005),(ux-.003,uy-.013,uz+.009),
                                                                    (ux-.002,uy-.028,uz+.007)]])],.0023,m["polymer"])
        return
    # Separate overlapping flap, thumb loop and twin seams at the gusset.
    cover=[(-w*.44,h*.43,d*.35),(-w*.42,h*.18,d*.52+.003),(-w*.31,h*.10,d*.52+.003),
           (0,h*.065,d*.53+.003),(w*.32,h*.13,d*.52+.003),(w*.43,h*.23,d*.52+.003),
           (w*.42,h*.44,d*.35),(0,h*.480,d*.54)]
    outer=[local(p) for p in cover]
    panel(name+" flap",outer,m["binding"],.003,abs(yaw)>1.6)
    edge=spline(outer,5,True)
    tube_network(name+" flap binding",[edge+[edge[0]]],.0017,m["binding"])
    stitch=[local((u*.91,v*.94,r+.0026)) for u,v,r in cover]
    stitched(name+" flap stitching",stitch,m["thread"],.007,.00058)
    if mode=="front":
        play=[local((0,h*.13,d*.53+.006)),local((0,h*.035,d*.5+.009)),local((0,-h*.024,d*.5+.006))]
        ribbon(name+" thumb tab",play,w*.26,m["webbing"])
        for side in (-1,1):
            path=[local((side*w*.365,v,d*.475+.002)) for v in (-h*.445,-h*.26,0,h*.12)]
            stitched(name+" gusset seam",path,m["thread"],.008,.00056)


def hardware(name, material, location, size, radius=.004, yaw=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=point(location))
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=(size[0],size[2],size[1])
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.rotation_euler.z=yaw
    obj.data.materials.append(material)
    bevel=obj.modifiers.new("Machined corners","BEVEL")
    bevel.width=radius
    bevel.segments=3
    bevel.harden_normals=True
    return obj


def front_carrier(m):
    outline=[(-.161,1.087,.135),(-.158,1.20,.143),(-.176,1.319,.128),(-.147,1.383,.120),
             (-.105,1.429,.118),(-.071,1.408,.126),(0,1.382,.139),(.073,1.411,.132),
             (.116,1.418,.114),(.151,1.371,.120),(.169,1.307,.131),(.157,1.195,.143),(.159,1.087,.137),(0,1.070,.153)]
    panel("Contoured front plate bag",outline,m["carrier"],.024)
    edge=spline(outline,5,True)
    tube_network("Front load bearing piping",[edge+[edge[0]]],.0033,m["binding"])
    sewn=[(x*.965,1.25+(y-1.25)*.970,z+.0035) for x,y,z in outline]
    stitched("Front perimeter stitching",sewn,m["thread"],.008,.00073,True)
    for side in (-1,1):
        strap=[(side*.093,1.339,.156),(side*.101,1.396,.145),(side*.130,1.452,.101),
               (side*.133,1.487,.033),(side*.133,1.491,-.057),(side*.123,1.449,-.116),
               (side*.114,1.378,-.148)]
        ribbon("Padded over-shoulder harness",strap,.050,m["binding"],m["thread"])
        ribbon("Shoulder compression webbing",[(x,y+.003,z+.005) for x,y,z in strap[:4]],.022,m["webbing"])
        hardware("Shoulder quick release",m["polymer"],(side*.112,1.414,.147),(.034,.032,.014),.006)
        hardware("Anodized shoulder release latch",m["hardware"],(side*.112,1.414,.155),(.019,.015,.004),.002)
    for row in range(3):
        y=1.22+row*.027
        path=[(-.136,y,.151),(-.070,y+.002,.159),(.004,y,.165),(.072,y+.001,.161),(.132,y,.150)]
        ribbon("Sewn modular front webbing",path,.014,m["webbing"],across=(0,-1,0))
        for x in (-.114,-.065,-.017,.032,.081,.123):
            z=.164-.65*x*x
            stitched("Front webbing bar tack",[(x,y-.005,z),(x,y+.006,z)],m["thread"],.004,.00066)
    for x,y,w,h,d,yaw in ((-.099,1.151,.059,.142,.064,-.09),(-.033,1.148,.061,.149,.064,-.035),
                           (.033,1.144,.061,.145,.062,.04)):
        pouch("Soft stack retention pocket",x,y,.189,w,h,d,m,m["pouch"],yaw)
    pouch("Utility tear-away pouch",.112,1.153,.181,.091,.118,.076,m,m["pack"],.20,"zip")
    pouch("Lower field dressing pocket",.032,1.031,.143,.215,.083,.071,m,m["binding"],0,"zip")
    pouch("Admin sleeve",.047,1.315,.163,.143,.056,.027,m,m["pouch"],.026,"zip")
    # Recessed field badge, embroidered with the game's fictional group name.
    marker=[(-.081,1.355,.153),(.006,1.355,.163),(.004,1.382,.158),(-.082,1.382,.153)]
    panel("GPE identification tape",marker,m["patch"],.002)
    stitched("Identification edge stitch",marker,m["binding"],.006,.00057,True)
    letters=[
        [(.85,1),(.15,1),(0,.82),(0,.16),(.18,0),(.84,0),(.84,.46),(.55,.46)],
        [(0,0),(0,1),(.69,1),(.88,.81),(.88,.63),(.69,.48),(0,.48)],
        [(.86,1),(0,1),(0,0),(.86,0)],[(0,.52),(.67,.52)]
    ]
    paths=[]
    for i,glyph in [(0,letters[0]),(1,letters[1]),(2,letters[2]),(2,letters[3])]:
        paths.append([(-.071+.020*i+.013*u,1.360+.016*v,.156+.003*i) for u,v in glyph])
    tube_network("Stitched GPE letters",paths,.00095,m["ink"])
    # Small body radio on a harness strap, with muted screen and flexible lead.
    hardware("Field radio shell",m["polymer"],(-.145,1.300,.161),(.046,.091,.028),.006,-.12)
    hardware("Field radio LCD",m["display"],(-.146,1.319,.177),(.029,.018,.004),.003,-.09)
    tube_network("Radio speaker grille",[
        [(-.160,1.281+i*.005,.177),(-.136,1.282+i*.005,.177)] for i in range(4)
    ],.00092,m["hardware"])
    tube_network("Radio aerial",[[(-.151,1.346,.154),(-.156,1.396,.144),(-.161,1.435,.131)]],.0027,m["polymer"])
    lead=[(-.150,1.334,.164),(-.176,1.372,.150),(-.164,1.436,.104),(-.162,1.477,.018),(-.156,1.484,-.041)]
    tube_network("Harness comms cable",[spline(lead)],.0029,m["polymer"],8)


def belt_and_pack(m):
    belt=[(.935,.164,.116),(.943,.177,.127),(.971,.180,.133),(.990,.174,.124),(.995,.167,.119)]
    def section(row,a):
        y,w,d=row
        return (sin(a)*w, y + .006*sin(a)-.008*cos(a), cos(a)*d)
    ring_stack("Anatomical reinforced duty belt",belt,m["webbing"],section,48,False)
    for row in (belt[1],belt[-2]):
        stitched("Belt edge topstitch",[section(row,TAU*i/24) for i in range(24)],m["thread"],.008,.00063,True)
    hardware("Belt clasp padded housing",m["polymer"],(-.045,.962,.134),(.061,.032,.012),.004)
    hardware("Belt clasp inset latch",m["hardware"],(-.045,.962,.141),(.038,.018,.006),.0025)
    pouch("Rear hip equipment pouch",.190,.980,-.041,.079,.109,.093,m,m["pouch"],1.28,"zip")
    pouch("Rear hip organizer",-.189,.978,-.055,.082,.108,.081,m,m["pack"],-1.58,"zip")
    for side in (-1,1):
        for i in range(3):
            y=1.11+i*.024
            path=[(side*.141,y,.137),(side*.181,y+.002,.093),(side*.188,y+.003,.022),
                  (side*.177,y+.005,-.059),(side*.140,y+.007,-.116)]
            ribbon("Cummerbund woven retention rows",path if side==-1 else path[::-1],.018,m["webbing"],
                   across=(0,1,0))
    back=[(-.154,1.107,-.120),(-.164,1.192,-.137),(-.176,1.325,-.127),(-.132,1.407,-.118),
          (-.086,1.425,-.117),(0,1.407,-.130),(.090,1.419,-.116),(.134,1.410,-.125),
          (.173,1.325,-.127),(.157,1.164,-.133),(.141,1.096,-.118),(0,1.076,-.124)]
    panel("Carrier rear plate bag",back,m["carrier"],.030,True)
    rim=spline(back,4,True)
    tube_network("Rear plate piping",[rim+[rim[0]]],.0030,m["binding"])
    pouch("Sculpted hydration day pack",.015,1.264,-.181,.281,.304,.134,m,m["pack"],pi,"zip")
    pouch("Rear expandable cargo section",.019,1.212,-.230,.228,.144,.081,m,m["binding"],pi,"zip")
    for side in (-1,1):
        for y in [1.188,1.326]:
            places=[(.015+side*.141,y,-.141),(.015+side*.146,y+.011,-.199),
                    (.015+side*.126,y+.006,-.234),(.015+side*.091,y,-.247)]
            ribbon("Backpack compression webbing",places if side==1 else places[::-1],.022,m["webbing"],across=(0,1,0))
            hardware("Pack tension tab",m["polymer"],(.015+side*.111,y+.004,-.242),(.028,.027,.011),.004)
    loop=[(-.032,1.398,-.195),(-.024,1.439,-.199),(.005,1.455,-.207),(.038,1.437,-.199),(.062,1.398,-.192)]
    ribbon("Pack drag handle",loop,.022,m["binding"],across=(0,0,1))
    line=[(.094,1.391,-.217),(.121,1.434,-.192),(.148,1.476,-.096),(.148,1.469,.024),
          (.135,1.421,.117),(.148,1.356,.156)]
    tube_network("Fabric-covered pack hose",[spline(line,6)],.0048,m["binding"],9)
    hardware("Hydration hose mouth cover",m["polymer"],(.151,1.350,.158),(.017,.027,.012),.0045)


def collar(m):
    rings=[(1.454,.129,.101),(1.476,.135,.102),(1.488,.125,.099),(1.507,.112,.088),
           (1.525,.093,.076),(1.545,.080,.070),(1.553,.076,.065)]
    def section(row,a):
        y,w,d=row
        s,c=sin(a),cos(a)
        # Gravity draws the front cowl down and three folds climb to the sides.
        fold=.0048*sin(142*y-3.5*abs(s)+.4*sin(a*3))+.0016*sin(244*y+2.4*a)
        front=max(0,c)
        fullness=.020*front*exp(-((y-1.476)/.066)**2)
        return ((w+fold)*s,y-.013*front**2+.006*s,.004+(d+fold)*c+fullness)
    ring_stack("Draped neck gaiter collar",sample_profiles(rings,5),m["scarf"],section,44,False)
    rim=[section(rings[-1],TAU*i/40) for i in range(41)]
    tube_network("Gaiter collar opening hem",[rim],.0022,m["binding"])
    seam=[section(row,.85) for row in sample_profiles(rings,3)]
    tube_network("Doubled neck gaiter seam",[seam],.0013,m["binding"])


def build_carrier():
    m = {
        "shirt": finish("Viper.Carrier.Jacket", "#4c5455", .91, surface="cloth"),
        "shirtDark": finish("Viper.Carrier.Jacket Felling", "#41494a", .92, surface="cloth"),
        "carrier": finish("Viper.Carrier.Olive Cordura", "#575948", .91, surface="nylon"),
        "binding": finish("Viper.Carrier.Binding", "#3e423a", .93, surface="nylon"),
        "webbing": finish("Viper.Carrier.Webbing", "#515248", .91, surface="nylon"),
        "pouch": finish("Viper.Carrier.Pouch", "#626052", .91, surface="nylon"),
        "pack": finish("Viper.Carrier.Field Pack", "#555a4f", .90, surface="nylon"),
        "scarf": finish("Viper.Carrier.Gaiter", "#5c5a4e", .92, surface="cloth"),
        "thread": finish("Viper.Carrier.Sewing Thread", "#827d64", .96, surface="plain"),
        "patch": finish("Viper.Carrier.Badge", "#303d38", .95, surface="nylon"),
        "ink": finish("Viper.Carrier.Badge Stitch Embroidery", "#a9a996", .96, surface="plain"),
        "polymer": finish("Viper.Carrier.Molded Polymer", "#252d2b", .76, surface="polymer"),
        "hardware": finish("Viper.Carrier.Hardware", "#595d53", .65, .32, "metal"),
        "display": finish("Viper.Carrier.LCD", "#3e5046", .43, .16, "plain"),
    }
    fabric_torso(m)
    front_carrier(m)
    belt_and_pack(m)
    collar(m)

"""VIPER headgear, authored about the game's existing head pivot in metres."""
import math
import bpy
from mathutils import Vector
from materials import finish


def xyz(point):
    """Game X/right, Y/up, Z/front to Blender X/right, Y/back, Z/up."""
    x, y, z = point
    return x, -z, y


def smooth(value, low, high):
    t = min(1, max(0, (value-low)/(high-low)))
    return t*t*(3-2*t)


def mesh(name, vertices, faces, material, texcoords=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in vertices], [], faces)
    data.update()
    if texcoords:
        uv = data.uv_layers.new(name="UVMap")
        for polygon in data.polygons:
            for index in polygon.loop_indices:
                uv.data[index].uv = texcoords[data.loops[index].vertex_index]
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = True
    return obj


def patch(name, material, point, columns=48, rows=12, step_u=1, step_v=1):
    vertices, faces, uv = [], [], []
    for j in range(rows+1):
        v = j/rows
        for i in range(columns+1):
            u = i/columns
            vertices.append(point(u,v))
            uv.append((u*step_u,v*step_v))
            if i < columns and j < rows:
                a = j*(columns+1)+i
                faces.append((a,a+1,a+columns+2,a+columns+1))
    return mesh(name,vertices,faces,material,uv)


def path(name, material, points, radius, sides=6):
    """Small stitched, molded or wired pieces with game-space centerlines."""
    vectors = [Vector(v) for v in points]
    verts, faces, uv = [], [], []
    for i, center in enumerate(vectors):
        direction = (vectors[min(i+1,len(vectors)-1)]-vectors[max(0,i-1)]).normalized()
        trial = Vector((0,1,0)) if abs(direction.y)<.86 else Vector((1,0,0))
        normal = direction.cross(trial).normalized()
        lateral = direction.cross(normal).normalized()
        for j in range(sides):
            angle = j/sides*math.tau
            verts.append(center+radius*(normal*math.cos(angle)+lateral*math.sin(angle)))
            uv.append((j/sides,i/max(1,len(vectors)-1)))
            if i < len(vectors)-1:
                a=i*sides+j
                b=i*sides+(j+1)%sides
                faces.append((a,b,b+sides,a+sides))
    faces.extend((tuple(reversed(range(sides))), tuple(range(len(verts)-sides,len(verts)))))
    return mesh(name,verts,faces,material,uv)


def housing(name, material, center, dims, radius, rotation=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(center))
    obj=bpy.context.object
    obj.name=name
    obj.data.name=name
    width,height,depth=dims
    obj.dimensions=(width,depth,height)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.rotation_euler=xyz(rotation)
    edge=obj.modifiers.new("Soft molded edges",'BEVEL')
    edge.width=radius
    edge.segments=3
    edge.affect='EDGES'
    bpy.ops.object.modifier_apply(modifier=edge.name)
    obj.modifiers.new("Weighted enclosure normals",'WEIGHTED_NORMAL')
    obj.data.materials.append(material)
    return obj


def button(name, material, start, end, radius, sides=16):
    return path(name,material,[start,end],radius,sides)


def stitch(name, material, points, width):
    """Continuous small stitches exported as a single object."""
    verts, faces = [], []
    for a,b in zip(points[0::2],points[1::2]):
        start,end=Vector(a),Vector(b)
        direction=(end-start).normalized()
        trial=Vector((0,0,1)) if abs(direction.z)<.86 else Vector((0,1,0))
        wing=direction.cross(trial).normalized()*width
        lobe=direction.cross(wing)*.68
        profile=(wing,lobe,-wing,-lobe)
        first=len(verts)
        verts.extend(center+offset for center in (start,end) for offset in profile)
        for i in range(4):
            a=first+i
            b=first+(i+1)%4
            faces.append((a,b,b+4,a+4))
    return mesh(name,verts,faces,material)


def helmet(shell, cover, edging, worn, latch, screws, backing, stitch_thread):
    def helmet_point(u,v,offset=0):
        a=(u-.5)*math.tau
        s,c=math.sin(a), math.cos(a)
        fore=max(0,c)
        side=abs(s)
        arch=math.exp(-((side-.99)/.13)**2)
        brim=1.711+.041*fore**2+.026*arch+.012*max(0,-c)*(1-side)
        theta=v*math.pi/2
        roll=max(.019,math.cos(theta))
        height=brim+(1.854-brim)*math.sin(theta)
        shape=(1-.037*math.cos(a*4)+.025*math.sin(a*2))*roll
        return ((.116*shape+offset)*s,
                height+offset*math.sin(theta),
                -.024+(.127*shape+offset)*c+.009*fore*(1-v))

    patch("Aramid high-cut helmet shell",shell,helmet_point,72,22,5,3)
    patch("Low profile rubber helmet rim",edging,lambda u,v:helmet_point(u,.06*v,.0038),72,3,5,1)
    patch("Inner edge of helmet rim",edging,lambda u,v:helmet_point(u,.019-.067*v,.0032-v*.0042),72,4,5,1)
    # A simple five-panel cover with bias seams and fabric bulge between panels.
    segments=[.003,.174,.361,.608,.819,.997]
    for i,(start,end) in enumerate(zip(segments,segments[1:])):
        def panel(u,v,start=start,end=end):
            draw=.009*math.sin(v*math.pi)
            tu=start+(end-start)*u+math.sin(v*math.pi)*.012*(u-.5)
            center=math.sin(math.pi*u)*math.sin(math.pi*v)
            ripple=.0008*math.sin(v*29+u*7)*center
            return helmet_point(tu,.082+.844*v+draw,.0017+.0014*center+ripple)
        patch("Tailored helmet cover panel %d"%(i+1),cover,panel,17,20,1.8,3.2)
        cam=[helmet_point(start,.09+.84*i/18,.0032) for i in range(19)]
        path("Raised cover seam %d"%(i+1),edging,cam,.00125,6)
        points=[helmet_point(start+.003,.11+.79*i/67,.0036) for i in range(68)]
        stitch("Parallel cover top-stitch %d"%(i+1),stitch_thread,points,.00052)
    hood=[helmet_point(.02+i*.96/74,.104,.0034) for i in range(75)]
    path("Helmet cover bottom hem",edging,hood,.00115)
    patch("Fabric crown tab",cover,lambda u,v:helmet_point(u,.92+v*.08,.0018),56,5,3,.4)

    # Recessed plate at the front, with distinct body, steel latch and hardware.
    housing("Front accessory plate gasket",edging,(0,1.774,.100),(.062,.051,.011),.009,(.33,0,0))
    housing("Front accessory plate body",latch,(0,1.775,.106),(.053,.041,.011),.006,(.33,0,0))
    housing("Front plate wear flange",worn,(0,1.778,.113),(.036,.027,.006),.004,(.29,0,0))
    housing("Front plate central relief",edging,(0,1.779,.116),(.027,.019,.003),.003,(.29,0,0))
    housing("Front plate locking catch",screws,(0,1.781,.119),(.013,.006,.004),.0015,(.29,0,0))
    for x,y,z in [(-.021,1.765,.113),(.021,1.765,.113),(0,1.791,.105)]:
        button("Plate fastener",screws,(x,y,z),(x,y,z+.0021),.0022,12)
        housing("Fastener recess",edging,(x,y,z+.0022),(.0025,.00065,.0008),.00026)
    housing("Rear identification fabric patch",backing,(0,1.778,-.137),(.068,.030,.006),.004,(-.35,0,0))
    housing("Rear identification stitched edge",stitch_thread,(0,1.789,-.140),(.052,.002,.0013),.00056,(-.35,0,0))
    housing("Crown loop",backing,(-.019,1.847,-.057),(.041,.009,.042),.004,(-.19,.10,.13))

    for sign in [-1,1]:
        path("Helmet accessory rail core",latch,[
            (sign*.089,1.739,-.111),(sign*.112,1.743,-.085),(sign*.121,1.751,-.038),
            (sign*.115,1.756,.013),(sign*.104,1.760,.054)
        ],.0108,10)
        path("Rain lip above side rail",worn,[
            (sign*.094,1.750,-.108),(sign*.115,1.756,-.082),(sign*.124,1.761,-.039),
            (sign*.119,1.766,.006),(sign*.107,1.769,.049)
        ],.0026,8)
        for index in range(4):
            z=-.076+index*.026
            housing("Recessed rail detent",edging,(sign*(.119+.004*math.sin(index*.96)),1.752+index*.004,z),
                    (.003,.007,.013),.0015,(0,0,sign*.04))
        for y,z,x in [(1.748,-.097,.104),(1.762,.040,.113)]:
            button("Captive side screw",screws,(sign*x,y,z),(sign*(x+.005),y,z),.0031,10)
        housing("Side hook and loop fabric tab",backing,(sign*.106,1.794,-.041),(.007,.029,.047),.003,(0,0,sign*.39))


def face_wrap(cloth, flange, darkthread, lightthread):
    def wrap(u,v,ease=0):
        theta=(u-.5)*math.tau
        s,c=math.sin(theta),math.cos(theta)
        front=max(0,c)
        side=abs(s)
        rear=smooth(max(0,-c),.11,.79)
        # More cloth at jaw and the throat, close-fitting on the cheekbones.
        y=1.548+.142*v+(.017*math.exp(-(theta/.28)**2)-.013*side+.051*rear)*v**2
        y+=.004*math.sin(theta*2.1)*(1-v)
        width=.077+.017*smooth(v,.42,.98)+.007*math.sin(math.pi*v)-.007*smooth(v,.30,.74)
        # Leave a few millimetres of ease over the underlying scan's lips and chin.
        fr=.072+.040*smooth(y,1.576,1.608)+.002*smooth(y,1.668,1.697)
        back=.095+.023*smooth(v,.65,1)
        z=(front**.74*fr if c>0 else c*back)-.011
        # Smooth folds track the cheekward tension, with thin valleys in the fold.
        phase=v+.135*side+.04*math.sin(theta*2)
        def gauss(center,width):
            return math.exp(-((phase-center)/width)**2)
        wrinkle=(.0050*gauss(.30,.050)-.0031*gauss(.37,.026)+.0028*gauss(.48,.033)-
                 .0019*gauss(.53,.029)+.0022*gauss(.664,.031)-.0018*gauss(.70,.023))
        wrinkle *= (.49 + .51*math.cos(theta*.65)**2)*math.sin(math.pi*v)**.8
        seam=.0057*front**13*smooth(v,.555,.91)+.0012*math.exp(-(theta/.03)**2)
        z+=c*(ease+wrinkle)+seam
        return ((width+ease+wrinkle)*s, y, z)
    patch("Close-fitted knit face wrap",cloth,wrap,80,45,3.8,2.8)
    for name,start,end in [("Double turned upper hem",.957,1),("Covered jaw binding",.038,.065)]:
        patch(name,flange,lambda u,v,start=start,end=end:wrap(u,start+(end-start)*v,.0017),72,5,5,.4)
    for side in [-1,1]:
        def seam(v):
            return .5+side*(.049+.102*v)
        seam_samples = [wrap(seam(.10+.85*j/28),.10+.85*j/28,.0012) for j in range(29)]
        path("Shaped balaclava cheek panel seam",darkthread,seam_samples,.0009)
        thread_samples = [wrap(seam(.16+.76*j/51)+side*.005,.16+.76*j/51,.0019) for j in range(52)]
        stitch("Balaclava cheek seam topstitch",lightthread,thread_samples,.00046)
    center = [wrap(.50,.30+.62*j/23,.0012) for j in range(24)]
    path("Face cover nose bridge center seam",darkthread,center,.0011)


def hood_lining(cloth):
    """Dark fitted backing connects the mask, temple gaps and helmet rim."""
    def point(u,v):
        a=(u-.5)*math.tau
        s,c=math.sin(a),math.cos(a)
        top=smooth(v,.72,1)
        radius=1-.89*top
        width=(.080+.015*math.sin(v*math.pi*.83))*radius
        depth=(.074 if c>0 else .111)*radius
        return (s*width,1.553+.257*v,-.018+c*depth)
    patch("Continuous balaclava hood lining",cloth,point,64,22,3,3)


def eye_shield(rubber, rim, lens, webbing, screws, paint):
    def surface(u,v,offset=0):
        a=(u-.5)*2.43
        c,s=math.cos(a),math.sin(a)
        t=abs(s)
        lower=1.675+.022*math.exp(-(a/.25)**2)+.017*t**3
        upper=1.753-.017*t**3
        bulge=.0048*math.sin(math.pi*v)*math.cos(a*.8)
        return (
            (.108+offset)*s,lower+(upper-lower)*v,
            -.009+(.132+offset)*c+bulge,
        )

    patch("Solid smoked wraparound goggle lens",lens,
          lambda u,v:surface(.018+.964*u,.053+.885*v,.0045),60,17)
    patch("Recessed goggle backing",rubber,surface,54,12)
    for name,low,high in [("Padded upper goggle brow",.91,1.04),
                          ("Wide cheek and nose seal",-.027,.08)]:
        patch(name,rubber,lambda u,v,low=low,high=high:surface(u,low+(high-low)*v,.007),64,5)
    for name,edge in [("Molded goggle brow rim",.97),("Lower replaceable lens rim",.040)]:
        path(name,rim,[surface(i/64,edge,.0081) for i in range(65)],.0026,8)

    for side in [-1,1]:
        u=.026 if side<0 else .974
        row=[surface(u,i/12,.0064) for i in range(13)]
        path("Goggle flared temple frame",rim,row,.0046,8)
        housing("Goggle strap adjuster shell",webbing,
                (side*.104,1.719,.036),(.014,.031,.047),.005,(0,0,side*.27))
        housing("Goggle strap metal slider",rim,
                (side*.112,1.719,.029),(.009,.023,.021),.003,(0,0,side*.25))
        for z in [.020,.037]:
            button("Flush eyewear hinge fastener",screws,
                   (side*.115,1.719,z),(side*.118,1.719,z),.0036,12)
        patch("Wide goggle retention textile",webbing,
              lambda u,v:(side*(.101+.008*math.sin(math.pi*u)),
                  1.702+.023*v+.008*u,-.069+.112*u),18,5,1.8,1.2)
        for k in range(3):
            wear_u=(.22 if side<0 else .78)+side*k*.018
            profile=[surface(wear_u+side*i*.003,.965+.002*i,.0110) for i in range(6)]
            path("Fine wear on lens frame only",paint,profile,.00044,5)


def communications(cushion, module, plate, hardware, cloth, microphone):
    for sign in [-1,1]:
        # Molded yokes swing down from the helmet rail around slightly elliptical cups.
        path("Over-ear pod hanger",hardware,[(sign*.118,1.750,-.058),(sign*.128,1.733,-.049),
                                             (sign*.131,1.711,-.048),(sign*.133,1.696,-.041)],.0032,8)
        housing("Headset compressible ear pad",cushion,(sign*.101,1.684,-.017),(.026,.073,.066),.012)
        housing("Headset cup sealed enclosure",module,(sign*.118,1.684,-.017),(.023,.067,.061),.010)
        housing("Damped headset side panel",plate,(sign*.132,1.684,-.016),(.008,.052,.051),.007)
        for i in range(4):
            housing("Machined headset grill",cushion,(sign*.137,1.683+i*.004,-.023),(.0020,.0014,.018-i*.0015),.0005)
        housing("Radio switch saddle",cushion,(sign*.133,1.661,.015),(.010,.018,.019),.004)
        housing("Glove-accessible talk switch",plate,(sign*.143,1.658,.026),(.010,.009,.017),.003)
        for z in [-.036,.004]:
            button("Headset panel fastener",hardware,(sign*.133,1.698,z),(sign*.136,1.698,z),.0020,10)
        path("Helmet retention harness",cloth,[(sign*.081,1.726,-.065),(sign*.096,1.695,-.004),
                                                (sign*.083,1.637,.029),(sign*.062,1.604,.045)],.0041,7)
        housing("Helmet strap ladder lock",plate,(sign*.076,1.626,.040),(.010,.017,.010),.002)
    path("Shaped communication microphone boom",cushion,[(.131,1.672,.002),(.139,1.658,.032),
                                                          (.112,1.644,.075),(.072,1.640,.101),
                                                          (.044,1.641,.108)],.0025,9)
    housing("Fine mesh microphone windscreen",microphone,(.039,1.642,.110),(.024,.012,.014),.004)
    jacket=[(.128,1.686,-.051),(.117,1.696,-.076),(.081,1.715,-.112),(.044,1.728,-.125),
            (.007,1.719,-.134),(-.032,1.695,-.122),(-.087,1.685,-.095),(-.118,1.684,-.057)]
    path("Headset rear routed cable",cushion,jacket,.0027,8)
    for x,z,y in [(.083,-.110,1.714),(.016,-.131,1.722),(-.045,-.121,1.696)]:
        housing("Headset cable retainer",cloth,(x,y,z),(.012,.008,.009),.0015)


def build_head():
    shell=finish("Helmet graphite composite", "#353a37",.69,surface="polymer")
    cover=finish("Helmet ripstop olive", "#57594d",.94,surface="nylon")
    edging=finish("Helmet rubber and dark seam binding", "#363a33",.95,surface="rubber")
    worn=finish("Helmet abrasion on raised hardware", "#75796d",.61,.35,"polymer")
    latch=finish("Helmet hard rail sides", "#474d45",.61,.16,"polymer")
    screws=finish("Headgear dark steel fittings", "#666960",.37,.79,"metal")
    backing=finish("Helmet hook and loop fabric", "#363c35",.96,surface="cloth")
    stitch_thread=finish("Helmet desaturated stitch", "#818171",.96,surface="plain")
    front=finish("Balaclava knit charcoal", "#444943",.99,surface="cloth")
    hem=finish("Balaclava binding tape", "#363b37",.94,surface="nylon")
    thread=finish("Balaclava cotton thread", "#676a5e",.96,surface="plain")
    gasket=finish("Eye shield rubber seal", "#252924",.90,surface="rubber")
    rim=finish("Goggle graphite and grey-green molding", "#3a4540",.54,.16,"polymer")
    lens=finish("Smoked graphite protective lens", "#29343a",.20,.36,"plain")
    lens_shader=lens.node_tree.nodes.get("Principled BSDF")
    lens_shader.inputs["Coat Weight"].default_value=.33
    lens_shader.inputs["Coat Roughness"].default_value=.14
    pad=finish("Comms padded ear seal", "#2a2e2b",.94,surface="rubber")
    module=finish("Comms olive resin", "#53594e",.77,surface="polymer")
    plate=finish("Comms inset charcoal polymer", "#3b413b",.69,surface="polymer")
    mic=finish("Comms black foam", "#2e342d",.98,surface="cloth")
    helmet(shell,cover,edging,worn,latch,screws,backing,stitch_thread)
    hood_lining(backing)
    face_wrap(front,hem,edging,thread)
    eye_shield(gasket,rim,lens,backing,screws,worn)
    communications(pad,module,plate,screws,backing,mic)


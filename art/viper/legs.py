"""Meshes for the operator's articulated leg equipment, authored in meters."""

import math

import bpy
from mathutils import Vector

from materials import finish
from knees import build_knee

TAU = 2 * math.pi


def blender(point):
    x, y, z = point
    return Vector((x, -z, y))


def mesh(name, vertices, faces, material, coordinates=None, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([blender(point) for point in vertices], [], faces)
    data.update()
    layer = data.uv_layers.new(name="Fabric UV")
    for polygon in data.polygons:
        polygon.use_smooth = smooth
        for index in polygon.loop_indices:
            vertex = data.loops[index].vertex_index
            x, y, z = vertices[vertex]
            layer.data[index].uv = coordinates[vertex] if coordinates else (x * 4 + .5, z * 3 + y * 3 + .5)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(material)
    return obj


def grid(name, fn, material, columns, rows, reverse=False, uv_scale=(1, 1)):
    vertices, coordinates, faces = [], [], []
    for j in range(rows + 1):
        for i in range(columns + 1):
            u, v = i / columns, j / rows
            vertices.append(fn(u, v))
            coordinates.append((u * uv_scale[0], v * uv_scale[1]))
            if i < columns and j < rows:
                a = j * (columns + 1) + i
                b = a + columns + 1
                quad = (a, a + 1, b + 1, b)
                faces.append(quad[::-1] if reverse else quad)
    return mesh(name, vertices, faces, material, coordinates)


def interp(a, b, weight):
    return a + (b - a) * weight


def sample_sections(sections, ratio):
    position = ratio * (len(sections) - 1)
    index = min(math.floor(position), len(sections) - 2)
    return [interp(a, b, position - index) for a, b in zip(sections[index], sections[index + 1])]


def curve(name, points, radius, material, rounded=True, resolution=3):
    data = bpy.data.curves.new(name, type="CURVE")
    data.dimensions = "3D"
    data.resolution_u = resolution
    data.bevel_depth = radius
    data.bevel_resolution = 0
    data.use_fill_caps = True
    spline = data.splines.new("BEZIER" if rounded else "POLY")
    if rounded:
        spline.bezier_points.add(len(points) - 1)
        for target, sample in zip(spline.bezier_points, points):
            target.co = blender(sample)
            target.handle_left_type = target.handle_right_type = "AUTO"
    else:
        spline.points.add(len(points) - 1)
        for target, sample in zip(spline.points, points):
            target.co = (*blender(sample), 1)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(material)
    deps = bpy.context.evaluated_depsgraph_get()
    polygon_data = bpy.data.meshes.new_from_object(obj.evaluated_get(deps), depsgraph=deps)
    baked = bpy.data.objects.new(name, polygon_data)
    bpy.context.collection.objects.link(baked)
    bpy.data.objects.remove(obj, do_unlink=True)
    if not polygon_data.uv_layers:
        uv = polygon_data.uv_layers.new(name="Fabric UV")
        for loop in polygon_data.loops:
            x, y, z = polygon_data.vertices[loop.vertex_index].co
            uv.data[loop.index].uv = (x * 11 - y * 8, z * 10 + y * 3)
    return baked


def pad(name, center, sides, radii, material, turn=0):
    """Beveled panel. Radii are measured inward so the exterior fits the rig."""
    x, y, z = center
    a, b, c = [dimension * .5 for dimension in sides]
    ca, sa = math.cos(turn), math.sin(turn)
    corners = []
    for px, py, pz in [(-a,-b,-c),(a,-b,-c),(a,-b,c),(-a,-b,c),(-a,b,-c),(a,b,-c),(a,b,c),(-a,b,c)]:
        corners.append((x + ca * px - sa * pz, y + py, z + sa * px + ca * pz))
    faces = [(0,1,2,3),(4,7,6,5),(0,4,5,1),(3,2,6,7),(0,3,7,4),(1,5,6,2)]
    obj = mesh(name, corners, faces, material, smooth=False)
    bevel = obj.modifiers.new("Rounded edges", "BEVEL")
    bevel.width = radii
    bevel.segments = 1
    bevel.harden_normals = True
    return obj


UPPER = [
    (.180, .051, .052, -.052, 0),
    (.172, .055, .056, -.057, 0),
    (.158, .056, .061, -.058, 0),
    (.137, .054, .069, -.059, .10),
    (.116, .052, .079, -.060, .25),
    (.095, .052, .094, -.063, .42),
    (.074, .054, .118, -.067, .67),
    (.058, .055, .144, -.071, .82),
    (.044, .057, .172, -.075, .94),
    (.030, .059, .190, -.079, 1),
    (.018, .057, .193, -.080, 1),
]

MIDSOLE = [
    (.021, .057, .194, -.081, 1),
    (.016, .060, .199, -.084, 1),
    (.008, .062, .199, -.085, 1),
]

OUTSOLE = [
    (.010, .062, .200, -.086, 1),
    (.003, .064, .201, -.087, 1),
    (-.009, .062, .200, -.087, 1),
    (-.013, .058, .195, -.082, 1),
]


def ease(value):
    t = max(0, min(1, value))
    return t * t * (3 - 2 * t)


def collar_height(angle, side):
    front, across = math.cos(angle), math.sin(angle)
    tongue = .010 * max(front, 0)**4
    heel = .0048 * max(-front, 0)**3
    ankle = (.0070 + .0013 * across * side) * abs(across)**1.9
    return UPPER[0][0] + tongue + heel - ankle


def boot_point(section, angle, side, puff=0):
    height, width, toe, heel, foot = section
    forward, lateral = math.cos(angle), math.sin(angle)
    ball = ease((forward - .18) / .72)
    arch = math.exp(-((forward + .21) / .41)**2)
    taper = .18 if lateral * side < 0 else .10
    taper = taper * arch + .10 * ease(-forward * 1.15) - .11 * math.exp(-((forward - .55) / .33)**2)
    x = lateral * (width * (1 - foot * taper) + puff) - side * .0105 * ball * foot
    profile = interp(forward, math.copysign(abs(forward)**.77, forward), foot)
    z = (toe + heel) * .5 + (toe - heel) * .5 * profile + puff * forward
    toes = foot * .0047 * ease((forward - .45) / .50)
    raised_edge = (collar_height(angle, side) - UPPER[0][0]) * ease((height - .137) / .043)
    return x, height + toes + raised_edge, z


# The bound edge curls over a closed, padded cross section. The inside ends under
# the trouser cuff so the darker facing remains visible between cloth and leather.
COLLAR_BINDING = [
    (-.020, .0565, .0615), (-.016, .0576, .0617), (-.010, .0582, .0607),
    (-.0045, .0573, .0589), (-.0005, .0552, .0566), (.0024, .0529, .0542),
    (.0037, .0501, .0513), (.0033, .0478, .0492), (.0020, .0462, .0475),
    (-.0012, .0453, .0465),
]
COLLAR_FACING = [
    COLLAR_BINDING[-1], (-.0065, .0451, .0462), (-.014, .0446, .0459), (-.025, .0434, .0445),
]


def collar_point(angle, section, side):
    drop, width, depth = section
    front, across = math.cos(angle), math.sin(angle)
    # The thin side wrinkles end in the rolled rim, leaving its opening smooth.
    pinch = .0009 * math.sin(angle * 4 + side * .47) * ease(-drop / .012)
    return (
        across * (width + pinch),
        collar_height(angle, side) + drop,
        front * (depth + pinch),
    )


def rim_stitches(name, side, section, material):
    points, quads = [], []
    for index in range(32):
        start, end = [(index + f) * TAU / 32 for f in (.17, .66)]
        a, b = [Vector(collar_point(angle, section, side)) for angle in (start, end)]
        angle = (start + end) / 2
        outward = Vector((math.sin(angle), .2, math.cos(angle))).normalized()
        flank = (b - a).normalized().cross(outward)
        offset = len(points)
        for p in (a, b):
            for phase in (0, TAU * .25, TAU * .5, TAU * .75):
                points.append(p + .00043 * (outward * math.cos(phase) + flank * math.sin(phase)))
        for edge in range(4):
            nxt = (edge + 1) % 4
            quads.append((offset + edge, offset + nxt, offset + nxt + 4, offset + edge + 4))
    return mesh(name, points, quads, material)


def add_boot_collar(name, side, reinforcement, lining, stitch):
    def loft(profile):
        return lambda u, v: collar_point((u - .5) * TAU, sample_sections(profile, v), side)

    # Rows rise on the leather side and turn inwards under the padded top edge.
    rolled = grid(name + " inward-rolled padded leather collar", loft(COLLAR_BINDING),
                  reinforcement, 48, 18, uv_scale=(2.1, .88))
    facing = grid(name + " woven interior ankle facing", loft(COLLAR_FACING),
                  lining, 48, 7, uv_scale=(2.4, .62))
    seam = rim_stitches(name + " stitched boot collar welt", side, (-.0108,.0585,.0610), stitch)
    edge = curve(name + " inset top binding seam", [
        collar_point(i * TAU / 40, (.0025, .0538, .0551), side) for i in range(41)
    ], .00068, reinforcement, resolution=2)
    return [rolled, facing, seam, edge]


def add_boot(name, side, material):
    sneaker, rubber, mid, stitch, lace, woven, reinforcement, hardware = (
        material[k] for k in ("leather", "rubber", "mid", "thread", "lace", "woven", "toe", "hardware")
    )
    result = []

    def add(obj):
        result.append(obj)
        return obj

    def boot_shaping(u, v):
        theta = (u - .5) * TAU
        crease = math.sin(59 * v + 2 * math.sin(theta)) * .00135 * math.exp(-((v - .47) / .24)**2)
        near_instep = ease(abs(math.sin(theta)) * 2.5)
        return boot_point(sample_sections(UPPER, v), theta, side, crease * near_instep)

    add(grid(name + " leather upper", boot_shaping, sneaker, 40, 30, True, (1.15, 1)))
    for strip, mat in ((MIDSOLE, mid), (OUTSOLE, rubber)):
        add(grid(name + " welt" if strip is MIDSOLE else name + " outsole", lambda u, v: boot_point(
            sample_sections(strip, v), (u - .5) * TAU, side), mat, 40, 5, True))
    underside = [boot_point(OUTSOLE[-1], -i * TAU / 40, side) for i in range(40)]
    add(mesh(name + " sole underside", underside, [tuple(range(len(underside)))], rubber, smooth=False))

    # Scuff guard rolls up over the front around the toe and has a stitched top edge.
    def toe(u, v):
        angle = interp(-1.30, 1.30, u)
        shaped = .795 + .111 * abs(math.sin(angle))**1.6
        section = sample_sections(UPPER, interp(shaped, .995, v))
        return boot_point(section, angle, side, .0018 + .0034 * math.sin(math.pi * v))

    add(grid(name + " reinforced toe and mud guard", toe, reinforcement, 24, 8, True))
    add(curve(name + " rounded toe seam", [toe(i / 17, .025) for i in range(18)], .00077, stitch))
    for i in range(30):
        a = toe((i + .28) / 30, .049)
        b = toe((i + .83) / 30, .049)
        add(curve(name + " toe stitching", [a, b], .00029, stitch, False))

    # Side quarters with shaped lower edges, heel pad and a reinforced rolled collar.
    for direction in (-1, 1):
        def quarter(u, v):
            angle = direction * interp(.54, 2.18, u)
            top = .18 + .085 * math.sin(u * math.pi * .95)
            bottom = .65 + .16 * math.sin(math.pi * u)
            return boot_point(sample_sections(UPPER, interp(top, bottom, v)), angle, side,
                              .0024 + .0044 * math.sin(math.pi * u) * math.sin(math.pi * v))

        add(grid(name + " woven quarter " + str(direction), quarter, woven, 18, 12, direction > 0))
        for ratio in (.055, .94):
            add(curve(name + " quarter binding", [quarter(i / 11, ratio) for i in range(12)], .00082, reinforcement))
        stitch_count = 17
        for i in range(stitch_count):
            a = quarter((i + .31) / stitch_count, .86)
            b = quarter((i + .79) / stitch_count, .86)
            add(curve(name + " quarter stitching", [a, b], .00030, stitch, False))

    heel = lambda u, v: boot_point(sample_sections(UPPER, interp(.27+.28*abs(u-.5), .99, v)),
                                   math.pi + (u - .5) * 1.64, side, .0036)
    add(grid(name + " heel counter", heel, reinforcement, 20, 10, True))
    add(curve(name + " stitched heel top", [heel(i / 14, .026) for i in range(15)], .00078, stitch))
    result.extend(add_boot_collar(name, side, reinforcement, woven, stitch))

    def achilles(u, v):
        angle = math.pi + (u - .5) * (.67 + .35 * v)
        x, y, z = boot_point(sample_sections(UPPER, interp(.123,.342,v)), angle, side,
                             .0021 + .0030 * math.sin(math.pi * u) * math.sin(math.pi * v))
        return x, y - .0050 * abs(u - .5) * (1 - v), z

    add(grid(name + " padded heel panel", achilles, woven, 16, 12, True))
    for edge in (.075, .925):
        add(curve(name + " sewn Achilles panel binding", [achilles(edge,i / 9) for i in range(10)],
                  .00078, reinforcement, resolution=2))

    pull = [(.145,-.062),(.163,-.069),(.178,-.074),(.189,-.073),
            (.193,-.068),(.191,-.063),(.181,-.062),(.164,-.063)]

    def pull_tab(u,v):
        y, z = sample_sections(pull,v)
        curve_width = .0084 * (1 - .13 * math.sin(v * math.pi))
        return (u - .5) * 2 * curve_width, y, z - .0009 * math.sin(math.pi * u)

    add(grid(name + " woven rear pull loop", pull_tab, woven, 8, 17, True))
    for edge in (.06,.94):
        add(curve(name + " pull loop selvage", [pull_tab(edge,i/13) for i in range(14)],
                  .00048, reinforcement, resolution=2))

    def tongue(u, v):
        crown = math.sin(math.pi * u)
        x, y, z = boot_point(sample_sections(UPPER, interp(.009,.69,v)),
                             (u - .5) * (1.01 - .10 * v), side,
                             .0028 + .0063 * crown)
        return x, y + (.0026 + .0027 * crown) * (1 - v)**9, z

    add(grid(name + " raised gusseted lace tongue", tongue, woven, 18, 20, True))
    for edge in (.06,.94):
        add(curve(name + " turned tongue edging", [tongue(edge,i/14) for i in range(15)],
                  .00123, reinforcement, resolution=2))
    add(curve(name + " padded tongue lip", [tongue(i / 18, .016) for i in range(19)],
              .00140, woven, resolution=2))
    anchors = []
    for sign in (-1, 1):
        def eyelet_strip(u, v):
            return boot_point(sample_sections(UPPER, interp(.19,.735,v)),
                              sign * interp(.34,.68,u), side, .0064)

        add(grid(name + " leather eyelet strip", eyelet_strip, sneaker, 7, 15, sign > 0))
        add(curve(name + " eyelet edge piping", [eyelet_strip(.12,i/13) for i in range(14)], .001, reinforcement))
        row = [eyelet_strip(.38, interp(.07,.93,i/6)) for i in range(7)]
        row.reverse()
        for x, y, z in row:
            eyelet = [(x + .00315 * math.sin(a*TAU/10), y + .00315 * math.cos(a*TAU/10), z+.00055) for a in range(11)]
            add(curve(name + " aged eyelet", eyelet, .00064, hardware, False))
        anchors.append(row)
    for i in range(6):
        for lane in (0, 1):
            a, b = anchors[lane][i], anchors[1 - lane][i+1]
            center = tuple((p+q)*.5 for p, q in zip(a, b))
            add(curve(name + " braided laces", [a, (center[0], center[1]+.0008, center[2]+.010+lane*.001),b],
                      .00175, lace))
    x, y, z = anchors[0][-1]
    add(curve(name + " secured knot", [(x,y,z),(0,y+.003,z+.014),(.012,y+.009,z+.011),
                                         (.023,y+.003,z+.012),(0,y+.003,z+.014)], .0019, lace))

    # Lug blocks follow the anatomical outer shape so they read in profile and in shadow.
    for i in range(20):
        theta = i * TAU / 20
        x,y,z = boot_point(OUTSOLE[-2], theta, side, -.001)
        before = boot_point(OUTSOLE[-2],theta-.06,side)
        after = boot_point(OUTSOLE[-2],theta+.06,side)
        angle = math.atan2(after[2]-before[2],after[0]-before[0])
        add(pad(name + " perimeter lug", (x,-.008,z), (.018,.013,.013), .002, rubber, angle))
    for z in (-.055,-.033,.027,.052,.076,.100,.124,.148,.170):
        width = .078 if z > 0 else .063
        for sign in (-1, 1):
            add(pad(name + " outsole grip", (sign*width*.23,-.011,z),
                    (width*.43,.009,.014), .0017, rubber, sign*.26))
    return result


def thigh_bands(name, side, material):
    """Two draped bands around the leg beneath the asymmetric equipment."""
    parts=[]
    for center,width,x_radius,z_radius in ((.026,.028,.112,.109),(-.061,.031,.102,.097)):
        def point(angle,v,raised=0):
            sin,cos=math.sin(angle),math.cos(angle)
            rim=raised + .0018*math.sin(math.pi*v) + .0013*math.sin(angle*4)
            # The inner thigh is flatter than the outer muscle profile.
            inner=.009*ease(-sin*1.7)
            x=side*(-.092+(x_radius+rim-inner)*sin)
            y=center+(v-.5)*width+.013*sin-.003*math.sin(angle*2)
            z=(z_radius+rim)*cos
            return x,y,z
        parts.append(grid(name+" contoured thigh webbing",lambda u,v:point((u-.5)*TAU,v),
                          material["strap"],48,5,reverse=side<0,uv_scale=(4,.75)))
        for edge in (.08,.91):
            samples=[point(i*TAU/40,edge,.0006) for i in range(41)]
            parts.append(curve(name+" woven selvage",samples,.00078,material["thread"],resolution=2))
        # The folded tail passes back through a raised buckle with a visible split.
        angle=.38 if center>0 else .25
        tail=lambda u,v:point(angle+.78*u,.17+.67*v,.0023)
        parts.append(grid(name+" retained webbing tail",tail,material["lace"],16,4,reverse=side<0))
        x,y,z=point(angle,.50,.007)
        turn=-side*angle
        parts.append(pad(name+" quick-release buckle body",(x,y,z),(.035,.031,.013),.004,
                         material["shell"],turn))
        for sign in (-1,1):
            parts.append(pad(name+" buckle hinge",(x+sign*.009,y,z+.006),(.004,.022,.004),.001,
                             material["hardware"],turn))
        parts.append(pad(name+" recessed buckle center",(x,y,z+.007),(.015,.014,.002),.001,
                         material["rubber"],turn))
        for i in range(9):
            u=(i+.28)/9
            parts.append(curve(name+" tail box stitch",[tail(u,.12),tail(u+.04,.12)],
                               .00036,material["thread"],rounded=False))
    return parts


def add_field_case(name, side, material):
    """An asymmetric molded organizer for the operator's field tools."""
    parts=[]
    def panel(label,x,y,z,w,h,d,radius,role,turn=0):
        parts.append(pad(name+" "+label,(side*x,y,z),(w,h,d),radius,material[role],side*turn))

    panel("reinforced mounting tongue",.009,.070,-.032,.020,.056,.043,.005,"strap")
    panel("textile case backer",.014,-.002,.003,.034,.208,.108,.009,"woven",-.08)
    panel("molded equipment case",.038,-.003,.007,.049,.169,.093,.012,"case",-.08)
    panel("rubber case perimeter gasket",.061,-.004,.007,.008,.146,.081,.003,"rubber",-.08)
    panel("inset equipment cover",.066,-.004,.007,.006,.133,.072,.002,"case")
    panel("case hinge spine",.053,-.009,-.043,.027,.125,.012,.003,"shell")
    for y in (-.049,-.019,.012,.041):
        panel("low-profile cover ribs",.071,y,.010,.004,.003,.065,.001,"shell")
    for y in (-.059,.051):
        panel("corner retention catch",.049,y,.052,.026,.033,.011,.004,"shell",-.07)
        panel("catch pin",.058,y+.003,.058,.010,.006,.003,.001,"hardware",-.07)
    panel("serial tab inset",.068,.035,-.010,.005,.031,.042,.002,"rubber")
    panel("worn ochre identification strip",.072,.038,-.010,.002,.008,.028,.001,"marker")
    parts.append(curve(name+" soft pull loop",[(side*.024,.071,-.033),(side*.029,.088,-.034),
                       (side*.047,.100,-.028),(side*.063,.093,-.016),(side*.057,.073,-.011)],
                       .003,material["lace"],resolution=3))
    parts.extend(thigh_bands(name,side,material))
    return parts


def add_cargo(name, side, material):
    # Soft gusseted pouch, with seams lying on its loaded, asymmetric silhouette.
    profile = [
        (-.085,.041,.020,.017),(-.078,.053,.029,.014),(-.045,.058,.051,.014),
        (.005,.064,.057,.019),(.056,.059,.052,.017),(.077,.054,.035,.012),
        (.083,.046,.024,.009),
    ]
    broad = 1.02

    def body(u,v):
        angle = (u-.5)*TAU
        y,w,depth,back = sample_sections(profile,v)
        c,s=math.cos(angle),math.sin(angle)
        wrinkle=.0024*math.sin(22*v+6*s)*math.sin(math.pi*v)
        x=side*(math.copysign(abs(c)**.68,c)*(depth if c>=0 else back)+wrinkle*c)
        z=broad*w*math.copysign(abs(s)**.78,s) + .006*math.sin(y*15)
        return x, y, z

    def flap(u,v):
        x,y,z = body(interp(.28,.72,u),interp(.665,.99,v))
        return x+side*(.0025+.002*math.sin(u*math.pi)), y-.011*math.sin(math.pi*v), z*1.045

    result=[
        grid(name + " loaded textile cargo pouch", body, material["woven"], 28, 18, reverse=side>0),
        grid(name + " flexible flap", flap, material["lace"], 20, 7, reverse=side>0),
    ]
    for ratio in (0, 1):
        def lining(u, v):
            x, y, z = body(u, ratio)
            dome = .003 * (1-v*v) * (1 if ratio else -1)
            return x*v, y+dome, z*v
        result.append(grid(name + " pouch lining", lining, material["woven"], 28, 4, reverse=(side>0) != (ratio>0)))
    result.append(curve(name + " folded flap binding", [flap(i/15,.21) for i in range(16)], .0019, material["thread"]))
    for sign in (-1,1):
        result.append(curve(name + " raised stitched gusset",
                            [body(.5+sign*.192,interp(.10,.98,i/12)) for i in range(13)],
                            .0014, material["thread"]))
    for index in range(18):
        a,b = flap((index+.20)/18,.16),flap((index+.68)/18,.16)
        result.append(curve(name + " flap stitches", [a,b], .00033, material["thread"], False))
    result.append(pad(name + " woven strap end", (side*.064,.020,.004), (.006,.063,.018), .003, material["lace"]))
    result.append(pad(name + " buckle housing", (side*.068,.015,.005), (.010,.024,.025), .004, material["shell"]))
    result.append(pad(name + " inset buckle latch", (side*.074,.017,.004), (.003,.011,.013), .0014, material["hardware"]))
    result.append(pad(name + " belt loop", (-side*.020,.036,-.043), (.014,.094,.019), .004, material["lace"]))
    zipper=[body(.32+.36*i/30,.63+.022*math.sin(i/30*math.pi)) for i in range(31)]
    result.append(curve(name+" forward-facing access zipper",[(x+side*.003,y,z) for x,y,z in zipper],
                        .0019,material["rubber"],resolution=2))
    for i in range(27):
        x,y,z=zipper[i]
        result.append(pad(name+" zipper coils",(x+side*.004,y,z),(.002,.0025,.0015),.0004,
                          material["hardware"]))
    x,y,z=zipper[-4]
    result.append(curve(name+" orange fabric extraction pull",[(x+side*.004,y,z+.004),
                        (x+side*.009,y-.011,z+.008),(x+side*.003,y-.024,z+.016)],
                        .0028,material["accent"],resolution=3))
    result.append(pad(name+" pouch service tape",(side*.044,-.034,.057),(.024,.024,.005),.003,
                      material["case"],side*.11))
    result.append(pad(name+" rescue identifier",(side*.046,-.031,.060),(.013,.006,.002),.001,
                      material["marker"],side*.11))
    result.extend(thigh_bands(name,side,material))
    return result


def build_legs():
    material = {
        "leather": finish("Full-grain boot leather", "#363530", .81, surface="leather"),
        "toe": finish("Scuffed boot reinforcement", "#34342f", .71, surface="leather"),
        "rubber": finish("Vulcanized boot rubber", "#242523", .91, surface="rubber"),
        "mid": finish("Dusty midsole rubber", "#48443a", .86, surface="rubber"),
        "thread": finish("Used olive seam threads", "#74705e", .96, surface="cloth"),
        "lace": finish("Braided webbing and laces", "#56564c", .91, surface="nylon"),
        "woven": finish("Sewn cordura panels", "#44463d", .93, surface="nylon"),
        "hardware": finish("Oxidized hardware", "#62675d", .55, .56, "metal"),
        "shell": finish("Low-sheen knee protector", "#353b39", .62, surface="polymer"),
        "strap": finish("Reinforced thigh webbing", "#333b33", .94, surface="nylon"),
        "case": finish("Grained graphite equipment shell", "#3f4747", .76, surface="polymer"),
        "accent": finish("Weathered orange pull tab", "#ad653d", .93, surface="cloth"),
        "marker": finish("Dull rescue label", "#8b7954", .93, surface="cloth"),
    }
    slots = {}
    for side,name in [(-1,"l"),(1,"r")]:
        slots["boot_"+name] = add_boot("Boot "+name.upper(),side,material)
        slots["knee_"+name] = build_knee("Knee "+name.upper(),side,material)
        if side < 0:
            slots["cargo_"+name] = add_field_case("Field kit",side,material)
        else:
            slots["cargo_"+name] = add_cargo("Rescue pouch",side,material)
    return slots

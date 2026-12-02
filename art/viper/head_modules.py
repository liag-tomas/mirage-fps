"""Original exterior-only optical gear and helmet accessories for VIPER."""
from math import cos, pi, sin, tau

from mathutils import Vector

from head import button, housing, mesh, path
from materials import finish


def optics_frame(center, direction):
    origin = Vector(center)
    axis = Vector(direction).normalized()
    across = (Vector((1, 0, 0)) - axis * axis.x).normalized()
    rise = axis.cross(across)

    def point(x, y, depth):
        return origin + across * x + rise * y + axis * depth

    return point


def lathe(name, material, point, sections, sides=24, phase=0, pinch=1):
    vertices, faces, uv = [], [], []
    for row, (depth, radius) in enumerate(sections):
        for i in range(sides):
            angle = tau * i / sides + phase
            vertices.append(point(radius * cos(angle), pinch * radius * sin(angle), depth))
            uv.append((i / sides, row / max(1, len(sections) - 1)))
    for row in range(len(sections) - 1):
        for i in range(sides):
            a = row * sides + i
            b = row * sides + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    return mesh(name, vertices, faces, material, uv)


def material_library():
    return {
        "shell": finish("Raised optics dark olive composite", "#525a4f", .64, .12, "polymer"),
        "shoulder": finish("Optics machined graphite rim", "#444a46", .49, .42, "metal"),
        "rim": finish("Optics abrasion on bezels", "#7a7764", .43, .42, "metal"),
        "seal": finish("Optics black perimeter seals", "#232823", .94, 0, "rubber"),
        "lens": finish("Optics layered dark cyan glass", "#26595c", .17, .29, "plain"),
        "inner": finish("Optics inner smoked emerald edge", "#193c3a", .26, .23, "plain"),
        "amber": finish("Faded amber inspection paint", "#a08750", .65, .07, "plain"),
        "fabric": finish("Helmet accessory keeper webbing", "#5d624e", .94, 0, "nylon"),
        "battery": finish("Rear molded slate battery case", "#454b46", .66, .14, "polymer"),
        "ceramic": finish("Translucent green locator cover", "#839480", .35, .05, "plain"),
        "iron": finish("Helmet attachment fasteners", "#88877c", .38, .62, "metal"),
    }


def low_profile_optics(material):
    # The raised pods frame the brow without covering the protective lenses.
    housing("Optics angular cradle", material["shoulder"], (0, 1.811, .114),
            (.058, .052, .044), .009, (.21, 0, 0))
    housing("Cradle reinforced center", material["shell"], (0, 1.830, .128),
            (.047, .023, .036), .006, (.27, 0, 0))
    housing("Cradle horizontal bridge", material["battery"], (0, 1.851, .119),
            (.107, .026, .031), .007, (.14, 0, 0))
    button("Lift hinge inset pin", material["iron"], (-.034, 1.824, .124),
           (.033, 1.824, .124), .008, 16)
    for sign in (-1, 1):
        x = sign * .042
        point = optics_frame((x, 1.863 + .002 * sign, .125), (sign * .105, .63, .77))
        pod = "Left" if sign < 0 else "Right"
        lathe(pod + " contoured optical chamber", material["shell"], point,
              [(-.035, .003), (-.035, .016), (-.031, .022), (-.021, .024),
               (.003, .024), (.014, .021), (.022, .021), (.027, .019)], 16, pi / 16, .93)
        lathe(pod + " ribbed rubber relief collar", material["seal"], point,
              [(.009, .020), (.013, .023), (.023, .023), (.027, .020)], 16, pi / 16)
        lathe(pod + " anodized front flange", material["shoulder"], point,
              [(.024, .020), (.028, .023), (.034, .023), (.036, .020), (.036, .0155)], 28)
        lathe(pod + " aged front edge", material["rim"], point,
              [(.0351, .021), (.0364, .0205), (.0364, .0182), (.0357, .0177)], 28)
        lathe(pod + " recessed optics inner barrel", material["seal"], point,
              [(.0357, .0177), (.0355, .0157), (.028, .0143)], 28)
        lathe(pod + " ground lens shoulder", material["inner"], point,
              [(.028, .0143), (.028, .0127), (.0292, .0119)], 28)
        lathe(pod + " convex teal lens", material["lens"], point,
              [(.0292, .0119), (.0304, .010), (.0317, .0064), (.0322, .00024)], 28)
        for angle in (.14 * pi, .45 * pi, .79 * pi):
            phi = angle if sign > 0 else pi - angle
            radial_x, radial_y = cos(phi), sin(phi)
            path(pod + " molded cooling detail", material["shoulder"],
                 [point(radial_x * .0245, radial_y * .0229, z)
                  for z in (-.018, -.012, -.005, .003)], .0016, 5)
        for corner in (-1, 1):
            a = point(corner * .011, -.013, .027)
            b = point(corner * .011, -.013, .0283)
            button(pod + " bezel inset fastener", material["iron"], a, b, .0015, 8)
        path(pod + " short collar paint witness", material["amber"],
             [point(.018 * sign, .008, .031), point(.0198 * sign, .009, .0327),
              point(.0202 * sign, .0094, .034)], .00115, 5)
    housing("Upper optics locking lever", material["shoulder"], (-.030, 1.838, .146),
            (.014, .025, .008), .003, (.35, 0, -.22))
    housing("Lever amber grip insert", material["amber"], (-.031, 1.838, .151),
            (.008, .010, .002), .0015, (.35, 0, -.22))
    path("Optics neck cable elbow", material["seal"],
         [(.031, 1.835, .105), (.044, 1.831, .100), (.051, 1.839, .091),
          (.057, 1.843, .070), (.067, 1.830, .047)], .0027, 8)


def locator(material):
    housing("Side locator rail foot", material["shoulder"], (.115, 1.771, -.019),
            (.016, .024, .063), .004, (.14, 0, .08))
    housing("Asymmetric molded locator shell", material["shell"], (.125, 1.783, -.019),
            (.025, .027, .067), .008, (.16, .08, .14))
    housing("Locator field of view seal", material["seal"], (.134, 1.784, .013),
            (.015, .017, .007), .004, (.13, .11, .10))
    housing("Locator frost cover", material["ceramic"], (.134, 1.784, .017),
            (.011, .013, .003), .0026, (.13, .11, .10))
    for index in range(3):
        housing("Locator retention edges", material["seal"], (.1384, 1.784, -.040 + .008 * index),
                (.0021, .014, .003), .0008, (.18, 0, .16))
    housing("Tiny locator ID paint", material["amber"], (.137, 1.790, -.012),
            (.0014, .0032, .013), .0005, (.13, .11, .10))
    button("Locator stop fastener", material["iron"], (.137, 1.777, -.042),
           (.140, 1.777, -.042), .0016, 10)


def rear_hardware(material):
    housing("Shaped rear power carrier seat", material["fabric"], (0, 1.762, -.145),
            (.124, .067, .025), .014, (-.08, 0, 0))
    housing("Rear curved power carrier", material["battery"], (-.006, 1.766, -.158),
            (.112, .062, .030), .013, (-.09, 0, 0))
    housing("Raised rear power lid molding", material["shell"], (-.006, 1.767, -.173),
            (.102, .047, .008), .010, (-.09, 0, 0))
    path("Rear power cover perimeter seam", material["seal"],
         [(-.054, 1.766, -.173), (-.050, 1.779, -.178), (-.036, 1.787, -.180),
          (.025, 1.787, -.180), (.041, 1.777, -.178), (.044, 1.758, -.174),
          (.027, 1.749, -.177), (-.035, 1.748, -.177), (-.054, 1.758, -.173),
          (-.054, 1.766, -.173)], .0011)
    for i in range(5):
        width = .035 + i * .002
        y = 1.753 + i * .006
        housing("Broad rear case rub rib", material["shoulder"], (-.017, y, -.178),
                (width, .0022, .0025), .0011, (-.09, 0, 0))
    for sign in (-1, 1):
        x = sign * .048
        housing("Rear woven carrier strap", material["fabric"], (x, 1.778, -.174),
                (.0128, .059, .007), .0025, (-.12, 0, sign * .10))
        housing("Rear strap webbing lock", material["shoulder"], (x, 1.754, -.181),
                (.016, .015, .005), .0024, (-.13, 0, sign * .10))
        button("Power carrier exposed screw", material["iron"], (x * .8, 1.773, -.177),
               (x * .8, 1.773, -.181), .0024, 10)
    housing("Recessed rear status strip", material["seal"], (.018, 1.778, -.1795),
            (.020, .008, .0034), .0016)
    for i in range(3):
        housing("Small rear indicator inset", material["ceramic" if i == 0 else "rim"],
                (.013 + .0047 * i, 1.778, -.1815), (.0024, .0024, .0007), .00032)
    housing("Right rear cable gland", material["battery"], (.053, 1.780, -.153),
            (.018, .015, .017), .004, (0, .35, .05))
    path("Laced optical harness", material["seal"],
         [(.057, 1.783, -.158), (.077, 1.783, -.147), (.091, 1.785, -.116),
          (.104, 1.791, -.071), (.113, 1.793, -.028), (.108, 1.801, .014),
          (.089, 1.812, .036), (.067, 1.830, .047)], .0025, 8)
    for x, y, z in [(.090, 1.786, -.115), (.110, 1.795, -.048), (.102, 1.804, .020)]:
        housing("Harness fabric anchor", material["fabric"], (x, y, z),
                (.007, .012, .016), .0018, (-.13, 0, -.57))
    housing("Secondary spare loop anchor", material["fabric"], (-.083, 1.786, -.116),
            (.015, .027, .025), .003, (-.17, .29, .39))
    path("Secondary spare loop", material["seal"],
         [(-.082, 1.797, -.125), (-.085, 1.814, -.121), (-.068, 1.816, -.111),
          (-.063, 1.798, -.121)], .0025, 7)


def add_head_modules():
    materials = material_library()
    low_profile_optics(materials)
    locator(materials)
    rear_hardware(materials)

"""Neutral presentation in the editable Blender file."""
from math import cos, pi, sin

import bmesh
import bpy
from mathutils import Matrix, Vector

from materials import finish


def point(x, y, z):
    return Vector((x, -z, y))


def aim(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()


def anatomical_tube(name, rings, surface, phase=0):
    segments = 40
    vertices, faces = [], []
    for row, (center, width, depth, folds) in enumerate(rings):
        earlier = rings[max(0, row - 1)][0]
        later = rings[min(len(rings) - 1, row + 1)][0]
        axis = (later - earlier).normalized()
        side = axis.cross(Vector((0, 1, 0))).normalized()
        forward = side.cross(axis)
        for index in range(segments):
            angle = index * 2 * pi / segments
            wrinkle = folds * (sin(3 * angle + row * .65 + phase) + .45 * sin(6 * angle - row * 1.4))
            vertices.append(center + side * cos(angle) * width * (1 + wrinkle)
                            + forward * sin(angle) * depth * (1 + wrinkle)
                            + axis * (wrinkle * width * .27))
            if row + 1 < len(rings):
                a = row * segments + index
                b = row * segments + (index + 1) % segments
                faces.append((a, a + segments, b + segments, b))
    faces.extend((tuple(range(segments - 1, -1, -1)),
                  tuple((len(rings) - 1) * segments + i for i in range(segments))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    tex = mesh.uv_layers.new(name="Fabric")
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
        seam = any(vertex % segments == segments - 1 for vertex in face.vertices)
        for loop in face.loop_indices:
            row, col = divmod(mesh.loops[loop].vertex_index, segments)
            u = 1 if seam and col == 0 else col / segments
            tex.uv[loop].vector = (u, row / (len(rings) - 1))
    edit = bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
    edit.to_mesh(mesh)
    edit.free()
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(surface)
    bpy.context.collection.objects.link(obj)


def apply_images(material, color_path, normal_path, strength=.65):
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes.get("Principled BSDF")
    color, normal = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeTexImage")
    color.image = bpy.data.images.load(str(color_path), check_existing=True)
    normal.image = bpy.data.images.load(str(normal_path), check_existing=True)
    normal.image.colorspace_settings.name = "Non-Color"
    mapping = nodes.new("ShaderNodeNormalMap")
    mapping.inputs["Strength"].default_value = strength
    links.new(color.outputs["Color"], shader.inputs["Base Color"])
    links.new(normal.outputs["Color"], mapping.inputs["Color"])
    links.new(mapping.outputs["Normal"], shader.inputs["Normal"])


def face_scan(folder):
    bpy.ops.import_scene.gltf(filepath=str(folder / "head.glb"))
    scan = next(obj for obj in bpy.context.selected_objects if obj.type == "MESH")
    scan.name = "Existing head scan under the mask"
    skin = finish("Existing skin scan", "#b78e77", .84, surface="plain")
    apply_images(skin, folder / "skin.jpg", folder / "skin-normal.jpg", .57)
    scan.data.materials.clear()
    scan.data.materials.append(skin)
    edit = bmesh.new()
    edit.from_mesh(scan.data)

    def smooth(v, a, b):
        t = max(0, min(1, (v-a)/(b-a)))
        return t*t*(3-2*t)

    bmesh.ops.delete(edit, geom=[v for v in edit.verts if v.co.z < -1.24], context="VERTS")
    for vertex in edit.verts:
        x, raw_depth, height = vertex.co
        x, y, z = .049*x+.004, .051*height+1.626, -.049*raw_depth-.023
        taper, covered = smooth(y, 1.555, 1.608), smooth(y, 1.646, 1.678)*(1-smooth(y, 1.702, 1.732))
        z = -.022+(z+.022)*(.69+.31*taper)-.012*covered*smooth(z, .062, .103)
        vertex.co = point(x*(.76+.24*taper), y, z)
    edit.to_mesh(scan.data)
    edit.free()
    scan.matrix_world = Matrix.Identity(4)
    for face in scan.data.polygons:
        face.use_smooth = True
    return scan


def trousers(surface):
    segments=40
    vertices, faces = [], []

    def join(previous, current):
        for index in range(segments):
            j=(index+1)%segments
            faces.append((previous[index],previous[j],current[j],current[index]))

    previous=None
    for y,w,d in [(.989,.155,.115),(.958,.169,.118),(.920,.179,.125),
                  (.872,.193,.131),(.838,.201,.128),(.810,.199,.120)]:
        ring=list(range(len(vertices),len(vertices)+segments))
        for i in range(segments):
            angle=i*2*pi/segments
            vertices.append(point(w*sin(angle),y-.016*sin(angle)**2,d*cos(angle)-.008))
        if previous:join(previous,ring)
        previous=ring
    hips=previous
    half=segments//2
    crotch=list(range(len(vertices),len(vertices)+half-1))
    for i in range(half+1,segments):
        angle=i*2*pi/segments
        vertices.append(point(0,.81-.057*sin(angle)**2,.12*cos(angle)-.008))
    for side in (-1,1):
        outer=hips[:half+1] if side==1 else [hips[0],*reversed(hips[half:])]
        previous=outer+crotch
        for row,(x,y,z,w,d,fold) in enumerate([
            (.113,.764,.003,.104,.101,.032),(.118,.719,.012,.103,.101,.030),
            (.121,.660,.015,.096,.093,.034),(.126,.592,.020,.088,.082,.043),
            (.128,.529,.023,.082,.077,.056),(.128,.476,.020,.078,.075,.038),
            (.134,.418,.011,.075,.074,.060),(.137,.366,.004,.074,.073,.049),
            (.142,.307,-.001,.065,.065,.040),(.147,.265,-.006,.059,.056,.064),
            (.150,.210,-.008,.055,.053,.054),(.151,.186,-.008,.053,.048,.047),
            (.151,.160,-.007,.045,.045,.019),
        ]):
            ring=list(range(len(vertices),len(vertices)+segments))
            for i in range(segments):
                angle=i*2*pi/segments
                wrinkle=fold*(sin(angle*2+row*.84+side)+.53*sin(5*angle-row*.55))
                vertices.append(point(side*(x+sin(angle)*w*(1+wrinkle)),y+wrinkle*.025,z+cos(angle)*d*(1+wrinkle)))
            join(previous,ring)
            previous=ring
    mesh=bpy.data.meshes.new("Continuous articulated trouser fitting")
    mesh.from_pydata(vertices,[],faces)
    uv=mesh.uv_layers.new(name="Fabric")
    for face in mesh.polygons:
        face.use_smooth=True
        for loop in face.loop_indices:
            x,z,y=mesh.vertices[mesh.loops[loop].vertex_index].co
            uv.uv[loop].vector=(x*1.9+z*.75+.5,y*1.8)
    edit=bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(edit,faces=list(edit.faces))
    edit.to_mesh(mesh)
    edit.free()
    obj=bpy.data.objects.new("Combat trousers",mesh)
    mesh.materials.append(surface)
    bpy.context.collection.objects.link(obj)


def build_studio(root, uniform_folder, head_drop):
    uniform=finish("Field uniform, color and thread", "#4e5551", .89, surface="plain")
    apply_images(uniform,uniform_folder / "uniform.png",uniform_folder / "uniform-normal.png")
    glove=finish("Glove grain", "#3a3f3a", .88, surface="leather")
    trousers(uniform)
    for side in [-1,1]:
        sign = "L" if side < 0 else "R"
        sleeve = [(point(side*x,y,z),w,d,f) for x,y,z,w,d,f in [
            (.160,1.444,-.01,.029,.030,.018),(.186,1.432,-.011,.050,.052,.024),
            (.217,1.421,-.012,.062,.059,.036),(.246,1.403,-.013,.070,.068,.031),
            (.261,1.368,-.013,.074,.070,.041),(.283,1.287,-.006,.064,.060,.032),
            (.309,1.220,.012,.058,.055,.060),(.315,1.169,.033,.056,.053,.051),
            (.328,1.119,.052,.050,.048,.044),(.344,1.061,.081,.043,.040,.043),
            (.350,1.009,.106,.034,.032,.036),(.352,.991,.111,.029,.026,.022),
        ]]
        palm = [(point(side*x,y,z),w,d,f) for x,y,z,w,d,f in [
            (.352,1.014,.102,.032,.025,.03),(.354,.986,.120,.032,.023,.025),
            (.354,.949,.132,.035,.024,.018),(.355,.917,.140,.033,.019,.013),
            (.355,.907,.141,.027,.016,.010),
        ]]
        anatomical_tube("Fitted sleeve " + sign,sleeve,uniform,side*.73)
        anatomical_tube("Glove palm " + sign,palm,glove)
        for digit in range(4):
            x = .332+digit*.015
            tip = .055-.007*abs(digit-1)
            finger = [(point(side*x,.924,.143),.009,.009,.02),
                      (point(side*x,.903,.154),.009,.009,.04),
                      (point(side*(x-.001),.917-tip,.163),.007,.007,.018),
                      (point(side*(x-.006),.91-tip,.158),.003,.004,0)]
            anatomical_tube(f"Glove {sign} finger {digit + 1}",finger,glove)
        thumb = [(point(side*.331,.972,.119),.013,.012,.026),
                 (point(side*.316,.947,.136),.011,.010,.020),
                 (point(side*.313,.923,.145),.009,.008,.017),
                 (point(side*.318,.913,.146),.004,.005,0)]
        anatomical_tube("Glove thumb " + sign,thumb,glove)
    face_scan(root / "src" / "assets" / "face").location.z=head_drop
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.name="Studio floor"
    bpy.context.object.location.z=-.002
    bpy.context.object.data.materials.append(finish("Studio floor", "#464c4b", .95, surface="plain"))
    focus=point(0,1.01,0)
    for name, position, watts, size, color in [
        ("Warm main",point(-2.5,3.6,3.0),370,3.1,(1.0,.86,.74)),
        ("Soft cool fill",point(2.2,2.3,2.0),200,2.7,(.79,.89,1.0)),
        ("Soft rim",point(1.1,2.7,-2.8),420,2.1,(.86,.93,1.0)),
    ]:
        data=bpy.data.lights.new(name,"AREA")
        data.energy,data.size,data.color=watts,size,color
        lamp=bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(lamp)
        lamp.location=position
        aim(lamp,focus)
    scene=bpy.context.scene
    scene.world=bpy.data.worlds.new("Neutral studio")
    scene.world.use_nodes=True
    scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value=.29
    data=bpy.data.cameras.new("VIPER full figure")
    data.type,data.ortho_scale="ORTHO",2.13
    camera=bpy.data.objects.new("VIPER full figure",data)
    bpy.context.collection.objects.link(camera)
    camera.location=point(2.38,1.55,4.7)
    aim(camera,point(0,.94,0))
    scene.camera=camera
    scene.render.engine="CYCLES"
    scene.cycles.samples=32
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y,scene.render.resolution_percentage=1000,1280,100
    bpy.ops.object.select_all(action="DESELECT")
    if bpy.context.screen:
        for area in bpy.context.screen.areas:
            if area.type=="VIEW_3D":
                region=area.spaces.active.region_3d
                region.view_distance=2.5
                region.view_location=point(0,.94,0)
                region.view_rotation=camera.rotation_euler.to_quaternion()
                region.view_perspective="CAMERA"

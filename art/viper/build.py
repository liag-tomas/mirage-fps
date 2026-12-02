"""Export the VIPER outfit. Run with Blender in background mode."""
import argparse
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from carrier import build_carrier
from garment_fit import write_fit
from head import build_head
from head_modules import add_head_modules
from legs import build_legs
from materials import write_uniform

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def new_meshes(build):
    previous = set(bpy.data.objects)
    build()
    return [obj for obj in bpy.context.scene.objects if obj not in previous and obj.type == "MESH"]


def select_only(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def clone_slot_for_export(parts):
    # Linking objects invalidates the dependency graph. Read the evaluated
    # originals first so a slot with many small fittings needs one evaluation.
    graph = bpy.context.evaluated_depsgraph_get()
    copies = []
    for original in parts:
        source = original.evaluated_get(graph)
        mesh = bpy.data.meshes.new_from_object(source, preserve_all_data_layers=True, depsgraph=graph)
        mesh.transform(source.matrix_world)
        copies.append(bpy.data.objects.new("Export " + original.name, mesh))
    for duplicate in copies:
        bpy.context.collection.objects.link(duplicate)
    return copies


def export_outfit(slots, target):
    exported = []
    for name, parts in slots.items():
        if not parts:
            raise ValueError(f"VIPER slot has no meshes: {name}")
        copies = clone_slot_for_export(parts)
        select_only(copies)
        bpy.ops.object.join()
        mesh = bpy.context.view_layer.objects.active
        mesh.name = "Viper_" + name
        exported.append(mesh)
    select_only(exported)
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", use_selection=True,
                             export_cameras=False, export_lights=False, export_animations=False,
                             export_tangents=False, export_yup=True)
    for mesh in exported:
        bpy.data.objects.remove(mesh, do_unlink=True)


def pose_collection(name, parts, offset, degrees=0):
    origin = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(origin)
    origin.empty_display_type = "PLAIN_AXES"
    origin.empty_display_size = .075
    for obj in parts:
        world = obj.matrix_world.copy()
        obj.parent = origin
        obj.matrix_world = world
    origin.location = Vector((offset[0], -offset[2], offset[1]))
    origin.rotation_euler.z = degrees
    return origin


def save_studio(slots, target, uniform_folder):
    from studio import build_studio

    head_drop = -.073
    pose_collection("Helmet, mask and comms", slots["head"], (0, head_drop, 0))
    pose_collection("Uniform, plate carrier and pack", slots["carrier"], (0, 0, 0))
    for side, sign in [("l", -1), ("r", 1)]:
        pose_collection("Boot " + side, slots["boot_" + side], (sign * .15, .015, 0), sign * -.11)
        pose_collection("Knee guard " + side, slots["knee_" + side], (sign * .128, .484, .091))
        pose_collection("Cargo gear " + side, slots["cargo_" + side], (sign * .21, .691, .015))
    build_studio(uniform_folder)
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(target), relative_remap=False)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--dest", type=Path, default=ROOT / "src" / "assets" / "viper")
    parser.add_argument("--blend", type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    args.dest.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    slots={"head":new_meshes(build_head)+new_meshes(add_head_modules),
           "carrier":new_meshes(build_carrier),**build_legs()}
    bpy.context.view_layer.update()
    write_uniform(args.dest)
    write_fit(args.dest)
    export_outfit(slots,args.dest / "outfit.glb")
    if args.blend:
        args.blend.parent.mkdir(parents=True,exist_ok=True)
        save_studio(slots,args.blend,args.dest)


if __name__ == "__main__":
    main()

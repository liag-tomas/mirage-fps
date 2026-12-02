"""Packed, tileable detail textures for the game meshes."""
from functools import lru_cache
from pathlib import Path
import struct
import tempfile
import zlib

import bpy
import numpy as np

_image_dir = tempfile.TemporaryDirectory(prefix="viper-materials-")


def png(path, pixels):
    height, width, channels = pixels.shape

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    rows = b"".join(b"\0" + row.tobytes() for row in pixels)
    header = struct.pack(">IIBBBBB", width, height, 8, {3: 2, 4: 6}[channels], 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
                     chunk(b"IDAT", zlib.compress(rows, 8)) + chunk(b"IEND", b""))


def rgb(hex_color):
    value = hex_color.removeprefix("#")
    if len(value) != 6:
        raise ValueError(f"Expected six-digit material color, got {hex_color}")
    return np.array([int(value[i:i + 2], 16) for i in (0, 2, 4)], dtype=float)


def linear(color):
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in color / 255)


def axes(size):
    axis = np.arange(size) / size
    return np.meshgrid(axis, axis)


def noise_fields(size, frequency, random):
    """Periodic value noise with smooth interpolation inside each cell."""
    u, v = axes(size)
    x, y = u * frequency, v * frequency
    i, j = x.astype(int), y.astype(int)
    tx, ty = x % 1, y % 1
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    grid = random.uniform(-1, 1, (frequency, frequency))
    right, top = (i + 1) % frequency, (j + 1) % frequency
    a = grid[j, i] * (1 - tx) + grid[j, right] * tx
    b = grid[top, i] * (1 - tx) + grid[top, right] * tx
    return a * (1 - ty) + b * ty


def normals(height, scale):
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * scale
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * scale
    normal = np.stack((-dx, dy, np.ones_like(height)), axis=2)
    return ((normal / np.linalg.norm(normal, axis=2, keepdims=True) * .5 + .5) * 255).astype(np.uint8)


@lru_cache(maxsize=None)
def surface_fields(surface):
    size = 192
    u, v = axes(size)
    rnd = np.random.default_rng(441)
    cloud = noise_fields(size, 4, rnd) * .61 + noise_fields(size, 13, rnd) * .33
    speckle = rnd.normal(0, .22, (size, size))
    if surface in ("cloth", "nylon"):
        count = 42 if surface == "nylon" else 53
        warp = np.sin(2 * np.pi * (u * count + v * 2))
        weft = np.sin(2 * np.pi * (v * count - u * 2))
        weave = warp * weft
        height = (warp + weft) * .26 + weave * .28 + speckle * .32
        return cloud * .077 + weave * .022 + speckle * .017, normals(height, .19)
    if surface in ("leather", "rubber"):
        grain = noise_fields(size, 63, rnd)
        height = grain * .55 + speckle * .3 + cloud * .18
        return cloud * .102 + grain * .045 + speckle * .041, normals(height, .27)
    grain = noise_fields(size, 83, rnd)
    scratch = np.sin(2 * np.pi * (v * 31 + u * 11)) * noise_fields(size, 14, rnd)
    strength = .16 if surface == "metal" else .08
    return cloud * .067 + grain * .052 + scratch * strength, normals(grain * .45 + scratch * .16, .14)


def _packed_image(name, pixels, color):
    path = Path(_image_dir.name) / f"{len(bpy.data.images):04d}.png"
    png(path, pixels)
    photo = bpy.data.images.load(str(path))
    photo.name = name
    photo.colorspace_settings.name = "sRGB" if color else "Non-Color"
    photo.pack()
    return photo


@lru_cache(maxsize=None)
def _normal_image(surface):
    return _packed_image(f"VIPER {surface} surface normal", surface_fields(surface)[1], False)


def _sampler(mat, image, location):
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.location = location
    return tex


@lru_cache(maxsize=None)
def finish(name, color, roughness=.83, metalness=0, surface="nylon", opacity=1):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    base = rgb(color)
    rgba = (*linear(base), opacity)
    material.diffuse_color = rgba
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metalness
    if opacity < 1:
        material.surface_render_method = "BLENDED"
        material.use_backface_culling = True
        shader.inputs["Alpha"].default_value = opacity
    if surface != "plain":
        tone, _ = surface_fields(surface)
        pixels = np.clip(base * (1 + tone[..., None]), 0, 255).astype(np.uint8)
        image = _packed_image(name + " color", pixels, True)
        base_texture = _sampler(material, image, (-500, 180))
        material.node_tree.links.new(base_texture.outputs["Color"], shader.inputs["Base Color"])
        normal_texture = _sampler(material, _normal_image(surface), (-550, -140))
        normal_map = material.node_tree.nodes.new("ShaderNodeNormalMap")
        normal_map.location = (-240, -140)
        normal_map.inputs["Strength"].default_value = .63
        material.node_tree.links.new(normal_texture.outputs["Color"], normal_map.inputs["Color"])
        material.node_tree.links.new(normal_map.outputs["Normal"], shader.inputs["Normal"])
    return material


def uniform_pixels():
    """Low-contrast field pattern and separate thread normal in the same UV space."""
    size = 512
    u, v = axes(size)
    random = np.random.default_rng(637)
    dust = noise_fields(size, 4, random)
    pattern = noise_fields(size, 10, random)*.61 + noise_fields(size, 22, random)*.31
    fragments = noise_fields(size, 53, random)*.15
    pigment = np.tanh((pattern + fragments - .13)*12) + .34*np.tanh((pattern+fragments+.19)*11)
    warp = np.sin(2 * np.pi * (u * 127 + v * 3 + .31 * pattern))
    weft = np.sin(2 * np.pi * (v * 131 + u * 2 + .27 * pattern))
    grain = random.normal(0, .4, (size, size))
    tone = dust * 5 + warp * weft * 2.2 + grain * 2.6
    color = np.array([76., 81., 77.]) + pigment[..., None]*[10., 8., 5.] + tone[..., None]
    normal = normals((warp + weft) * .31 + warp * weft * .21 + grain * .35, .24)
    return np.clip(color, 0, 255).astype(np.uint8), normal


def write_uniform(directory):
    color, normal = uniform_pixels()
    png(directory / "uniform.png", color)
    png(directory / "uniform-normal.png", normal)

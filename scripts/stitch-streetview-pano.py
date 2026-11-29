import json
import math
import os
import sys

import numpy as np
from PIL import Image


def stitch_tiles(manifest):
    tiles_dir = manifest["tiles_dir"]
    cols = int(manifest["cols"])
    rows = int(manifest["rows"])
    tile_w = int(manifest["tile_w"])
    tile_h = int(manifest["tile_h"])
    valid_w = min(int(manifest["valid_w"]), cols * tile_w)
    valid_h = min(int(manifest["valid_h"]), rows * tile_h)
    out_pano = manifest["out_pano"]

    canvas = Image.new("RGB", (cols * tile_w, rows * tile_h))
    missing = 0
    for y in range(rows):
        for x in range(cols):
            tile_path = os.path.join(tiles_dir, f"tile_{x}_{y}.jpg")
            if not os.path.exists(tile_path):
                missing += 1
                continue
            with Image.open(tile_path) as tile:
                canvas.paste(tile.convert("RGB"), (x * tile_w, y * tile_h))

    if missing == cols * rows:
        raise RuntimeError(f"No tiles found in {tiles_dir}")

    if valid_w != canvas.width or valid_h != canvas.height:
        canvas = canvas.crop((0, 0, valid_w, valid_h))

    os.makedirs(os.path.dirname(os.path.abspath(out_pano)), exist_ok=True)
    canvas.save(out_pano, format="JPEG", quality=92, subsampling=0)
    return canvas


def project_rectilinear(equirect_arr, pano_heading, view):
    valid_h, valid_w, _ = equirect_arr.shape
    width = int(view["width"])
    height = int(view["height"])
    fov_deg = float(view["fov"])
    heading_deg = float(view["heading"])
    pitch_deg = float(view["pitch"])

    fx = (width * 0.5) / math.tan(math.radians(fov_deg) * 0.5)

    px = np.arange(width, dtype=np.float32) - (width - 1) * 0.5
    py = (height - 1) * 0.5 - np.arange(height, dtype=np.float32)
    x_cam, y_cam = np.meshgrid(px, py)
    z_cam = np.full_like(x_cam, fx, dtype=np.float32)

    # Rotate camera rays by pitch (around X: +pitch looks up).
    pitch_rad = math.radians(pitch_deg)
    cp = math.cos(pitch_rad)
    sp = math.sin(pitch_rad)
    x1 = x_cam
    y1 = y_cam * cp + z_cam * sp
    z1 = -y_cam * sp + z_cam * cp

    # Rotate by relative yaw (around Y: +yaw turns clockwise / increases heading).
    yaw_rad = math.radians(heading_deg - pano_heading)
    cy = math.cos(yaw_rad)
    sy = math.sin(yaw_rad)
    rx = x1 * cy + z1 * sy
    ry = y1
    rz = -x1 * sy + z1 * cy

    norm = np.sqrt(rx * rx + ry * ry + rz * rz)
    lon = np.arctan2(rx, rz)
    lat = np.arcsin(np.clip(ry / norm, -1.0, 1.0))

    u = ((lon / (2.0 * math.pi) + 0.5) * valid_w) % valid_w
    v = np.clip((0.5 - lat / math.pi) * (valid_h - 1), 0.0, float(valid_h - 1))

    u0 = np.floor(u).astype(np.int32) % valid_w
    v0 = np.floor(v).astype(np.int32)
    u1 = (u0 + 1) % valid_w
    v1 = np.minimum(v0 + 1, valid_h - 1)

    du = (u - np.floor(u))[..., None].astype(np.float32)
    dv = (v - v0)[..., None].astype(np.float32)

    w00 = (1.0 - du) * (1.0 - dv)
    w10 = du * (1.0 - dv)
    w01 = (1.0 - du) * dv
    w11 = du * dv

    out = (
        w00 * equirect_arr[v0, u0]
        + w10 * equirect_arr[v0, u1]
        + w01 * equirect_arr[v1, u0]
        + w11 * equirect_arr[v1, u1]
    )
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), mode="RGB")


def main():
    if len(sys.argv) < 2:
        print("Usage: python scripts/stitch-streetview-pano.py <manifest.json>", file=sys.stderr)
        sys.exit(1)

    with open(sys.argv[1], "r", encoding="utf-8") as f:
        manifest = json.load(f)

    pano_img = stitch_tiles(manifest)
    equirect_arr = np.asarray(pano_img, dtype=np.uint8)
    pano_heading = float(manifest.get("pano_heading", 0.0))

    rendered = []
    for view in manifest.get("views", []):
        out_path = view["out"]
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        crop = project_rectilinear(equirect_arr, pano_heading, view)
        crop.save(out_path, format="JPEG", quality=92, subsampling=0)
        rendered.append(out_path)

    print(
        json.dumps(
            {
                "panoPath": manifest["out_pano"],
                "panoWidth": pano_img.width,
                "panoHeight": pano_img.height,
                "viewsRendered": len(rendered),
            }
        )
    )


if __name__ == "__main__":
    main()

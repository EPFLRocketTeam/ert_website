#!/usr/bin/env python3
"""Automatically align and crop board member portraits to a uniform 3:4 frame.

Detects each person's face/eyes with OpenCV, centers them horizontally, locks
their eye line to a consistent vertical height, normalizes head scale, and
pads any tight studio margins using the sampled backdrop color.

Usage:
    python3 tools/align_board_photos.py          # align photos referenced in hugo/data/board_members.yml
    python3 tools/align_board_photos.py --dry-run
    python3 tools/align_board_photos.py --reset-yaml   # also clear manual object_position in board_members.yml
"""

from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np
import yaml
from PIL import Image, ImageOps

REPO_ROOT = Path(__file__).resolve().parent.parent
BOARD_YAML = REPO_ROOT / "hugo" / "data" / "board_members.yml"
STATIC_DIR = REPO_ROOT / "hugo" / "static"

OUT_W = 600
OUT_H = 800
TARGET_FACE_H_RATIO = 0.27  # face box height as fraction of output height
TARGET_EYE_Y_RATIO = 0.31   # eye line from top of output frame
TARGET_CENTER_X_RATIO = 0.50

SKIP_NAMES = {"DefaultProfile.png"}


def load_cascades() -> tuple[list[cv2.CascadeClassifier], list[cv2.CascadeClassifier]]:
    base = Path(cv2.data.haarcascades)
    face_cascades = [
        cv2.CascadeClassifier(str(base / "haarcascade_frontalface_default.xml")),
        cv2.CascadeClassifier(str(base / "haarcascade_frontalface_alt2.xml")),
    ]
    eye_cascades = [
        cv2.CascadeClassifier(str(base / "haarcascade_eye_tree_eyeglasses.xml")),
        cv2.CascadeClassifier(str(base / "haarcascade_eye.xml")),
    ]
    return face_cascades, eye_cascades


def detect_face_and_eyes(
    rgb: np.ndarray,
    face_cascades: list[cv2.CascadeClassifier],
    eye_cascades: list[cv2.CascadeClassifier],
) -> tuple[float, float, float] | None:
    """Return (center_x, eye_y, face_h) in image pixel coordinates."""
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    gray = cv2.equalizeHist(gray)
    h, w = gray.shape
    min_dim = max(40, int(min(h, w) * 0.12))

    faces = []
    for cascade in face_cascades:
        detected = cascade.detectMultiScale(
            gray, scaleFactor=1.08, minNeighbors=5, minSize=(min_dim, min_dim)
        )
        if len(detected) > 0:
            faces = detected
            break

    if len(faces) == 0:
        return None

    # Pick the largest face (weighted slightly toward upper-center of frame)
    def score(box):
        x, y, fw, fh = box
        cx = x + fw / 2
        cy = y + fh / 2
        dist = ((cx / w - 0.5) ** 2 + (cy / h - 0.35) ** 2) ** 0.5
        return (fw * fh) / (1.0 + dist)

    fx, fy, fw, fh = max(faces, key=score)
    center_x = fx + fw * 0.5
    eye_y = fy + fh * 0.38

    # Refine eye_y and center_x using detected eyes in the upper half of the face
    roi = gray[fy : fy + int(fh * 0.6), fx : fx + fw]
    for eye_cascade in eye_cascades:
        eyes = eye_cascade.detectMultiScale(
            roi, scaleFactor=1.08, minNeighbors=4, minSize=(max(12, fw // 10), max(12, fh // 10))
        )
        if len(eyes) >= 2:
            # Pick the two largest eyes that are horizontally separated
            eyes = sorted(eyes, key=lambda e: e[2] * e[3], reverse=True)[:2]
            e1, e2 = eyes[0], eyes[1]
            c1x, c1y = fx + e1[0] + e1[2] / 2, fy + e1[1] + e1[3] / 2
            c2x, c2y = fx + e2[0] + e2[2] / 2, fy + e2[1] + e2[3] / 2
            if abs(c1x - c2x) > fw * 0.2 and abs(c1y - c2y) < fh * 0.2:
                center_x = (c1x + c2x) / 2
                eye_y = (c1y + c2y) / 2
                break

    return center_x, eye_y, float(fh)


def sample_backdrop_color(rgb: np.ndarray) -> tuple[int, int, int]:
    """Sample median studio backdrop color from the top-left and top-right corners."""
    h, w, _ = rgb.shape
    patch = max(10, min(40, w // 12, h // 12))
    tl = rgb[0:patch, 0:patch].reshape(-1, 3)
    tr = rgb[0:patch, w - patch : w].reshape(-1, 3)
    samples = np.vstack([tl, tr])
    med = np.median(samples, axis=0)
    return int(med[0]), int(med[1]), int(med[2])


def align_image(
    img_path: Path,
    face_cascades: list[cv2.CascadeClassifier],
    eye_cascades: list[cv2.CascadeClassifier],
    dry_run: bool = False,
) -> str:
    pil_img = ImageOps.exif_transpose(Image.open(img_path)).convert("RGB")
    rgb = np.array(pil_img)
    h, w, _ = rgb.shape

    det = detect_face_and_eyes(rgb, face_cascades, eye_cascades)
    if det is None:
        return f"SKIP (no face detected): {img_path.name}"

    cx, eye_y, fh = det

    # Desired crop window in source pixel coordinates
    crop_h = fh / TARGET_FACE_H_RATIO
    crop_w = crop_h * (OUT_W / OUT_H)

    x0 = cx - crop_w * TARGET_CENTER_X_RATIO
    y0 = eye_y - crop_h * TARGET_EYE_Y_RATIO
    x1 = x0 + crop_w
    y1 = y0 + crop_h

    # Never extend below the bottom of the original photo (would create a floating torso).
    # If the desired crop extends past the bottom, zoom in slightly while keeping eye_y locked.
    if y1 > h:
        max_crop_h = (h - eye_y) / (1.0 - TARGET_EYE_Y_RATIO)
        if max_crop_h > fh * 1.8:
            crop_h = min(crop_h, max_crop_h)
            crop_w = crop_h * (OUT_W / OUT_H)
            x0 = cx - crop_w * TARGET_CENTER_X_RATIO
            y0 = eye_y - crop_h * TARGET_EYE_Y_RATIO
            x1 = x0 + crop_w
            y1 = y0 + crop_h

    bg = sample_backdrop_color(rgb)

    # Pad with studio backdrop if top/left/right extend beyond source bounds
    pad_l = max(0, int(np.ceil(-x0)))
    pad_t = max(0, int(np.ceil(-y0)))
    pad_r = max(0, int(np.ceil(x1 - w)))
    pad_b = max(0, int(np.ceil(y1 - h)))

    if pad_l or pad_t or pad_r or pad_b:
        canvas = Image.new("RGB", (w + pad_l + pad_r, h + pad_t + pad_b), bg)
        canvas.paste(pil_img, (pad_l, pad_t))
        pil_work = canvas
        x0 += pad_l
        y0 += pad_t
        x1 += pad_l
        y1 += pad_t
    else:
        pil_work = pil_img

    cropped = pil_work.crop((int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))))
    aligned = cropped.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)

    info = (
        f"OK {img_path.name}: {w}x{h} -> {OUT_W}x{OUT_H} "
        f"(face_cx={cx/w:.2f}, eye_y={eye_y/h:.2f}, pad=[L{pad_l},T{pad_t},R{pad_r},B{pad_b}])"
    )
    if not dry_run:
        if img_path.suffix.lower() in {".jpg", ".jpeg"}:
            aligned.save(img_path, format="JPEG", quality=90, optimize=True)
        else:
            aligned.save(img_path, format="PNG", optimize=True)
    return info


def main() -> None:
    parser = argparse.ArgumentParser(description="Auto-align board member portraits to uniform 3:4.")
    parser.add_argument("--dry-run", action="store_true", help="Inspect detections without modifying files")
    parser.add_argument("--reset-yaml", action="store_true", help="Remove manual object_position overrides in board_members.yml")
    args = parser.parse_args()

    members = yaml.safe_load(BOARD_YAML.read_text(encoding="utf-8"))
    face_cascades, eye_cascades = load_cascades()

    for m in members:
        rel = m.get("image", "").lstrip("/")
        if not rel:
            continue
        img_path = STATIC_DIR / rel
        if img_path.name in SKIP_NAMES or not img_path.exists():
            print(f"SKIP: {rel}")
            continue
        print(align_image(img_path, face_cascades, eye_cascades, dry_run=args.dry_run))

    if args.reset_yaml and not args.dry_run:
        for m in members:
            m.pop("object_position", None)
        BOARD_YAML.write_text(
            "# Board Members\n" + yaml.safe_dump(members, sort_keys=False, allow_unicode=True),
            encoding="utf-8",
        )
        print(f"Cleared manual object_position overrides in {BOARD_YAML.relative_to(REPO_ROOT)}")


if __name__ == "__main__":
    main()

import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS_OUT_DIR = ROOT / "public" / "assets"
RAW_MANIFEST = Path(__file__).resolve().parent / "raw_bosses.json"
REF_LANDSCAPE = Path(
    r"C:\Users\wzw\.gemini\antigravity\brain\1477eb78-0e7d-41b8-ab5c-9ceedb46bdb7\.user_uploaded\media_1796585976536_552ee135.jpg"
)


def fix_parchment():
    bosses = json.loads(RAW_MANIFEST.read_text(encoding="utf-8"))
    stack = []
    for item in bosses[:35]:
        img = cv2.imread(item["raw_file"])
        if img is not None and img.shape[:2] == (730, 1460):
            stack.append(img)

    median_bgr = np.median(np.stack(stack, axis=0), axis=0).astype(np.uint8)

    # Inpaint PLAYFLOCK watermark in bottom-right
    mask_logo = np.zeros(median_bgr.shape[:2], dtype=np.uint8)
    roi = median_bgr[615:730, 1180:1460]
    gray_roi = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    logo_mask = (gray_roi > 135).astype(np.uint8) * 255
    logo_mask = cv2.dilate(logo_mask, np.ones((7, 7), np.uint8), iterations=2)
    mask_logo[615:730, 1180:1460] = logo_mask
    clean_bgr = cv2.inpaint(median_bgr, mask_logo, 7, cv2.INPAINT_TELEA)

    # Replace the center boss-ghost region (x: 540..910, y: 140..715)
    # by smoothly blending clean parchment from the left & right flanks!
    x1, x2 = 530, 920
    y1, y2 = 135, 725
    w = x2 - x1  # 390
    left_patch = clean_bgr[y1:y2, x1 - w : x1][:, ::-1]  # horizontally mirrored left parchment
    right_patch = clean_bgr[y1:y2, x2 : x2 + w][:, ::-1]  # horizontally mirrored right parchment

    # Horizontal blend weight between left_patch and right_patch
    alpha_lr = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :, None]
    patch = (left_patch.astype(np.float32) * (1.0 - alpha_lr) + right_patch.astype(np.float32) * alpha_lr)

    # Feathered mask for seamless insertion into clean_bgr
    feather_x = np.ones(w, dtype=np.float32)
    edge = 45
    feather_x[:edge] = np.linspace(0.0, 1.0, edge)
    feather_x[-edge:] = np.linspace(1.0, 0.0, edge)
    feather_y = np.ones(y2 - y1, dtype=np.float32)
    feather_y[:edge] = np.linspace(0.0, 1.0, edge)
    feather_y[-20:] = np.linspace(1.0, 0.0, 20)
    mask_2d = (feather_y[:, None] * feather_x[None, :])[:, :, None]

    orig_center = clean_bgr[y1:y2, x1:x2].astype(np.float32)
    blended = orig_center * (1.0 - mask_2d) + patch * mask_2d
    clean_bgr[y1:y2, x1:x2] = np.clip(blended, 0, 255).astype(np.uint8)

    out_path = ASSETS_OUT_DIR / "bg-parchment.jpg"
    cv2.imwrite(str(out_path), clean_bgr, [cv2.IMWRITE_JPEG_QUALITY, 93])
    print("Fixed bg-parchment.jpg")


def fix_torn_paper():
    ref = cv2.imread(str(REF_LANDSCAPE))  # 571 x 1024
    # Top-right region containing the torn paper scrap
    crop = ref[0:155, 375:1024]  # 155 x 649
    h, w = crop.shape[:2]

    # Convert to LAB / Gray to separate bright paper from darker parchment background
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    # Paper is bright (> 130) or has blood splatters inside the paper polygon.
    # Let's threshold bright paper, close holes (to include the blood splatters and text inside!),
    # and keep the largest connected component touching the top edge.
    bright = (gray > 128).astype(np.uint8) * 255
    # Fill small holes and smooth edges
    kernel = np.ones((5, 5), np.uint8)
    closed = cv2.morphologyEx(bright, cv2.MORPH_CLOSE, kernel, iterations=3)

    # Floodfill from bottom-left corner (which is guaranteed background) to find outside background
    ff = closed.copy()
    mask_ff = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(ff, mask_ff, (0, h - 1), 128)
    # Everything not 128 is paper (opaque)!
    paper_mask = (ff != 128).astype(np.uint8) * 255

    # Keep only largest connected component
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(paper_mask)
    if num_labels > 1:
        largest = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
        paper_mask = (labels == largest).astype(np.uint8) * 255

    # Slight feather on alpha edge for smooth anti-aliasing
    alpha = cv2.GaussianBlur(paper_mask, (3, 3), 0.7)

    # Now cleanly inpaint out "РЕЙД" text (around x: 265..460, y: 6..72 in crop)
    text_mask = np.zeros((h, w), dtype=np.uint8)
    roi_gray = gray[6:72, 265:460]
    text_roi = ((roi_gray < 115) & (paper_mask[6:72, 265:460] > 128)).astype(np.uint8) * 255
    text_roi = cv2.dilate(text_roi, np.ones((5, 5), np.uint8), iterations=2)
    text_mask[6:72, 265:460] = text_roi

    clean_bgr = cv2.inpaint(crop, text_mask, 6, cv2.INPAINT_TELEA)
    rgba = np.dstack([cv2.cvtColor(clean_bgr, cv2.COLOR_BGR2RGB), alpha])
    Image.fromarray(rgba).save(ASSETS_OUT_DIR / "torn-paper.png")
    print("Fixed torn-paper.png")


if __name__ == "__main__":
    fix_parchment()
    fix_torn_paper()

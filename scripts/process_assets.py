import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = Path(__file__).resolve().parent
RAW_MANIFEST = SCRIPTS_DIR / "raw_bosses.json"

PUBLIC_DIR = ROOT / "public"
BOSSES_OUT_DIR = PUBLIC_DIR / "bosses"
ASSETS_OUT_DIR = PUBLIC_DIR / "assets"
DATA_OUT_DIR = PUBLIC_DIR / "data"

BOSSES_OUT_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_OUT_DIR.mkdir(parents=True, exist_ok=True)
DATA_OUT_DIR.mkdir(parents=True, exist_ok=True)

REF_LANDSCAPE = Path(
    r"C:\Users\wzw\.gemini\antigravity\brain\1477eb78-0e7d-41b8-ab5c-9ceedb46bdb7\.user_uploaded\media_1796585976536_552ee135.jpg"
)


def build_clean_parchment(bosses: list[dict]) -> None:
    out_path = ASSETS_OUT_DIR / "bg-parchment.jpg"
    if out_path.exists():
        print("bg-parchment.jpg already exists, skipping")
        return

    print("Computing median parchment background from 25 raw images...")
    stack = []
    for item in bosses[:25]:
        img = cv2.imread(item["raw_file"])
        if img is not None and img.shape[:2] == (730, 1460):
            stack.append(img)

    median_bgr = np.median(np.stack(stack, axis=0), axis=0).astype(np.uint8)

    # Inpaint out the PLAYFLOCK watermark in bottom-right corner (x: 1180..1460, y: 615..730)
    mask = np.zeros(median_bgr.shape[:2], dtype=np.uint8)
    roi = median_bgr[615:730, 1180:1460]
    gray_roi = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    # White/bright pixels of the logo
    logo_mask = (gray_roi > 135).astype(np.uint8) * 255
    logo_mask = cv2.dilate(logo_mask, np.ones((7, 7), np.uint8), iterations=2)
    mask[615:730, 1180:1460] = logo_mask

    clean_bgr = cv2.inpaint(median_bgr, mask, 7, cv2.INPAINT_TELEA)
    cv2.imwrite(str(out_path), clean_bgr, [cv2.IMWRITE_JPEG_QUALITY, 92])
    print("Saved bg-parchment.jpg")


def build_torn_paper(session) -> None:
    out_path = ASSETS_OUT_DIR / "torn-paper.png"
    if out_path.exists() or not REF_LANDSCAPE.exists():
        return

    print("Extracting torn paper scrap...")
    ref = cv2.imread(str(REF_LANDSCAPE))  # 571 x 1024
    # Top-right region containing the torn paper scrap
    crop = ref[0:155, 370:1024]
    crop_rgba = Image.fromarray(cv2.cvtColor(crop, cv2.COLOR_BGR2RGBA))
    cut = remove(crop_rgba, session=session)
    cut_np = np.array(cut)

    # Inpaint out the dark "РЕЙД" text on the paper (around x: 280..450, y: 10..70 in crop)
    bgr = cv2.cvtColor(cut_np[:, :, :3], cv2.COLOR_RGB2BGR)
    alpha = cut_np[:, :, 3]
    text_roi = bgr[8:72, 275:455]
    gray = cv2.cvtColor(text_roi, cv2.COLOR_BGR2GRAY)
    text_mask_roi = ((gray < 105) & (alpha[8:72, 275:455] > 128)).astype(np.uint8) * 255
    text_mask_roi = cv2.dilate(text_mask_roi, np.ones((5, 5), np.uint8), iterations=1)
    full_mask = np.zeros(bgr.shape[:2], dtype=np.uint8)
    full_mask[8:72, 275:455] = text_mask_roi
    inpainted_bgr = cv2.inpaint(bgr, full_mask, 5, cv2.INPAINT_TELEA)

    result_rgba = np.dstack([cv2.cvtColor(inpainted_bgr, cv2.COLOR_BGR2RGB), alpha])
    Image.fromarray(result_rgba).save(out_path)
    print("Saved torn-paper.png")


def process_bosses(bosses: list[dict], session) -> None:
    manifest = []
    total = len(bosses)
    for idx, item in enumerate(bosses, 1):
        pid = item["id"]
        out_file = BOSSES_OUT_DIR / f"{pid}.png"

        if not out_file.exists():
            with Image.open(item["raw_file"]).convert("RGBA") as im:
                cut = remove(im, session=session)

            # Clear any stray alpha in top-left (БЕЗУМИЕ) and bottom-right (PLAYFLOCK)
            arr = np.array(cut)
            arr[0:115, 0:290, 3] = 0
            arr[620:730, 1185:1460, 3] = 0

            # Trim very faint noise (< 10 alpha) before bbox
            arr[arr[:, :, 3] < 10, 3] = 0
            cleaned = Image.fromarray(arr)
            bbox = cleaned.getbbox()
            if bbox:
                pad = 8
                left = max(0, bbox[0] - pad)
                top = max(0, bbox[1] - pad)
                right = min(cleaned.width, bbox[2] + pad)
                bottom = min(cleaned.height, bbox[3] + pad)
                cleaned = cleaned.crop((left, top, right, bottom))

            cleaned.save(out_file, optimize=True)
            if idx % 10 == 0 or idx == total:
                print(f"[{idx}/{total}] Processed {item['name']}")

        with Image.open(out_file) as final_im:
            w, h = final_im.size

        manifest.append(
            {
                "id": pid,
                "name": item["name"],
                "image": f"/bosses/{pid}.png",
                "width": w,
                "height": h,
                "vkUrl": item["vk_url"],
            }
        )

    out_json = DATA_OUT_DIR / "bosses.json"
    out_json.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {out_json} with {len(manifest)} bosses")


def main():
    bosses = json.loads(RAW_MANIFEST.read_text(encoding="utf-8"))
    build_clean_parchment(bosses)
    session = new_session("u2net")
    build_torn_paper(session)
    process_bosses(bosses, session)


if __name__ == "__main__":
    main()

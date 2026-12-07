import json
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "public" / "assets"
BG_DIR = ROOT / "public" / "backgrounds"
DATA_JSON = ROOT / "public" / "data" / "backgrounds.json"

W, H = 1460, 730


def fbm_noise(h: int, w: int, seed: int, octaves: int = 5) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 1.0
    total_amp = 0.0
    for i in range(octaves):
        scale = 2 ** (i + 2)
        gh = max(4, h // scale)
        gw = max(4, w // scale)
        grid = rng.random((gh, gw), dtype=np.float32)
        up = cv2.resize(grid, (w, h), interpolation=cv2.INTER_CUBIC)
        acc += up * amp
        total_amp += amp
        amp *= 0.52
    acc /= total_amp
    return np.clip(acc, 0.0, 1.0)


def make_grunge_bg(
    base_rgb: tuple[int, int, int],
    dark_rgb: tuple[int, int, int],
    splatter_rgb: tuple[int, int, int],
    seed: int,
    parchment_ref: np.ndarray,
) -> np.ndarray:
    n1 = fbm_noise(H, W, seed, octaves=5)
    n2 = fbm_noise(H, W, seed + 77, octaves=6)
    fine = np.random.default_rng(seed + 19).normal(0.0, 0.035, (H, W)).astype(np.float32)

    t = np.clip(n1 * 0.65 + n2 * 0.35 + fine, 0.0, 1.0)[:, :, None]
    c_light = np.array(base_rgb[::-1], dtype=np.float32)[None, None, :]  # BGR
    c_dark = np.array(dark_rgb[::-1], dtype=np.float32)[None, None, :]
    img = c_dark * (1.0 - t) + c_light * t

    # Add subtle scratches/brush lines from parchment texture high-pass
    ref_gray = cv2.cvtColor(parchment_ref, cv2.COLOR_BGR2GRAY).astype(np.float32)
    ref_blur = cv2.GaussianBlur(ref_gray, (51, 51), 0)
    detail = (ref_gray - ref_blur)[:, :, None] * 0.65
    img = np.clip(img + detail, 0, 255)

    # Radial vignette
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dist = np.sqrt(((xx - W * 0.5) / (W * 0.58)) ** 2 + ((yy - H * 0.48) / (H * 0.62)) ** 2)
    vig = np.clip(1.0 - (dist ** 1.7) * 0.58, 0.28, 1.0)[:, :, None]
    img = img * vig

    # Add subtle organic grunge/splatter blotches near corners
    rng = np.random.default_rng(seed + 303)
    overlay = img.copy()
    splat_bgr = tuple(int(c) for c in splatter_rgb[::-1])
    for _ in range(45):
        cx = int(rng.choice([rng.integers(0, 340), rng.integers(W - 360, W)]))
        cy = int(rng.integers(0, H))
        rx = int(rng.integers(4, 24))
        ry = int(rng.integers(4, 20))
        cv2.ellipse(overlay, (cx, cy), (rx, ry), float(rng.integers(0, 180)), 0, 360, splat_bgr, -1)
    img = cv2.addWeighted(overlay, 0.22, img, 0.78, 0)

    # Composite the blood-red "БЕЗУМИЕ" logo from top-left of parchment_ref
    logo_roi = parchment_ref[0:105, 0:275].astype(np.float32)
    # Red channel dominance extracts the blood-red lettering cleanly
    b, g, r = cv2.split(logo_roi)
    red_score = np.clip((r - g * 0.65 - b * 0.65) / 55.0, 0.0, 1.0)
    red_score = cv2.GaussianBlur(red_score, (3, 3), 0)[:, :, None]
    img[0:105, 0:275] = img[0:105, 0:275] * (1.0 - red_score * 0.92) + logo_roi * (red_score * 0.92)

    return np.clip(img, 0, 255).astype(np.uint8)


NEUTRALS = [
    {
        "id": "neutral-ash-concrete",
        "name": "Пепельный бетон",
        "base": (132, 128, 122),
        "dark": (48, 46, 44),
        "splat": (30, 25, 22),
        "seed": 101,
    },
    {
        "id": "neutral-dark-slate",
        "name": "Тёмный сланец",
        "base": (98, 110, 118),
        "dark": (30, 36, 42),
        "splat": (20, 24, 28),
        "seed": 202,
    },
    {
        "id": "neutral-blood-parchment",
        "name": "Кровавый пергамент",
        "base": (148, 118, 92),
        "dark": (62, 32, 26),
        "splat": (95, 18, 16),
        "seed": 303,
    },
    {
        "id": "neutral-moss-crypt",
        "name": "Сырой склеп",
        "base": (112, 118, 92),
        "dark": (36, 42, 30),
        "splat": (24, 30, 20),
        "seed": 404,
    },
    {
        "id": "neutral-charred-stone",
        "name": "Обгорелый камень",
        "base": (88, 78, 72),
        "dark": (24, 20, 18),
        "splat": (16, 12, 10),
        "seed": 505,
    },
    {
        "id": "neutral-rusted-iron",
        "name": "Ржавый металл",
        "base": (128, 92, 70),
        "dark": (44, 28, 20),
        "splat": (72, 26, 16),
        "seed": 606,
    },
]


def main():
    parchment_ref = cv2.imread(str(ASSETS_DIR / "bg-parchment.jpg"))
    neutral_entries = []

    for item in NEUTRALS:
        out_file = BG_DIR / f"{item['id']}.jpg"
        img = make_grunge_bg(item["base"], item["dark"], item["splat"], item["seed"], parchment_ref)
        cv2.imwrite(str(out_file), img, [cv2.IMWRITE_JPEG_QUALITY, 92])
        neutral_entries.append(
            {
                "id": item["id"],
                "name": item["name"],
                "image": f"/backgrounds/{item['id']}.jpg",
                "isClassic": True,
            }
        )
        print("Generated", item["name"])

    existing = json.loads(DATA_JSON.read_text(encoding="utf-8"))
    # Keep classic-parchment first, then new neutrals, then rooms (excluding any old neutral ids)
    neutral_ids = {n["id"] for n in neutral_entries}
    classic = [b for b in existing if b["id"] == "classic-parchment"]
    rooms = [b for b in existing if b["id"] != "classic-parchment" and b["id"] not in neutral_ids]

    merged = classic + neutral_entries + rooms
    DATA_JSON.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Updated backgrounds.json: {len(merged)} total ({1 + len(neutral_entries)} neutral + {len(rooms)} rooms)")


if __name__ == "__main__":
    main()

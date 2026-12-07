import html as html_mod
import json
import re
import time
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BG_DIR = ROOT / "public" / "backgrounds"
DATA_DIR = ROOT / "public" / "data"
BG_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)

ALBUM_URL = "https://vk.ru/album-30243679_169756994"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
}
PATTERN = re.compile(
    r'data-id="(-30243679_\d+)"[^>]*style="background-image:\s*url\(([^)]+)\);[^"]*"\s*aria-label="([^"]*)"'
)


def get_high_res_url(thumb_url: str) -> str:
    url = html_mod.unescape(thumb_url)
    as_match = re.search(r"as=([^&]+)", url)
    max_w = 1460
    if as_match:
        widths = []
        for s in as_match.group(1).split(","):
            if "x" in s:
                try:
                    widths.append(int(s.split("x")[0]))
                except ValueError:
                    pass
        if widths:
            max_w = max(widths)
    return re.sub(r"cs=\d+x\d+", f"cs={max_w}x0", url)


def clean_label(raw_label: str, idx: int) -> str:
    text = html_mod.unescape(html_mod.unescape(raw_label)).strip()
    for prefix in ("vk.com/horrorg - ", "vk.com/horrorg ", "vk.com/horrorg-"):
        if text.lower().startswith(prefix.lower()):
            text = text[len(prefix) :].strip()
    if not text or text == "Фотография":
        return f"Комната #{idx}"
    return text


def main():
    backgrounds = [
        {
            "id": "classic-parchment",
            "name": "Пергамент (классика)",
            "image": "/assets/bg-parchment.jpg",
            "isClassic": True,
        }
    ]
    seen = set()
    idx = 0

    for offset in (0, 40):
        url = f"{ALBUM_URL}?offset={offset}"
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=20) as resp:
            page = resp.read().decode("cp1251", "ignore")

        matches = PATTERN.findall(page)
        print(f"offset={offset}: {len(matches)} matches")

        for pid, thumb_url, raw_label in matches:
            if pid in seen:
                continue
            seen.add(pid)
            idx += 1
            dest = BG_DIR / f"{pid}.jpg"

            if not dest.exists() or dest.stat().st_size == 0:
                hi_url = get_high_res_url(thumb_url)
                candidates = [
                    hi_url,
                    re.sub(r"cs=\d+x\d+", "cs=1280x0", html_mod.unescape(thumb_url)),
                    html_mod.unescape(thumb_url),
                ]
                downloaded = False
                for _ in range(3):
                    for cand in candidates:
                        try:
                            req_img = urllib.request.Request(cand, headers=HEADERS)
                            with urllib.request.urlopen(req_img, timeout=20) as img_resp:
                                dest.write_bytes(img_resp.read())
                            downloaded = True
                            break
                        except Exception:
                            continue
                    if downloaded:
                        break
                    time.sleep(0.5)
                if not downloaded:
                    raise RuntimeError(f"Failed to download {pid}")

            backgrounds.append(
                {
                    "id": pid,
                    "name": clean_label(raw_label, idx),
                    "image": f"/backgrounds/{pid}.jpg",
                    "isClassic": False,
                }
            )

    out_json = DATA_DIR / "backgrounds.json"
    out_json.write_text(json.dumps(backgrounds, ensure_ascii=False, indent=2), encoding="utf-8")
    with Image.open(BG_DIR / f"{backgrounds[1]['id']}.jpg") as im:
        print(f"Done! Total backgrounds: {len(backgrounds)}, sample room size: {im.size}")


if __name__ == "__main__":
    main()

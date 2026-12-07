import html as html_mod
import json
import os
import re
import time
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = Path(__file__).resolve().parent / "raw_bosses"
RAW_DIR.mkdir(parents=True, exist_ok=True)

ALBUM_URL = "https://vk.ru/album-30243679_170089041"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
}

PATTERN = re.compile(
    r'data-id="(-30243679_\d+)"[^>]*style="background-image:\s*url\(([^)]+)\);[^"]*"\s*aria-label="([^"]*)"'
)


def clean_name(raw_label: str) -> str:
    text = html_mod.unescape(raw_label).strip()
    for prefix in ("vk.com/horrorg - ", "vk.com/horrorg ", "vk.com/horrorg-"):
        if text.lower().startswith(prefix.lower()):
            text = text[len(prefix) :].strip()
    return text or "Без названия"


def get_high_res_url(thumb_url: str) -> str:
    url = html_mod.unescape(thumb_url)
    # Find largest width in `as=...` if present
    as_match = re.search(r"as=([^&]+)", url)
    max_w = 1460
    if as_match:
        sizes = as_match.group(1).split(",")
        widths = []
        for s in sizes:
            if "x" in s:
                try:
                    widths.append(int(s.split("x")[0]))
                except ValueError:
                    pass
        if widths:
            max_w = max(widths)
    return re.sub(r"cs=\d+x\d+", f"cs={max_w}x0", url)


def main():
    bosses = []
    seen_ids = set()

    for offset in (0, 40, 80):
        url = f"{ALBUM_URL}?offset={offset}"
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=20) as resp:
            page = resp.read().decode("cp1251", "ignore")

        matches = PATTERN.findall(page)
        print(f"offset={offset}: {len(matches)} matches")

        for pid, thumb_url, raw_label in matches:
            if pid in seen_ids:
                continue
            seen_ids.add(pid)
            name = clean_name(raw_label)
            hi_url = get_high_res_url(thumb_url)
            filename = f"{pid}.jpg"
            dest = RAW_DIR / filename

            if not dest.exists() or dest.stat().st_size == 0:
                candidates = [
                    hi_url,
                    re.sub(r"cs=\d+x\d+", "cs=1280x0", html_mod.unescape(thumb_url)),
                    re.sub(r"cs=\d+x\d+", "cs=1080x0", html_mod.unescape(thumb_url)),
                    html_mod.unescape(thumb_url),
                ]
                downloaded = False
                for attempt in range(3):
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
                    raise RuntimeError(f"Failed to download {pid} ({name})")

            bosses.append(
                {
                    "id": pid,
                    "name": name,
                    "raw_label": html_mod.unescape(raw_label).strip(),
                    "raw_file": str(dest),
                    "vk_url": f"https://vk.com/photo{pid}",
                }
            )

    manifest_path = Path(__file__).resolve().parent / "raw_bosses.json"
    manifest_path.write_text(json.dumps(bosses, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Done! Total bosses downloaded: {len(bosses)}")


if __name__ == "__main__":
    main()

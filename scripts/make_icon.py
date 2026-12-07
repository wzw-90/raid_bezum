from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PARCHMENT = ROOT / "public" / "assets" / "bg-parchment.jpg"


def create_icon():
    size = 512
    # Start from dark grunge parchment crop if available, else solid dark brown
    if PARCHMENT.exists():
        bg = Image.open(PARCHMENT).convert("RGBA")
        # Crop a moody dark-parchment square
        bg = bg.crop((180, 120, 180 + 512, 120 + 512)).resize((size, size), Image.Resampling.LANCZOS)
        # Darken slightly for high contrast
        overlay = Image.new("RGBA", (size, size), (18, 12, 8, 115))
        bg = Image.alpha_composite(bg, overlay)
    else:
        bg = Image.new("RGBA", (size, size), (28, 21, 16, 255))

    # Rounded square mask
    mask = Image.new("L", (size, size), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.rounded_rectangle((16, 16, size - 16, size - 16), radius=96, fill=255)

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(bg, (0, 0), mask)

    draw = ImageDraw.Draw(canvas)

    # Outer dark-gold & blood-red double border
    draw.rounded_rectangle((18, 18, size - 18, size - 18), radius=94, outline=(185, 28, 28, 230), width=14)
    draw.rounded_rectangle((34, 34, size - 34, size - 34), radius=80, outline=(240, 201, 92, 170), width=4)

    # Torn paper diagonal banner across upper-right / center
    paper_poly = [(65, 118), (448, 74), (432, 194), (52, 224)]
    draw.polygon(paper_poly, fill=(224, 202, 166, 245))
    # Subtle blood splatters on the paper
    splatters = [(380, 125, 10), (402, 148, 6), (362, 154, 5), (96, 198, 7)]
    for sx, sy, sr in splatters:
        draw.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=(125, 22, 18, 210))

    # Load a bold serif/sans font from Windows fonts
    font_candidates = [
        r"C:\Windows\Fonts\georgia.ttf",
        r"C:\Windows\Fonts\georgiab.ttf",
        r"C:\Windows\Fonts\timesbd.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]
    font_path = next((p for p in font_candidates if Path(p).exists()), None)
    font_top = ImageFont.truetype(font_path, 76) if font_path else ImageFont.load_default()
    font_big = ImageFont.truetype(font_path, 195) if font_path else ImageFont.load_default()

    # Draw "РЕЙД" on the paper banner
    draw.text((250, 145), "РЕЙД", font=font_top, fill=(32, 22, 16, 240), anchor="mm")

    # Draw bold blood-red + gold-outlined "Б" (Безумие) below
    shadow_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow_layer)
    sdraw.text((256, 348), "Б", font=font_big, fill=(0, 0, 0, 220), anchor="mm")
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(12))
    canvas = Image.alpha_composite(canvas, shadow_layer)

    draw = ImageDraw.Draw(canvas)
    draw.text(
        (256, 340),
        "Б",
        font=font_big,
        fill=(245, 214, 92, 255),
        stroke_width=10,
        stroke_fill=(138, 18, 18, 255),
        anchor="mm",
    )

    # Save outputs
    desktop_dir = ROOT / "src-desktop"
    desktop_dir.mkdir(parents=True, exist_ok=True)
    canvas.resize((256, 256), Image.Resampling.LANCZOS).save(desktop_dir / "icon.png")
    canvas.save(
        desktop_dir / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    canvas.resize((64, 64), Image.Resampling.LANCZOS).save(ROOT / "public" / "favicon.png")
    print("Generated icon.ico, icon.png, and public/favicon.png")


if __name__ == "__main__":
    create_icon()

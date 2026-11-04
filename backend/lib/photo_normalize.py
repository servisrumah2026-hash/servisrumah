"""Make every uploaded photo displayable in any browser and reasonably small.

iPhone/Mac photos are often HEIC, which Chrome/Android (and many Safari versions in <img>) cannot show,
so they appeared as a broken image. Here HEIC/HEIF is converted to JPEG, EXIF rotation is applied,
and large photos are downscaled (longest side ≤ 2560 px) — a 15 MB phone photo becomes ~1 MB.
"""
import io

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener

register_heif_opener()

MAX_SIDE = 2560
KEEP_UNDER_BYTES = 1_500_000  # small, browser-friendly files are stored as-is
BROWSER_SAFE = {"image/jpeg", "image/png", "image/webp", "image/gif"}


def normalize_photo(data: bytes, content_type: str) -> tuple[bytes, str]:
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="Foto tidak bisa dibaca. Gunakan JPG, PNG, WEBP, atau HEIC")
    if content_type == "image/gif":
        return data, content_type  # keep animation
    too_big = max(image.size) > MAX_SIDE or len(data) > KEEP_UNDER_BYTES
    if content_type in BROWSER_SAFE and not too_big and image.format in {"JPEG", "PNG", "WEBP"}:
        return data, content_type
    image = ImageOps.exif_transpose(image)
    image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    has_alpha = image.mode in {"RGBA", "LA"} or (image.mode == "P" and "transparency" in image.info)
    out = io.BytesIO()
    if has_alpha and content_type == "image/png":
        image.save(out, "PNG", optimize=True)
        return out.getvalue(), "image/png"
    image.convert("RGB").save(out, "JPEG", quality=85, optimize=True, progressive=True)
    return out.getvalue(), "image/jpeg"

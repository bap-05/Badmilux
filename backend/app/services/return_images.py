"""Re-encode private evidence without EXIF, original file names or public URLs."""
import base64
from io import BytesIO

from fastapi import HTTPException
from PIL import Image, ImageOps

LIMIT = 5 * 1024 * 1024


def sanitize(encoded: str) -> bytes:
    try:
        if len(encoded) > ((LIMIT + 2) // 3) * 4:
            raise HTTPException(413, "Mỗi ảnh tối đa 5 MB.")
        data = base64.b64decode(encoded, validate=True)
        if len(data) > LIMIT:
            raise HTTPException(413, "Mỗi ảnh tối đa 5 MB.")
        with Image.open(BytesIO(data), formats=["PNG", "JPEG", "WEBP"]) as image:
            if image.width * image.height > 24_000_000 or getattr(image, "is_animated", False):
                raise HTTPException(422, "Vui lòng chọn ảnh tĩnh tối đa 24 megapixel.")
            image.thumbnail((2048, 2048))
            clean = ImageOps.exif_transpose(image).convert("RGB")
            clean.info.clear()
            result = BytesIO()
            clean.save(result, format="WEBP", quality=88)
            return result.getvalue()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError, EOFError):
        raise HTTPException(422, "Ảnh minh chứng phải là JPG, PNG hoặc WebP hợp lệ.") from None

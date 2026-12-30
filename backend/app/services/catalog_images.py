import base64
import hashlib
import time
from typing import Literal

import httpx
from fastapi import HTTPException

from app.core.config import settings as cfg


def upload_webp(value: str, folder: Literal["badmilux/avatars", "badmilux/brands"]) -> str:
    if not value.startswith("data:image/webp;base64,"):
        raise HTTPException(400, "Ảnh không hợp lệ.")
    try:
        raw = base64.b64decode(value.split(",", 1)[1], validate=True)
    except ValueError:
        raise HTTPException(400, "Ảnh không hợp lệ.")
    if not raw.startswith(b"RIFF") or raw[8:12] != b"WEBP":
        raise HTTPException(400, "Ảnh không hợp lệ.")
    return upload_image(raw, folder, "webp")


def upload_image(raw: bytes, folder: str, image_format: str) -> str:
    if not (cfg.cloudinary_cloud_name and cfg.cloudinary_api_key and cfg.cloudinary_api_secret):
        raise HTTPException(503, "Chưa cấu hình Cloudinary.")
    ts = str(int(time.time()))
    sig = hashlib.sha256(
        (f"folder={folder}&timestamp={ts}" + cfg.cloudinary_api_secret).encode()
    ).hexdigest()
    try:
        res = httpx.post(
            f"https://api.cloudinary.com/v1_1/{cfg.cloudinary_cloud_name}/image/upload",
            files={"file": (f"image.{image_format}", raw, f"image/{image_format}")},
            data=dict(folder=folder, timestamp=ts, signature=sig, api_key=cfg.cloudinary_api_key),
            timeout=10,
        )
        result = res.raise_for_status().json()
        if image_format == "png" and result.get("format") != "png":
            raise HTTPException(422, "Ảnh người mẫu phải là PNG.")
        url = result["secure_url"]
        if not isinstance(url, str) or not url.startswith("https://") or len(url) > 500:
            raise ValueError()
        return url
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        raise HTTPException(502, "Không thể tải ảnh lên Cloudinary.")

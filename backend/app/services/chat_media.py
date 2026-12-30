import base64
from hashlib import sha256
from time import time
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException

from app.core.config import settings
from app.services.racket_advice import image_part


def signed(parameters):
    values = "&".join(f"{key}={value}" for key, value in sorted(parameters.items()))
    signature = sha256((values + settings.cloudinary_api_secret).encode()).hexdigest()
    return {**parameters, "api_key": settings.cloudinary_api_key, "signature": signature}


def upload(data_url, user_id, client_id):
    part = image_part(data_url)
    if not part:
        raise HTTPException(422, "Ảnh chat cần là PNG, JPG hoặc WebP hợp lệ.")
    if not all((settings.cloudinary_cloud_name, settings.cloudinary_api_key, settings.cloudinary_api_secret)):
        raise HTTPException(503, "Shop chưa bật lưu ảnh chat. Bạn vẫn có thể gửi tin nhắn chữ.")
    public_id = f"badmilux/chat/{user_id}/{client_id}"
    params = signed({"public_id": public_id, "type": "authenticated", "overwrite": "false", "timestamp": int(time())})
    inline = part["inlineData"]
    mime = inline["mimeType"]
    try:
        response = httpx.post(
            f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/upload",
            data=params, files={"file": ("chat." + mime.split("/")[1], base64.b64decode(inline["data"]), mime)}, timeout=10,
        ).raise_for_status().json()
        if response["public_id"] != public_id or response["type"] != "authenticated":
            raise ValueError("Unexpected asset")
        return {"public_id": public_id, "format": response["format"]}
    except (httpx.HTTPError, KeyError, ValueError):
        raise HTTPException(502, "Chưa tải được ảnh chat. Bạn thử gửi lại nhé.") from None


def download_url(asset):
    issued = int(time())
    params = signed({"public_id": asset["public_id"], "format": asset["format"],
                     "type": "authenticated", "timestamp": issued, "expires_at": issued + 120})
    return f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/download?{urlencode(params)}"

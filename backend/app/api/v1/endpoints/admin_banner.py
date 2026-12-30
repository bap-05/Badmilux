from io import BytesIO
import re
from typing import Annotated, Literal
from urllib.parse import urlsplit

from PIL import Image
from starlette.concurrency import run_in_threadpool
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import delete, insert, select, update
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require, staff
from app.core.config import settings
from app.dependencies.database import get_db
from app.models.catalog import Product
from app.models.home import banner_slides, banners, slide_products
from app.repositories.catalog import public_products
from app.schemas.home import BannerSeed, PublishedBanner
from app.services.catalog_images import upload_image
from app.services.home import get_published_banner

router = APIRouter(dependencies=[Depends(require(*staff))])
Database = Annotated[Session, Depends(get_db)]
DEFAULT_IMAGES = {
    "https://res.cloudinary.com/ir29waa7/image/upload/" + name + ".png" for name in
    ("look-01-loi-choi-manh-me", "look-02-loi-choi-linh-hoat", "look-03-loi-choi-toan-dien",
     "look-04-loi-choi-toc-do", "look-05-khoi-dau-tu-tin")
}


@router.get("", response_model=PublishedBanner | None)
def editor(db: Database):
    products = dict(db.execute(select(Product.id, Product.slug)).all())
    return get_published_banner(db, products, "trang-chu-nhap") or get_published_banner(db, products)


def store_png(raw: bytes):
    try:
        with Image.open(BytesIO(raw), formats=["PNG"]) as image:
            if image.width * image.height > 24000000:
                raise HTTPException(422, "Ảnh vượt quá 24 triệu điểm ảnh.")
            image.verify()
        with Image.open(BytesIO(raw), formats=["PNG"]) as image:
            image.load()
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "Ảnh PNG bị hỏng hoặc sai định dạng.") from exc
    return upload_image(raw, "badmilux/banner", "png")


@router.post("/image")
async def upload(request: Request):
    if request.headers.get("content-type") != "image/png":
        raise HTTPException(415, "Chỉ chấp nhận ảnh PNG.")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 5 * 1024 * 1024:
            raise HTTPException(413, "Ảnh vượt quá 5 MB.")
        raw.extend(chunk)
    if not raw.startswith(b"\x89PNG\r\n\x1a\n") or raw[12:16] != b"IHDR" or raw[-8:] != b"IEND\xaeB`\x82":
        raise HTTPException(422, "Tệp không phải ảnh PNG hợp lệ.")
    url = await run_in_threadpool(store_png, bytes(raw))
    return {"url": url}


@router.put("/{mode}", status_code=204)
def save(mode: Literal["draft", "publish"], body: BannerSeed, db: Database):
    if not body.title.strip() or len(body.title) > 150 or len(body.eyebrow) > 100 or len(body.description) > 255:
        raise HTTPException(422, "Kiểm tra nội dung banner.")
    if len(body.buttons) != 2 or len(body.slides) > 5 or len({s.name for s in body.slides}) != len(body.slides):
        raise HTTPException(422, "Banner cần hai nút và từ một đến năm mẫu riêng biệt.")
    for button in body.buttons:
        url = button.url
        if (not button.label.strip() or len(button.label) > 24 or len(url) > 500 or
            any(c.isspace() or ord(c) < 32 for c in url) or "\\" in url or
            not ((url.startswith("/") and not url.startswith("//")) or
                 (url.startswith("https://") and urlsplit(url).netloc))):
            raise HTTPException(422, "Liên kết hoặc nhãn nút không hợp lệ.")
    prefix = re.escape(f"https://res.cloudinary.com/{settings.cloudinary_cloud_name}/image/upload/")
    for slide in body.slides:
        if slide.image_url not in DEFAULT_IMAGES and not re.fullmatch(
                prefix + r"(?:v\d+/)?badmilux/banner/[\w-]+\.png", slide.image_url):
            raise HTTPException(422, "Vui lòng tải ảnh PNG qua trình chọn ảnh.")
        if not slide.name.strip() or max(len(slide.name), len(slide.subtitle)) > 150 or len(slide.product_slugs) != len(set(slide.product_slugs)):
            raise HTTPException(422, "Kiểm tra thông tin mẫu và sản phẩm gắn kèm.")
    live = mode == "publish"
    with db.begin():
        slugs = {slug for slide in body.slides for slug in slide.product_slugs}
        products = {p.slug: p.id for p in db.scalars(public_products().where(Product.slug.in_(slugs)))}
        if set(products) != slugs:
            raise HTTPException(422, "Có sản phẩm không còn được bán.")
        key = "trang-chu" if live else "trang-chu-nhap"
        values = dict(tieu_de=body.title, nhan=body.eyebrow, mo_ta=body.description,
                      so_giay=body.seconds, nut_dieu_huong=[b.model_dump() for b in body.buttons], da_xuat_ban=live)
        db.execute(mysql_insert(banners).values(ma_banner=key, **values).on_duplicate_key_update(**values))
        bid = db.scalar(select(banners.c.id).where(banners.c.ma_banner == key))
        db.execute(delete(banner_slides).where(banner_slides.c.banner_id == bid))
        for position, slide in enumerate(body.slides):
            sid = db.execute(insert(banner_slides).values(banner_id=bid, ten_look=slide.name,
                mo_ta_phu=slide.subtitle, duong_dan_anh=slide.image_url, thu_tu=position)).inserted_primary_key[0]
            if slide.product_slugs:
                db.execute(insert(slide_products), [dict(banner_slide_id=sid, san_pham_id=products[slug],
                    thu_tu=i) for i, slug in enumerate(slide.product_slugs)])
        if live:
            db.execute(delete(banners).where(banners.c.ma_banner == "trang-chu-nhap"))

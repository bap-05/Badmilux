import argparse
import json
from pathlib import Path

from sqlalchemy import insert, select

from app.db.session import SessionLocal
from app.models.catalog import Product
from app.models.home import banner_slides, banners, slide_products
from app.schemas.home import BannerSeed


def seed_home(path: Path) -> bool:
    data = BannerSeed.model_validate(json.loads(path.read_text(encoding="utf-8")))
    with SessionLocal.begin() as session:
        if session.scalar(select(banners.c.id).where(banners.c.ma_banner == "trang-chu")) is not None:
            return False

        slugs = {slug for slide in data.slides for slug in slide.product_slugs}
        product_ids = dict(session.execute(select(Product.slug, Product.id).where(Product.slug.in_(slugs))).all())
        if missing := slugs - product_ids.keys():
            raise ValueError(f"Chay seed catalog truoc, dang thieu san pham: {', '.join(sorted(missing))}")

        banner_id = session.execute(insert(banners).values(
            ma_banner="trang-chu", tieu_de=data.title, mo_ta=data.description, nhan=data.eyebrow,
            nut_dieu_huong=[button.model_dump() for button in data.buttons], so_giay=data.seconds,
            da_xuat_ban=True,
        )).inserted_primary_key[0]

        for position, slide in enumerate(data.slides):
            slide_id = session.execute(insert(banner_slides).values(
                banner_id=banner_id, ten_look=slide.name, mo_ta_phu=slide.subtitle,
                duong_dan_anh=slide.image_url, thu_tu=position,
            )).inserted_primary_key[0]
            if slide.product_slugs:
                session.execute(insert(slide_products), [
                    {"banner_slide_id": slide_id, "san_pham_id": product_ids[slug], "thu_tu": index}
                    for index, slug in enumerate(slide.product_slugs)
                ])
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed the homepage campaign after seeding the catalog.")
    parser.add_argument("seed_file", type=Path)
    args = parser.parse_args()
    print("Homepage banner created." if seed_home(args.seed_file) else "Homepage banner already present.")

from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.catalog import Brand, Category
from app.models.home import banner_slides, banners, slide_products
from app.repositories.catalog import visible_category_ids
from app.schemas.catalog import BrandResponse
from app.schemas.home import HomeResponse, PublishedBanner, PublishedSlide
from app.services import catalog


def get_published_banner(session: Session, product_slugs: dict[int, str], key: str = "trang-chu") -> PublishedBanner | None:
    banner = session.execute(select(banners).where(
        banners.c.ma_banner == key, banners.c.da_xuat_ban.is_(key == "trang-chu"),
    )).mappings().one_or_none()
    if banner is None:
        return None

    slides = session.execute(select(banner_slides).where(
        banner_slides.c.banner_id == banner["id"],
    ).order_by(banner_slides.c.thu_tu)).mappings().all()
    attached = defaultdict(list)
    links = select(slide_products.c.banner_slide_id, slide_products.c.san_pham_id).where(
        slide_products.c.banner_slide_id.in_([slide["id"] for slide in slides]),
    ).order_by(slide_products.c.thu_tu)
    for slide_id, product_id in session.execute(links):
        if product_id in product_slugs:
            attached[slide_id].append(product_slugs[product_id])

    return PublishedBanner(
        title=banner["tieu_de"], description=banner["mo_ta"], eyebrow=banner["nhan"],
        buttons=banner["nut_dieu_huong"], seconds=banner["so_giay"],
        slides=[PublishedSlide(
            id=slide["id"], name=slide["ten_look"], subtitle=slide["mo_ta_phu"],
            image_url=slide["duong_dan_anh"], product_slugs=attached[slide["id"]],
        ) for slide in slides],
    )


def get_home(session: Session) -> HomeResponse:
    products = catalog.list_products(session)
    return HomeResponse(
        banner=get_published_banner(session, {product.product_id: product.id for product in products}),
        products=products,
        categories=list(session.scalars(
            select(Category.name).where(Category.id.in_(visible_category_ids())).order_by(Category.id)
        )),
        brands=[BrandResponse.model_validate(brand) for brand in session.scalars(
            select(Brand).where(Brand.active.is_(True)).order_by(Brand.name)
        )],
    )

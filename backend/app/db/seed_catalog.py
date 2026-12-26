import argparse
import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db.session import SessionLocal
from app.models.catalog import Brand, Category, Product, ProductImage, ProductVariant


def seed_catalog(path: Path) -> int:
    data = json.loads(path.read_text(encoding="utf-8"))
    created = 0
    with SessionLocal.begin() as session:
        categories = {category.slug: category for category in session.scalars(select(Category))}
        brands = {brand.name: brand for brand in session.scalars(select(Brand))}
        existing = {product.slug: product for product in session.scalars(
            select(Product).options(selectinload(Product.images), selectinload(Product.variants))
        )}

        for item in data.get("brands", []):
            brand = brands.get(item["name"])
            if brand is None:
                brand = Brand(**item)
                brands[brand.name] = brand
                session.add(brand)
            elif brand.logo_url is None:
                brand.logo_url = item.get("logo_url")

        for item in data["categories"]:
            if item["slug"] not in categories:
                category = Category(**item)
                categories[category.slug] = category
                session.add(category)

        for item in data["products"]:
            images = [ProductImage(url=url, position=position)
                      for position, url in enumerate(item.get("images", []))]
            if item["slug"] in existing:
                product = existing[item["slug"]]
                if not product.images:
                    product.images = images
                sample_variants = {variant["sku"]: variant for variant in item["variants"]}
                for variant in product.variants:
                    sample = sample_variants.get(variant.sku, {})
                    for field in ("weight", "size", "color", "specifications"):
                        if getattr(variant, field) is None and field in sample:
                            setattr(variant, field, sample[field])
                continue
            brand_name = item["brand"]
            if brand_name not in brands:
                brands[brand_name] = Brand(name=brand_name)

            attributes = {
                key: value for key, value in item.items() if key not in {"brand", "category", "variants", "images"}
            }
            product = Product(
                **attributes,
                category=categories[item["category"]],
                brand=brands[brand_name],
                featured=bool(item.get("tag")),
                variants=[ProductVariant(**variant) for variant in item["variants"]],
                images=images,
            )
            session.add(product)
            created += 1
    return created


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Add sample catalog products by slug.")
    parser.add_argument("seed_file", type=Path)
    args = parser.parse_args()
    print(f"Created {seed_catalog(args.seed_file)} sample products.")

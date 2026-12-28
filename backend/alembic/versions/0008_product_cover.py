"""One product cover selected from SKU galleries."""
from alembic import op
import sqlalchemy as sa

revision = "0008_product_cover"
down_revision = "0007_danh_sach_yeu_thich"
branch_labels = None
depends_on = None


def upgrade():
    db = op.get_bind()
    # MySQL commits DDL independently. Allow retry after an interrupted upgrade.
    if not any(c["name"] == "anh_dai_dien" for c in sa.inspect(db).get_columns("hinh_anh_san_pham")):
        op.execute("""
            ALTER TABLE hinh_anh_san_pham
            ADD COLUMN anh_dai_dien BOOLEAN NOT NULL DEFAULT FALSE,
            ADD UNIQUE INDEX uq_anh_thu_tu_theo_bien_the
                (san_pham_id, (COALESCE(bien_the_id, -1)), thu_tu),
            ADD UNIQUE INDEX uq_anh_dai_dien_san_pham
                (san_pham_id, (CASE WHEN anh_dai_dien = 1 THEN 1 ELSE NULL END)),
            DROP INDEX uq_hinh_anh_san_pham_thu_tu
        """)
    for event in ("INSERT", "UPDATE"):
        name = "trg_anh_dai_dien_" + event.lower()
        if not db.execute(sa.text("""
            SELECT 1 FROM information_schema.triggers
            WHERE trigger_schema = DATABASE() AND trigger_name = :name
        """), {"name": name}).scalar():
            op.execute(f"""
                CREATE TRIGGER {name} BEFORE {event} ON hinh_anh_san_pham
                FOR EACH ROW BEGIN
                    IF NEW.anh_dai_dien NOT IN (0, 1)
                       OR (NEW.anh_dai_dien = 1 AND NEW.bien_the_id IS NULL) THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid variant cover';
                    END IF;
                END
            """)
    # Reuse shared URLs for SKUs that previously relied on the product gallery.
    op.execute("""
        INSERT INTO hinh_anh_san_pham (san_pham_id, bien_the_id, duong_dan, thu_tu)
        SELECT v.san_pham_id, v.id, a.duong_dan,
               ROW_NUMBER() OVER (PARTITION BY v.id ORDER BY a.thu_tu, a.id) - 1
        FROM bien_the_san_pham v
        JOIN hinh_anh_san_pham a ON a.san_pham_id = v.san_pham_id AND a.bien_the_id IS NULL
        LEFT JOIN hinh_anh_san_pham existing ON existing.bien_the_id = v.id
        WHERE existing.id IS NULL
    """)
    rows = db.execute(sa.text("""
        SELECT id, san_pham_id, bien_the_id, thu_tu, anh_dai_dien
        FROM hinh_anh_san_pham WHERE bien_the_id IS NOT NULL
        ORDER BY san_pham_id, bien_the_id, thu_tu, id FOR UPDATE
    """)).all()
    covers = {}
    positions = {}
    for image, product, variant, position, cover in rows:
        if position < 0:
            raise ValueError("Negative gallery position")
        index = positions.get(variant, 0)
        if position != index:
            db.execute(sa.text("UPDATE hinh_anh_san_pham SET thu_tu=:pos WHERE id=:id"),
                       {"pos": index, "id": image})
        positions[variant] = index + 1
        covers.setdefault(product, image)
        if cover:
            covers[product] = None
    ids = [{"id": image} for image in covers.values() if image is not None]
    if ids:
        db.execute(sa.text("UPDATE hinh_anh_san_pham SET anh_dai_dien=1 WHERE id=:id"), ids)


def downgrade():
    raise RuntimeError("Restore the pre-migration gallery backup to recover product-wide positions")

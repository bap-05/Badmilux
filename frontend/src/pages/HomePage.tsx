import { hiddenCategories } from '../pages/categoryTree'
import { visibleProducts, mergeBrands, demoBrands, settings } from './brandSettings'
import { athletes, bannerKey, published, validUrl } from '../components/bannerConfig'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CampaignCarousel, type CampaignLook } from '../components/CampaignCarousel'
import { editorialImage } from '../utils/catalogMedia'
import {
  ShieldCheck,
  Truck,
  RefreshCw,
  Headphones,
  Crosshair,
  SlidersHorizontal,
} from 'lucide-react'
import { ProductArt, Shuttlecock } from '../components/ProductArt'
import { ProductCard, type CardProduct } from '../components/ProductCard'
import { CategoryCard } from '../components/CategoryCard'
import { Reveal, SectionHeading, Skeleton, Tabs } from '../components/ui'
import {
  categories as demoCategories,
  products as demoProducts,
  playStyles,
} from '../mocks/catalog'
import { fetchHome, type HomeBanner, type HomeData } from '../services/home'
import { toCatalogCard } from '../utils/catalogCards'

type HomeProduct = CardProduct & {
  views?: number
  featured?: boolean
  createdAt?: string
  productId?: number
}

type HomeContentProps = {
  banner: Omit<HomeBanner, 'slides'> | null
  slides: CampaignLook[]
  products: HomeProduct[]
  categories: string[]
  brands: { name: string; logoUrl?: string | null }[]
  live?: boolean
}

export default function HomePage() {
  return import.meta.env.VITE_API_BASE_URL ? <DatabaseHomePage /> : <DemoHomePage />
}

function DatabaseHomePage() {
  const [home, setHome] = useState<HomeData | 'error' | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    fetchHome(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setHome(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setHome('error')
      })
    return () => controller.abort()
  }, [])

  if (home === null)
    return (
      <div className="container page-space">
        <Skeleton />
      </div>
    )
  if (home === 'error')
    return (
      <div className="container page-space" role="alert">
        Chưa tải được trang chủ. Hãy tải lại trang để thử lại.
      </div>
    )

  const products = visibleProducts(home.products).map((product) => ({
    ...toCatalogCard(product),
    views: product.views,
    featured: product.featured,
    createdAt: product.createdAt,
    productId: product.productId,
  }))
  const bySlug = new Map(products.map((product) => [product.id, product]))
  const slides = (home.banner?.slides ?? []).map((slide): CampaignLook => ({
    id: slide.id,
    name: slide.name,
    subtitle: slide.subtitle,
    image: slide.imageUrl,
    items: slide.productSlugs.flatMap((slug) => {
      const product = bySlug.get(slug)
      return product
        ? [
            {
              id: slug,
              name: product.name,
              brand: product.brand,
              price: product.price,
              image: product.image ?? '',
              href: `/san-pham/${encodeURIComponent(slug)}`,
              artwork: product,
            },
          ]
        : []
    }),
  }))
  return (
    <HomeContent
      banner={home.banner}
      slides={slides}
      products={products}
      categories={home.categories}
      brands={mergeBrands(home.brands).filter((b) => b.active)}
      live
    />
  )
}

function DemoHomePage() {
  const [banner, setBanner] = useState(published)
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === bannerKey) setBanner(published())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const slides = banner.slides.flatMap((slide): CampaignLook[] => {
    const athlete = athletes[slide.index]
    if (!athlete) return []
    const items =
      slide.items ??
      athlete.products.flatMap((slug) => {
        const product = demoProducts.find((item) => item.id === slug)
        return product ? [{ ...product, image: '' }] : []
      })
    return [
      {
        id: slide.index,
        name: athlete.name,
        subtitle: athlete.subtitle,
        image: slide.custom || athlete.image,
        items: visibleProducts(items).map((item) => {
          const demoProduct = demoProducts.find((product) => product.id === item.id)
          return {
            ...item,
            demoProduct,
            artwork: demoProduct,
            href: demoProduct ? `/san-pham/${item.id}` : undefined,
          }
        }),
      },
    ]
  })
  return (
    <HomeContent
      banner={banner}
      slides={slides}
      products={visibleProducts(demoProducts)}
      categories={demoCategories}
      brands={mergeBrands(demoBrands).filter((b) => b.active)}
    />
  )
}

function HomeContent({
  banner,
  slides,
  products,
  categories,
  brands,
  live = false,
}: HomeContentProps) {
  const reducedMotion = useReducedMotion()
  const [tab, setTab] = useState('Được yêu thích')
  const featured =
    live || settings().length
      ? [...products]
          .sort((first, second) => {
            if (tab === 'Mới ra mắt') {
              return (
                (second.createdAt ?? '').localeCompare(first.createdAt ?? '') ||
                (second.productId ?? 0) - (first.productId ?? 0)
              )
            }
            if (tab === 'Giá tốt') return first.price - second.price
            return (
              (second.views ?? 0) - (first.views ?? 0) ||
              Number(second.featured) - Number(first.featured)
            )
          })
          .slice(0, 4)
      : tab === 'Mới ra mắt'
        ? [demoProducts[2], demoProducts[3], demoProducts[5], demoProducts[7]]
        : tab === 'Giá tốt'
          ? [demoProducts[4], demoProducts[11], demoProducts[8], demoProducts[10]]
          : demoProducts.slice(0, 4)
  const studioProduct =
    live || settings().length
      ? (products.find((product) => product.id === 'aeronaut-9000') ??
        products.find((product) => product.category === 'Vợt cầu lông'))
      : demoProducts[2]
  return (
    <>
      {banner && (
        <section className="campaign-hero" aria-label="Chiến dịch Badmilux">
          <CampaignCarousel slides={slides} seconds={banner.seconds} />
          <motion.div
            className="campaign-intro"
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.7 }}
          >
            <p className="campaign-eyebrow">{banner.eyebrow}</p>
            <h1>{banner.title}</h1>
            <p>{banner.description}</p>
          </motion.div>
          <div className="campaign-side campaign-side-left" aria-hidden="true">
            THE COURT CLUB
          </div>
          <div className="campaign-side campaign-side-right" aria-hidden="true">
            ELEVATE YOUR GAME
          </div>
          <div className="campaign-bottom">
            <div className="campaign-caption">
              <span>BEYOND THE COURT</span>
              <strong>
                Mỗi cuộc chơi
                <br />
                bắt đầu từ bạn.
              </strong>
            </div>
            <div className="campaign-actions">
              {banner.buttons.map((b, i) => (
                <Link
                  key={i}
                  className={
                    'campaign-button ' + (i ? 'campaign-button-outline' : 'campaign-button-primary')
                  }
                  to={validUrl(b.url) ? b.url : '/'}
                >
                  {b.label}
                </Link>
              ))}
            </div>
            <div className="campaign-index">
              <span>THE BADMINTON EDIT</span>
              <strong>COURT CLUB</strong>
            </div>
          </div>
        </section>
      )}
      <div className="benefits container">
        {[
          { icon: ShieldCheck, title: 'Lựa chọn có chủ đích', text: 'Dụng cụ cho từng lối chơi' },
          { icon: Truck, title: 'Sẵn sàng đồng hành', text: 'Trải nghiệm giao hàng' },
          { icon: RefreshCw, title: 'An tâm lựa chọn', text: 'Chính sách đổi trả minh bạch' },
          { icon: Headphones, title: 'Hiểu bạn trên sân', text: 'Tư vấn đúng nhu cầu' },
        ].map((item) => (
          <div key={item.title}>
            <item.icon size={26} strokeWidth={1.4} />
            <div>
              <strong>{item.title}</strong>
              <span>{item.text}</span>
            </div>
          </div>
        ))}
      </div>
      <section className="section container category-section">
        <Reveal>
          <SectionHeading eyebrow="GEAR UP. GAME ON." title="Sẵn sàng cho mọi đường cầu.">
            <Link className="text-link" to="/san-pham">
              Khám phá tất cả
            </Link>
          </SectionHeading>
        </Reveal>
        <div className="category-grid">
          {categories
            .filter((c) => !hiddenCategories().has(c))
            .map((category, index) => (
              <Reveal
                key={category}
                className={`category-wrap category-wrap-${index}`}
                delay={index * 0.04}
              >
                <CategoryCard category={category} index={index} />
              </Reveal>
            ))}
        </div>
      </section>
      <section className="racket-editorial" aria-label="Bộ sưu tập vợt">
        <img
          src={editorialImage}
          alt="Ảnh minh họa hai cây vợt và quả cầu trên nền sân xanh"
          loading="lazy"
        />
        <motion.div
          className="racket-editorial-content container"
          initial={reducedMotion ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: reducedMotion ? 0 : 0.65 }}
        >
          <p className="eyebrow">THE RACKET EDIT / BADMILUX</p>
          <h2>
            Chạm cầu.
            <br />
            <span>Chạm đến bản sắc.</span>
          </h2>
          <p>
            Có những khác biệt bạn cảm nhận được ngay từ cú đánh đầu tiên. Tìm cây vợt phù hợp với
            nhịp chơi của riêng mình.
          </p>
          <Link
            className="editorial-link"
            to="/san-pham?category=V%E1%BB%A3t%20c%E1%BA%A7u%20l%C3%B4ng"
          >
            Khám phá bộ sưu tập vợt <span aria-hidden="true">↗</span>
          </Link>
          <small>THE RACKET EDIT · Chọn cây vợt mang dấu ấn của bạn</small>
        </motion.div>
      </section>
      <section className="section featured-section curated-showcase">
        <div className="container">
          <Reveal>
            <div className="curated-heading">
              <div>
                <p className="eyebrow">THE CURATED SELECTION / 01</p>
                <h2>
                  Xứng đáng có trong
                  <br />
                  <em>túi vợt của bạn.</em>
                </h2>
              </div>
              <div className="curated-intro">
                <span aria-hidden="true">↗</span>
                <p>
                  Mỗi cây vợt, một cá tính.
                  <br />
                  Tìm lựa chọn dành cho nhịp chơi của bạn.
                </p>
                <Link to="/san-pham" className="text-link">
                  Khám phá tất cả →
                </Link>
              </div>
            </div>
            <div className="curated-toolbar">
              <span className="curated-label">CHỌN NHỊP CHƠI CỦA BẠN</span>
              <Tabs
                options={['Được yêu thích', 'Mới ra mắt', 'Giá tốt']}
                value={tab}
                onChange={setTab}
              />
            </div>
          </Reveal>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              className="product-grid"
              initial={reducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.2 }}
            >
              {featured.map((product, index) => (
                <Reveal key={`${tab}-${product.id}`} delay={index * 0.06}>
                  <ProductCard product={product} />
                </Reveal>
              ))}
            </motion.div>
          </AnimatePresence>
          <p className="section-caption">Chọn theo cá tính. Chơi theo cách của bạn.</p>
        </div>
      </section>
      <section className="section container play-section">
        <Reveal>
          <SectionHeading eyebrow="FIND YOUR PLAY" title="Lối chơi của bạn. Luật chơi của bạn.">
            <p>
              Mỗi người một phong cách.
              <br />
              Mỗi cây vợt một cá tính.
            </p>
          </SectionHeading>
        </Reveal>
        <div className="play-grid">
          {playStyles.map((style, index) => (
            <Reveal key={style.name} delay={index * 0.05}>
              <Link
                className={`play-card ${style.className}`}
                to={`/san-pham?collection=${encodeURIComponent(style.name)}`}
              >
                <span className="play-kicker">{style.name}</span>
                <div className="play-art">
                  <ProductArt
                    product={
                      live
                        ? products.find((product) => product.style === style.name)
                        : visibleProducts([style.product])[0]
                    }
                  />
                </div>
                <div className="play-copy">
                  <h3>{style.title}</h3>
                  <p>{style.description}</p>
                  <span className="play-link">Tìm lựa chọn của bạn</span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="advisor-banner container">
        <Reveal className="advisor-banner-copy">
          <p className="eyebrow">YOUR GAME. YOUR PERFECT MATCH.</p>
          <h2>
            Không chỉ là một cây vợt.
            <br />
            Là <span>người đồng đội</span> của bạn.
          </h2>
          <p>
            5 câu hỏi nhỏ. Một lựa chọn phù hợp hơn.
            <br />
            Tìm cây vợt đồng điệu với cách bạn chơi.
          </p>
          <Link className="btn btn-lime" to="/tu-van">
            <Crosshair size={18} /> Tìm vợt dành cho tôi
          </Link>
          <small>5 câu hỏi · Khoảng 1 phút</small>
        </Reveal>
        <div className="advisor-graphic" aria-hidden="true">
          <div className="target-circle c1" />
          <div className="target-circle c2" />
          <div className="target-circle c3" />
          <Crosshair className="target-icon" />
          <Shuttlecock className="advisor-shuttle" />
          <span className="floating-label label-one">Lối chơi của bạn</span>
          <span className="floating-label label-two">Một kết nối hoàn hảo</span>
        </div>
      </section>
      <section className="section container studio-teaser">
        <Reveal className="studio-visual">
          <div className="studio-grid-lines" />
          <ProductArt product={studioProduct} stringColor="#acbf7a" gripColor="#b5a888" />
          <span className="studio-stamp">
            BUILT BY YOU.
            <br />
            PLAYED BY YOU.
          </span>
          <div className="color-chips">
            <i style={{ background: '#c8f45d' }} />
            <i style={{ background: '#ed945f' }} />
            <i style={{ background: '#f4f1e8' }} />
            <i style={{ background: '#173b2c' }} />
          </div>
        </Reveal>
        <Reveal className="studio-copy">
          <p className="eyebrow">BADMILUX RACKET STUDIO</p>
          <h2>
            Một cây vợt.
            <br />
            Không giới hạn
            <br />
            <span>cá tính.</span>
          </h2>
          <p>
            Chọn dây, chọn màu, chọn cảm giác.
            <br />
            Từng chi tiết được phối theo cách của bạn.
          </p>
          <Link className="btn btn-primary" to="/ca-nhan-hoa">
            <SlidersHorizontal size={18} /> Bắt đầu thiết kế
          </Link>
        </Reveal>
      </section>
      <section className="brand-section container">
        <p className="eyebrow">NHỮNG CÁI TÊN LÀM NÊN CUỘC CHƠI</p>
        <div className="brand-row">
          {brands.map(({ name, logoUrl }) => (
            <Link
              key={name}
              to={`/san-pham?brand=${encodeURIComponent(name)}`}
              className={`brand-word brand-${name.toLowerCase()}`}
            >
              {logoUrl ? <img src={logoUrl} alt={name} loading="lazy" /> : name.toUpperCase()}
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}

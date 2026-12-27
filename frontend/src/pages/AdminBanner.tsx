import { ask } from '../components/feedback'
import './AdminBanner.css'
import { useCatalog, images } from './adminData'
import { LookImage } from '../components/LookImage'
import { money } from '../utils/format'
import type { Slide } from '../components/bannerConfig'
import { useState } from 'react'
import {
  athletes,
  initialBanner,
  published,
  bannerKey,
  validUrl,
  type Banner,
} from '../components/bannerConfig'
import { imageFile, persist } from './adminData'
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  ImagePlus,
  GripVertical,
  Plus,
  Check,
  X,
} from 'lucide-react'
const draft = 'badmilux-admin-banner-draft'
export function AdminBanner() {
  const liveHome = Boolean(import.meta.env.VITE_API_BASE_URL)
  const [b, set] = useState<Banner>(
      () => JSON.parse(localStorage.getItem(draft) || 'null') || published(),
    ),
    [msg, say] = useState(''),
    [busy, wait] = useState(false)
  const [catalog] = useCatalog()
  const [chosen, select] = useState<number | null>(null),
    [adding, setAdding] = useState(false),
    [query, search] = useState(''),
    [ids, check] = useState<string[]>([])
  const active = b.slides.find((x) => x.index === chosen)
  function selected(s: Slide) {
    return s.items?.map((x) => x.id) ?? athletes[s.index].products
  }
  function open(s: Slide) {
    setAdding(false)
    select(s.index)
    check(selected(s))
    search('')
  }
  function items(values: string[]) {
    return values.flatMap((id) =>
      catalog
        .filter((p) => p.id === id && p.status === 'Đang bán')
        .map((p) => ({
          id,
          name: p.name,
          brand: p.brand,
          price: +p.price,
          image: images(p)[0] || '',
        })),
    )
  }
  const selling = catalog.filter((p) => p.status === 'Đang bán')
  const shown = adding
    ? selling.filter((p) =>
        [p.brand, p.name, p.sku, p.id].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
      )
    : ids.flatMap((id) => selling.filter((p) => p.id === id))
  function change(p: Partial<Banner>) {
    set({ ...b, ...p })
    say('Chưa lưu')
  }
  function move(i: number, j: number) {
    const slides = b.slides.slice()
    if (busy || i < 0 || i >= slides.length || j < 0 || j >= slides.length) return
    slides.splice(j, 0, slides.splice(i, 1)[0])
    change({ slides })
  }
  async function upload(file: File, s?: Slide) {
    wait(true)
    try {
      const custom = await imageFile(file)
      if (s) {
        const keep = selected(s).length
          ? await ask(
              'Bạn muốn giữ danh sách sản phẩm đang gắn với mẫu ảnh này không?',
              'Giữ sản phẩm',
              'Gỡ sản phẩm',
            )
          : true
        if (keep === null) return
        change({
          slides: b.slides.map((x) => (x === s ? { ...x, custom, items: keep ? x.items : [] } : x)),
        })
      } else {
        const index = athletes.findIndex((_, i) => !b.slides.some((x) => x.index === i))
        if (index >= 0) change({ slides: [...b.slides, { index, custom, items: [] }] })
      }
    } catch {
      say('Ảnh không hợp lệ hoặc vượt 5 MB')
    } finally {
      wait(false)
    }
  }
  function picker(s?: Slide) {
    return (
      <label className="model-upload">
        <ImagePlus size={16} />
        {s ? 'Chọn mẫu ảnh khác' : 'Thêm mẫu ảnh'}
        <input
          type="file"
          accept="image/png,image/webp,image/jpeg"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void upload(f, s)
          }}
        />
      </label>
    )
  }
  const preview = b.slides.map((_, i) => (i + Math.ceil(b.slides.length / 2)) % b.slides.length)
  return (
    <div className="commerce">
      <div className="linebar">
        <h1>Banner trang chủ</h1>
        <span className="grow" />
        <span role="status">{msg}</span>
        <button
          disabled={busy}
          onClick={() => {
            if (persist(draft, b)) say('Đã lưu nháp')
          }}
        >
          Lưu nháp
        </button>
        <button
          className="solid"
          disabled={busy || liveHome}
          onClick={() => {
            if (
              !b.title.trim() ||
              b.buttons.some((x) => !x.label.trim() || !validUrl(x.url)) ||
              !Number.isInteger(b.seconds) ||
              b.seconds < 0 ||
              b.seconds > 60 ||
              b.seconds === 1
            )
              return say('Kiểm tra tiêu đề, nút, liên kết (/ hoặc https://) và thời gian.')
            if (
              persist(bannerKey, {
                ...b,
                slides: b.slides.map((s) => ({ ...s, items: items(selected(s)) })),
              })
            ) {
              localStorage.removeItem(draft)
              say('Đã xuất bản trên trình duyệt này')
            }
          }}
        >
          Xuất bản
        </button>
      </div>
      {liveHome && (
        <p className="demo-note">
          Trang chủ dùng banner từ MySQL. Bản nháp lưu trên trình duyệt. Xuất bản cần API quản trị
          có xác thực.
        </p>
      )}
      {active && (
        <dialog
          className="look-editor"
          ref={(el) => {
            if (el && !el.open) el.showModal()
          }}
          onCancel={() => select(null)}
        >
          <div className="linebar">
            <h2>{athletes[active.index].name}</h2>
            <span className="grow" />
            <button onClick={() => select(null)}>Hủy</button>
            <button
              className="solid"
              onClick={() => {
                change({
                  slides: b.slides.map((s) => (s === active ? { ...s, items: items(ids) } : s)),
                })
                select(null)
              }}
            >
              Áp dụng
            </button>
          </div>
          <div className="look-pair">
            <img
              className="athlete-preview"
              src={active.custom || athletes[active.index].image}
              alt={athletes[active.index].name}
            />
            <div>
              <div className="linebar">
                <h3>
                  {adding ? 'Chọn sản phẩm' : 'Sản phẩm đã gắn'} · {items(ids).length}
                </h3>
                <span className="grow" />
                <button
                  type="button"
                  className="solid"
                  onClick={() => {
                    search('')
                    setAdding(!adding)
                  }}
                >
                  {adding ? (
                    <>
                      <Check /> Xem đã chọn
                    </>
                  ) : (
                    <>
                      <Plus /> Chọn thêm sản phẩm
                    </>
                  )}
                </button>
              </div>
              {adding && (
                <input
                  type="search"
                  aria-label="Tìm sản phẩm"
                  placeholder="Tìm tên, thương hiệu hoặc SKU…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              )}
              <div className="look-options" key={String(adding)}>
                {!shown.length && (
                  <p>{adding ? 'Không tìm thấy sản phẩm đang bán.' : 'Chưa gắn sản phẩm nào.'}</p>
                )}
                {shown.map((p) => (
                  <label key={p.id}>
                    {adding && (
                      <input
                        type="checkbox"
                        aria-label={'Chọn ' + p.name}
                        checked={ids.includes(p.id)}
                        onChange={(e) =>
                          check(e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id))
                        }
                      />
                    )}
                    <LookImage src={images(p)[0]} alt="" />
                    <span>
                      {p.name}
                      <small>
                        {p.brand} · {money(+p.price)}
                      </small>
                    </span>
                    {!adding && (
                      <button
                        type="button"
                        aria-label={'Bỏ ' + p.name}
                        onClick={() => check(ids.filter((id) => id !== p.id))}
                      >
                        <X /> Gỡ
                      </button>
                    )}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <p>
            Chọn sản phẩm theo thứ tự muốn hiển thị. Áp dụng rồi xuất bản để cập nhật trang chủ.
          </p>
        </dialog>
      )}
      <div className="record">
        <section className="banner-preview">
          <small>{b.eyebrow}</small>
          <h1>{b.title}</h1>
          <p>{b.description}</p>
          <div>
            {preview.map((i) => (
              <button
                className="look-open"
                data-main={i === 0}
                key={i}
                onClick={() => open(b.slides[i])}
                aria-label={athletes[b.slides[i].index].name}
              >
                <img src={b.slides[i].custom || athletes[b.slides[i].index].image} alt="" />
              </button>
            ))}
          </div>
          {b.buttons.map((x, i) => (
            <span key={i}>{x.label}</span>
          ))}
        </section>
        <div className="banner-settings">
          <section>
            <h2>Nội dung</h2>
            {(['eyebrow', 'title', 'description'] as const).map((k, i) => (
              <label key={k}>
                {['Dòng giới thiệu', 'Tiêu đề', 'Mô tả'][i]}
                <input
                  maxLength={[50, 36, 100][i]}
                  value={b[k]}
                  onChange={(e) => change({ [k]: e.target.value })}
                />
              </label>
            ))}
            {b.buttons.map((x, i) => (
              <div key={i} className="pair">
                {(['label', 'url'] as const).map((k) => (
                  <label key={k}>
                    {k === 'label' ? 'Nút' : 'Liên kết'} {i + 1}
                    <input
                      value={x[k]}
                      maxLength={k === 'label' ? 24 : 500}
                      onChange={(e) =>
                        change({
                          buttons: b.buttons.map((btn, j) =>
                            j === i ? { ...btn, [k]: e.target.value } : btn,
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            ))}
            <label>
              Giây mỗi ảnh (2–60, 0 để chuyển thủ công)
              <input
                type="number"
                value={b.seconds}
                min="0"
                max="60"
                onChange={(e) => change({ seconds: Number(e.target.value) })}
              />
            </label>
          </section>
          <section className="models">
            <div className="linebar">
              <h2>Người mẫu · {b.slides.length}/5</h2>
              <span className="grow" />
              {b.slides.length < 5 && picker()}
            </div>
            <p>Kéo thả để sắp xếp hoặc dùng mũi tên. Nên chọn PNG nền trong suốt.</p>
            <div className="model-grid">
              {b.slides.map((s, i) => (
                <article
                  key={s.index}
                  draggable={!busy}
                  onDragStart={(e) => e.dataTransfer.setData('application/x-model', String(i))}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    const from = e.dataTransfer.getData('application/x-model')
                    if (from) move(Number(from), i)
                  }}
                >
                  <div className="model-tools">
                    <GripVertical size={16} />
                    <strong>0{i + 1}</strong>
                    <button
                      aria-label="Di chuyển về trước"
                      disabled={busy || !i}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowLeft />
                    </button>
                    <button
                      aria-label="Di chuyển về sau"
                      disabled={busy || i === b.slides.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowRight />
                    </button>
                    <button
                      aria-label="Xóa mẫu ảnh"
                      disabled={busy || b.slides.length === 1}
                      onClick={async () => {
                        if (
                          await ask(
                            'Gỡ mẫu ảnh này cùng các liên kết sản phẩm khỏi banner?',
                            'Xóa mẫu ảnh',
                          )
                        )
                          change({ slides: b.slides.filter((x) => x !== s) })
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <button className="model-photo" onClick={() => open(s)}>
                    <img
                      draggable={false}
                      src={s.custom || athletes[s.index].image}
                      alt={athletes[s.index].name}
                    />
                  </button>
                  <strong>{athletes[s.index].name}</strong>
                  <button className="solid" onClick={() => open(s)}>
                    Sản phẩm đã gắn · {items(selected(s)).length}
                  </button>
                  {picker(s)}
                </article>
              ))}
            </div>
            <button disabled={busy} onClick={() => change(initialBanner)}>
              Khôi phục mẫu gốc
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}

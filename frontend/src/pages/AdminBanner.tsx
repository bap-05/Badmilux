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
import { ArrowUp, ArrowDown, Plus, Check, X } from 'lucide-react'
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
    ;[slides[i], slides[j]] = [slides[j], slides[i]]
    change({ slides })
  }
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
      {liveHome && <p className="demo-note">Trang chủ dùng banner từ MySQL. Bản nháp lưu trên trình duyệt. Xuất bản cần API quản trị có xác thực.</p>}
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
            {[3, 4, 0, 1, 2].map((i) => (
              <button
                className="look-open"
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
        <div className="pair">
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
          <section>
            <h2>Thứ tự vận động viên</h2>
            <p>Ảnh đầu tiên ở giữa. Nên dùng PNG nền trong suốt.</p>
            {b.slides.map((s, i) => (
              <div className="linebar" key={s.index}>
                <img
                  onClick={() => open(s)}
                  style={{ objectFit: 'contain', height: 60, cursor: 'pointer' }}
                  width="44"
                  height="60"

                  src={s.custom || athletes[s.index].image}
                  alt=""
                />
                <button className="look-trigger" onClick={() => open(s)}>
                  {athletes[s.index].name} · {items(selected(s)).length} sản phẩm
                </button>
                <span className="grow" />
                <button disabled={busy || !i} aria-label="Đưa lên" onClick={() => move(i, i - 1)}>
                  <ArrowUp />
                </button>
                <button
                  disabled={busy || i === 4}
                  aria-label="Đưa xuống"
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </button>
                <input
                  type="file"
                  aria-label={'Ảnh ' + (i + 1)}
                  accept="image/png,image/webp,image/jpeg"
                  disabled={busy}
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    wait(true)
                    try {
                      const custom = await imageFile(f)
                      set((old) => ({
                        ...old,
                        slides: old.slides.map((x) => (x.index === s.index ? { ...x, custom } : x)),
                      }))
                      say('Chưa lưu')
                    } catch {
                      say('Ảnh không hợp lệ hoặc vượt 5 MB')
                    } finally {
                      wait(false)
                    }
                  }}
                />
              </div>
            ))}
            <button disabled={busy} onClick={() => change(initialBanner)}>
              Khôi phục mẫu gốc
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}

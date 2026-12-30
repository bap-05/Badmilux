import { ask } from '../components/feedback'
import './AdminBanner.css'
import { api } from '../services/api'
import { fetchCatalog } from '../services/catalog'
import type { HomeBanner } from '../services/home'
import { isAxiosError } from 'axios'
import { LookImage } from '../components/LookImage'
import { money } from '../utils/format'
import type { Slide } from '../components/bannerConfig'
import { useEffect, useState } from 'react'
import {
  athletes,
  initialBanner,
  validUrl,
  type Banner,
} from '../components/bannerConfig'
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
type Item = NonNullable<Slide['items']>[number]
function message(error: unknown, fallback: string) {
  const detail = isAxiosError(error) && error.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}
export function AdminBanner() {
  const [b, set] = useState<Banner>(initialBanner)
  const [msg, say] = useState('')
  const [busy, wait] = useState(false)
  const [ready, setReady] = useState(false)
  const [attempt, retry] = useState(0)
  const [catalog, setCatalog] = useState<Item[]>([])
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [catalogAttempt, retryCatalog] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setCatalogState('loading')
    fetchCatalog(controller.signal).then(products => {
      if (controller.signal.aborted) return
      setCatalog(products.map(p => ({ id: p.id, name: p.name, brand: p.brand,
        price: Math.min(...p.variants.map(v => v.price)), image: p.images?.[0] || '' })))
      setCatalogState('ready')
    }).catch(() => { if (!controller.signal.aborted) setCatalogState('error') })
    return () => controller.abort()
  }, [catalogAttempt])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    say('')
    api.get<HomeBanner | null>('/admin/banner', { signal, withCredentials: true, timeout: 25000 })
      .then(({ data }) => {
        if (signal.aborted) return
        if (data) set({ ...data, slides: data.slides.map((slide, position) => {
          const index = athletes.findIndex(a => a.name === slide.name)
          return { index: index < 0 ? position : index, custom: slide.imageUrl,
            items: slide.productSlugs.map(id => ({ id, name: id, brand: '', price: 0, image: '' })) }
        }) })
        setReady(true)
      }).catch(error => {
        if (!signal.aborted) say(message(error, 'Không tải được banner. Vui lòng thử lại.'))
      })
    return () => controller.abort()
  }, [attempt])
  const [chosen, select] = useState<number | null>(null),
    [adding, setAdding] = useState(false),
    [query, search] = useState(''),
    [ids, check] = useState<string[]>([])
  const active = b.slides.find((x) => x.index === chosen)
  function selected(s: Slide) {
    return s.items?.map((x) => x.id) ?? athletes[s.index].products
  }
  function open(s: Slide) {
    if (catalogState !== 'ready') return
    setAdding(false)
    select(s.index)
    check(selected(s))
    search('')
  }
  function items(values: string[]) {
    return values.flatMap(id => catalog.filter(p => p.id === id))
  }
  const selling = catalog
  const shown = adding
    ? selling.filter((p) =>
        [p.brand, p.name, p.id].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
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
      const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer())
      if (!/\.png$/i.test(file.name) || file.size > 5 * 1024 * 1024 ||
          signature.join(',') !== '137,80,78,71,13,10,26,10') {
        say('Chỉ chấp nhận ảnh PNG tối đa 5 MB.')
        return
      }
      const { data } = await api.post<{url:string}>('/admin/banner/image', file, {
        withCredentials: true, headers: { 'Content-Type': 'image/png' }, timeout: 40000,
      })
      const custom = data.url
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
    } catch (error) {
      say(message(error, 'Không tải được ảnh PNG. Vui lòng thử lại.'))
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
          accept="image/png,.png"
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
  async function save(mode: 'draft' | 'publish') {
    if (busy || !ready) return
    if (!b.title.trim() || b.buttons.some(btn => !btn.label.trim() || !validUrl(btn.url))) {
      say('Kiểm tra tiêu đề, nhãn và liên kết của các nút.')
      return
    }
    wait(true)
    try {
      await api.put('/admin/banner/' + mode, { ...b, slides: b.slides.map(slide => ({
        name: athletes[slide.index].name, subtitle: athletes[slide.index].subtitle,
        imageUrl: slide.custom || athletes[slide.index].image, productSlugs: selected(slide),
      })) }, { withCredentials: true, timeout: 20000 })
      say(mode === 'draft' ? 'Đã lưu nháp.' : 'Đã xuất bản lên trang chủ.')
    } catch (error) { say(message(error, 'Không thể lưu banner. Kiểm tra dữ liệu và thử lại.')) }
    finally { wait(false) }
  }
  const preview = b.slides.map((_, i) => (i + Math.ceil(b.slides.length / 2)) % b.slides.length)
  return (
    <div className="commerce">
      <div className="linebar">
        <h1>Banner trang chủ</h1>
        <span className="grow" />
        <span role="status">{msg}</span>
        <button disabled={busy || !ready} onClick={() => save('draft')}>Lưu nháp</button>
        <button className="solid" disabled={busy || !ready} onClick={() => save('publish')}>Xuất bản</button>
      </div>
      {!ready && <p>{msg ? <button onClick={() => retry(attempt + 1)}>Thử lại</button> : 'Đang tải banner…'}</p>}
      {ready && <fieldset disabled={busy} style={{border: 0, padding: 0, margin: 0, minWidth: 0}}>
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
                    <LookImage src={p.image} alt="" />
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
            <p>Kéo thả để sắp xếp hoặc dùng mũi tên. Chỉ nhận ảnh PNG tối đa 5 MB. Nền trong suốt giúp người mẫu nổi bật.</p>
            {catalogState === 'loading' && <p role="status">Đang tải danh sách sản phẩm…</p>}
            {catalogState === 'error' && <p role="alert">Chưa tải được danh sách sản phẩm. <button onClick={() => retryCatalog(catalogAttempt + 1)}>Tải lại sản phẩm</button></p>}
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
                  <button className="model-photo" onClick={() => open(s)} aria-disabled={catalogState !== 'ready'}>
                    <img
                      draggable={false}
                      src={s.custom || athletes[s.index].image}
                      alt={athletes[s.index].name}
                    />
                  </button>
                  <strong>{athletes[s.index].name}</strong>
                  <button className="solid" disabled={catalogState !== 'ready'} onClick={() => open(s)}>
                    Sản phẩm đã gắn · {selected(s).length}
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
      </fieldset>}
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronRight, ImagePlus } from 'lucide-react'
import { useShop } from '../stores/shop'
import { money } from '../utils/format'
import { orderStates, orderTime } from '../services/orders'
import {
  useReturnData,
  message,
  reasons,
  stages,
  refunds,
  readImage,
  evidenceUrl,
  send,
  type Case,
  type Eligibility,
  type Product,
  type ReturnLine,
  type List,
} from '../services/returns'
import './Returns.css'

const mine = '/tai-khoan/tra-hang'
const office = '/admin/tra-hang'
const orders = '/tai-khoan/don-hang/'

function Loading({ error, reload }: { error?: string; reload: () => void }) {
  return error ? (
    <div role="alert">
      {error}{' '}
      <button type="button" onClick={reload}>
        Thử lại
      </button>
    </div>
  ) : (
    <p role="status">Đang tải…</p>
  )
}
function ProductLabel({ item }: { item: Product }) {
  return (
    <div>
      <strong>{item.name}</strong>
      <small>
        {item.sku} · Đã mua {item.quantity}
        {!!item.giftQuantity && ' · Trong đó có ' + item.giftQuantity + ' sản phẩm tặng'}
      </small>
      {item.giftQuantity === item.quantity && (
        <small>Dòng quà tặng miễn phí có giá trị hoàn 0 ₫.</small>
      )}
      {item.design && <small>Trả nguyên bộ · {item.design}</small>}
    </div>
  )
}
function Preview({ file, remove }: { file: File; remove: () => void }) {
  return (
    <button type="button" onClick={remove} aria-label={'Xóa ' + file.name}>
      <img
        alt={file.name}
        ref={(node) => {
          if (!node) return
          const url = URL.createObjectURL(file)
          node.src = url
          return () => URL.revokeObjectURL(url)
        }}
      />
      Xóa
    </button>
  )
}
function RequestForm({ data, id }: { data: Eligibility; id: string }) {
  const navigate = useNavigate()
  const [selected, select] = useState<number[]>([])
  const eligible = data.items.filter((item) => (item.returnableQuantity ?? item.quantity) > 0)
  const [images, setImages] = useState<File[]>([])
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const retry = () => setKey(crypto.randomUUID())
  function add(files: File[]) {
    if (
      files.length + images.length > 4 ||
      files.some(
        (f) =>
          !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024,
      )
    ) {
      fail('Chọn tối đa 4 ảnh JPG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB.')
      return
    }
    setImages([...images, ...files])
    fail('')
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!selected.length || !images.length) {
      fail('Hãy chọn sản phẩm và thêm ít nhất một ảnh.')
      return
    }
    const form = new FormData(event.currentTarget)
    wait(true)
    fail('')
    try {
      const items = selected.map((orderItemId) => ({
        orderItemId,
        quantity: Number(form.get('qty' + orderItemId)),
        reason: form.get('reason' + orderItemId),
        note: form.get('note' + orderItemId),
      }))
      const result = await send('/orders/' + id + '/returns', {
        requestKey: key,
        version: data.version,
        received: form.has('received'),
        items,
        images: await Promise.all(images.map(readImage)),
      })
      navigate(mine + '/' + result.id, { replace: true })
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <form onSubmit={submit} onChange={retry}>
      <fieldset disabled={busy}>
        <section>
          <div className="rt-row">
            <h2>Chọn sản phẩm</h2>
            <label>
              <input
                type="checkbox"
                checked={eligible.length > 0 && selected.length === eligible.length}
                onChange={(e) => select(e.target.checked ? eligible.map((p) => p.orderItemId) : [])}
              />{' '}
              Chọn tất cả
            </label>
          </div>
          <p>
            Chỉ chọn hàng bạn đã nhận. Nếu giao thiếu hoặc chưa nhận, hãy liên hệ cửa hàng để khiếu
            nại giao hàng.
          </p>
          {data.items.map((item) => {
            const max = item.returnableQuantity ?? item.quantity
            const i = item.orderItemId,
              active = selected.includes(i)
            return (
              <article key={i}>
                <label className="rt-item">
                  <input
                    type="checkbox"
                    checked={active}
                    disabled={max === 0}
                    onChange={() =>
                      select(active ? selected.filter((v) => v !== i) : [...selected, i])
                    }
                  />
                  <ProductLabel item={item} />
                </label>
                {max < item.quantity && (
                  <p>
                    {max
                      ? 'Có thể trả tối đa ' + max + ' sản phẩm đã nhận.'
                      : 'Chưa nhận sản phẩm này, không thể yêu cầu trả.'}
                  </p>
                )}
                {active && (
                  <>
                    <div className="rt-grid">
                      <label>
                        Số lượng trả
                        <input
                          name={'qty' + i}
                          type="number"
                          min={1}
                          max={max}
                          defaultValue={1}
                          required
                        />
                      </label>
                      <label>
                        Lý do
                        <select name={'reason' + i} required defaultValue="">
                          <option disabled value="">
                            Chọn lý do
                          </option>
                          {Object.entries(reasons).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label>
                      Ghi chú
                      <textarea
                        name={'note' + i}
                        maxLength={500}
                        placeholder="Mô tả tình trạng sản phẩm (không bắt buộc)"
                      />
                    </label>
                    {item.design && <p>Phí dịch vụ và vật tư đã sử dụng không được hoàn.</p>}
                  </>
                )}
              </article>
            )
          })}
        </section>
        <section>
          <h2>Ảnh minh chứng</h2>
          <p>
            1–4 ảnh JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh. Chỉ bạn và quản trị viên có quyền xem.
          </p>
          <div className="rt-images">
            {images.map((f, i) => (
              <Preview
                key={i + f.name}
                file={f}
                remove={() => {
                  setImages(images.filter((_, n) => i !== n))
                  retry()
                }}
              />
            ))}
          </div>
          <label className="rt-upload">
            <ImagePlus size={20} /> Thêm ảnh ({images.length}/4)
            <input
              type="file"
              aria-label="Ảnh minh chứng"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                add(Array.from(e.target.files ?? []))
                e.target.value = ''
              }}
            />
          </label>
        </section>
        <section>
          <p>
            Bạn tự thanh toán phí gửi trả. Mỗi đơn chỉ có một yêu cầu đang xử lý. Bạn có thể rút
            trước khi duyệt và gửi lại trong hạn. Nếu bị từ chối, bạn không thể gửi lại.
          </p>
          <label className="rt-item">
            <input name="received" type="checkbox" required />
            Tôi xác nhận đã nhận các sản phẩm đã chọn với đúng số lượng yêu cầu trả.
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="rt-primary">{busy ? 'Đang gửi…' : 'Gửi yêu cầu trả hàng'}</button>
        </section>
      </fieldset>
    </form>
  )
}

function Start({ id }: { id: string }) {
  const result = useReturnData<Eligibility>('/orders/' + id + '/return-eligibility')
  const d = result.data
  return (
    <>
      <Link to={orders + id}>
        <ArrowLeft size={16} /> Chi tiết đơn hàng
      </Link>
      <h1>Trả hàng</h1>
      {!d ? (
        <Loading {...result} />
      ) : (
        <>
          <p>
            Đơn {d.orderCode} {d.expiresAt && ' · Hạn gửi ' + orderTime(d.expiresAt)}
          </p>
          {d.requests.map((row) => (
            <Link className="rt-card rt-row" key={row.id} to={mine + '/' + row.id}>
              <strong>Yêu cầu #{row.id}</strong>
              <span>{stages[row.status]}</span>
              <ChevronRight size={18} />
            </Link>
          ))}
          {d.blocked ? <p>{d.blocked}</p> : <RequestForm data={d} id={id} />}
        </>
      )}
    </>
  )
}

function Queue() {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const result = useReturnData<List>('/admin/returns?' + params)
  const rows = result.data
  function move(n: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(n))
    setParams(next)
  }
  return (
    <>
      <h1>Yêu cầu trả hàng</h1>
      <form
        className="rt-row"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          setParams({ q: String(form.get('q')).trim(), status: String(form.get('status')) })
        }}
      >
        <input
          name="q"
          placeholder="Mã đơn hoặc số yêu cầu"
          aria-label="Tìm yêu cầu"
          defaultValue={params.get('q') ?? ''}
          maxLength={80}
        />
        <select name="status" aria-label="Trạng thái" defaultValue={params.get('status') ?? ''}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(stages).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button className="rt-primary">Tìm</button>
      </form>
      {!rows ? (
        <Loading {...result} />
      ) : (
        <>
          <p>{rows.total} yêu cầu</p>
          {rows.items.map((r) => (
            <Link className="rt-row rt-card" key={r.id} to={office + '/' + r.id + '?' + params}>
              <div>
                <strong>
                  #{r.id} · {r.orderCode}
                </strong>
                <small>{orderTime(r.createdAt)}</small>
              </div>
              <span className="rt-tag">{stages[r.status]}</span>
              <ChevronRight size={18} />
            </Link>
          ))}
          {!rows.items.length && <p>Chưa có yêu cầu phù hợp.</p>}
          {rows.total > 20 && (
            <div className="rt-row">
              <button disabled={page === 1} onClick={() => move(page - 1)}>
                Trước
              </button>
              Trang {page}
              <button disabled={page * 20 >= rows.total} onClick={() => move(page + 1)}>
                Sau
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}

function ReviewLine({ item }: { item: ReturnLine }) {
  const { orderItemId: id, requested } = item
  const [decision, choose] = useState<'agree' | 'reject'>()
  const [quantity, setQuantity] = useState(String(requested))
  const needsReason =
    decision === 'reject' || (decision === 'agree' && Number(quantity) < requested)
  return (
    <>
      <fieldset className="rt-decision">
        <legend>Quyết định xét duyệt</legend>
        <label>
          <input
            type="radio"
            name={'decision' + id}
            value="1"
            required
            onChange={() => choose('agree')}
          />
          1. Đồng ý
        </label>
        <label>
          <input
            type="radio"
            name={'decision' + id}
            value="2"
            required
            onChange={() => choose('reject')}
          />
          2. Từ chối
        </label>
      </fieldset>
      {decision === 'agree' && requested > 1 && (
        <label>
          Số lượng duyệt (tối đa {requested})
          <input
            type="number"
            name={'approved' + id}
            min={1}
            max={requested}
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
      )}
      <label>
        Phản hồi cho khách{needsReason && ' (bắt buộc)'}
        <textarea
          name={'reason' + id}
          maxLength={500}
          required={needsReason}
          placeholder={needsReason ? 'Ghi lý do từ chối toàn bộ hoặc một phần' : 'Nhập phản hồi'}
        />
      </label>
    </>
  )
}

function InspectionLine({ item }: { item: ReturnLine }) {
  const { orderItemId: id, approved } = item
  const [received, setReceived] = useState('')
  const [accepted, setAccepted] = useState('')
  if (!approved) return null
  const limit = Math.min(approved, Number(received))
  const needsReason =
    (received !== '' && Number(received) !== approved) ||
    (accepted !== '' && Number(accepted) !== approved)
  return (
    <>
      <div className="rt-grid">
        <label>
          Thực nhận
          <input
            type="number"
            required
            min={0}
            name={'received' + id}
            value={received}
            onChange={(e) => setReceived(e.target.value)}
          />
        </label>
        <label>
          Chấp nhận (tối đa {limit})
          <input
            type="number"
            required
            min={0}
            max={limit}
            name={'accepted' + id}
            value={accepted}
            onChange={(e) => setAccepted(e.target.value)}
          />
        </label>
        <label>
          Nhập kho bán lại
          <input
            type="number"
            required
            min={0}
            max={Math.min(limit, Number(accepted))}
            name={'restock' + id}
          />
        </label>
      </div>
      {item.design && (
        <p>Chỉ nhập lại vợt có thể bán. Dây và quấn cán đã dùng không được cộng vào kho.</p>
      )}
      {needsReason && (
        <p role="status">
          {received !== '' &&
            Number(received) < approved &&
            'Nhận thiếu ' + (approved - Number(received)) + '. '}
          {received !== '' &&
            Number(received) > approved &&
            'Nhận thừa ' + (Number(received) - approved) + '. '}
          {accepted !== '' &&
            Number(accepted) < limit &&
            'Không chấp nhận ' + (limit - Number(accepted)) + '. '}
          Hãy ghi rõ lý do cho từng phần chênh lệch.
        </p>
      )}
      <label>
        Phản hồi cho khách{needsReason && ' (bắt buộc)'}
        <textarea
          name={'reason' + id}
          maxLength={500}
          required={needsReason}
          placeholder={
            needsReason
              ? 'Giải thích phần nhận lệch hoặc không được chấp nhận'
              : 'Nhập kết quả kiểm nhận'
          }
        />
      </label>
    </>
  )
}

function Process({ data, admin, reload }: { data: Case; admin: boolean; reload: () => void }) {
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [key, reset] = useState(() => crypto.randomUUID())
  const pending = data.status === 'CHO_DUYET'
  const review = admin && pending
  const withdraw = !admin && pending
  const inspect = admin && ['DUYET_MOT_PHAN', 'DUYET_TOAN_BO'].includes(data.status)
  const label = withdraw ? 'Rút yêu cầu' : review ? 'Lưu quyết định' : 'Chốt kiểm nhận'
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const items = data.items
      .filter((i) => !inspect || i.approved)
      .map((i) => {
        const id = i.orderItemId
        const input = (name: string) => Number(form.get(name + id))
        const line = { orderItemId: id, reason: String(form.get('reason' + id) ?? '').trim() }
        if (review) {
          const agreed = form.get('decision' + id) === '1'
          const quantity = Number(form.get('approved' + id) ?? i.requested)
          return { ...line, approved: agreed ? quantity : 0 }
        }
        return {
          ...line,
          received: input('received'),
          accepted: input('accepted'),
          restock: input('restock'),
        }
      })
    if (!window.confirm(label + ' cho yêu cầu #' + data.id + '?')) return
    wait(true)
    fail('')
    try {
      const path = withdraw
        ? '/returns/' + data.id + '/withdraw'
        : '/admin/returns/' + data.id + (review ? '/decision' : '/inspection')
      await send(path, { version: data.version, requestKey: key, ...(withdraw ? {} : { items }) })
      reload()
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <form onSubmit={save} onChange={() => reset(crypto.randomUUID())}>
      <fieldset disabled={busy}>
        <section>
          <h2>Sản phẩm yêu cầu trả</h2>
          {data.items.map((i) => {
            const id = i.orderItemId
            return (
              <article key={id}>
                <ProductLabel item={i} />
                <p>
                  {reasons[i.reason]} · Yêu cầu {i.requested}
                  {i.approved === 0 && ' · Từ chối'}
                  {i.approved !== null &&
                    i.approved > 0 &&
                    ' · Đồng ý ' + i.approved + '/' + i.requested}
                </p>
                {i.note && <p>{i.note}</p>}
                {i.decisionReason && <p>Phản hồi xét duyệt · {i.decisionReason}</p>}
                {i.accepted !== null && (
                  <p>
                    Đã nhận {i.received} · Chấp nhận {i.accepted}
                    {admin && ' · Nhập kho ' + i.restock} · {money(i.amount ?? 0)}
                  </p>
                )}
                {i.inspectionReason && <p>Kết luận · {i.inspectionReason}</p>}
                {review && <ReviewLine item={i} />}
                {inspect && <InspectionLine item={i} />}
              </article>
            )
          })}
        </section>
        <section>
          <h2>Ảnh minh chứng</h2>
          <div className="rt-images">
            {data.images.map((photo, n) => {
              const url = evidenceUrl(data.id, photo)
              return (
                <a key={photo} href={url} target="_blank" rel="noreferrer">
                  <img src={url} alt={'Minh chứng ' + (n + 1)} crossOrigin="use-credentials" />
                </a>
              )
            })}
          </div>
        </section>
        {error && (
          <p role="alert">
            {error}{' '}
            <button type="button" onClick={reload}>
              Tải lại hồ sơ
            </button>
          </p>
        )}
        {(withdraw || review || inspect) && (
          <button className="rt-primary">{busy ? 'Đang lưu…' : label}</button>
        )}
      </fieldset>
    </form>
  )
}

function Details({ id, admin }: { id: string; admin: boolean }) {
  const [params] = useSearchParams()
  const result = useReturnData<Case>((admin ? '/admin' : '') + '/returns/' + id)
  const d = result.data
  if (!d) return <Loading {...result} />
  return (
    <>
      <Link to={admin ? office + '?' + params : orders + d.orderId + '/tra-hang'}>
        <ArrowLeft size={16} /> {admin ? 'Danh sách yêu cầu' : 'Trả hàng của đơn'}
      </Link>
      <div className="rt-row">
        <h1>Yêu cầu #{d.id}</h1>
        <span className="rt-tag">{stages[d.status]}</span>
      </div>
      <p>
        {d.orderCode} · {orderStates[d.orderStatus]}
      </p>
      <Process key={d.version} data={d} admin={admin} reload={result.reload} />
      <section>
        <h2>Hoàn tiền</h2>
        {d.amount !== null && (
          <div className="rt-row">
            Số tiền đề nghị <strong>{money(d.amount)}</strong>
          </div>
        )}
        <p>
          {d.refundStatus
            ? refunds[d.refundStatus]
            : d.amount === 0
              ? 'Không có khoản cần hoàn.'
              : d.amount
                ? 'Chưa có kết quả từ bộ phận thanh toán.'
                : 'Chưa có khoản đề nghị hoàn.'}
        </p>
      </section>
      <section>
        <h2 id="rt-history-title">Lịch sử xử lý</h2>
        <table className="rt-history" aria-labelledby="rt-history-title">
          <thead>
            <tr>
              <th scope="col">Trạng thái</th>
              {admin && <th scope="col">Người xử lý</th>}
              <th scope="col">Thời gian</th>
            </tr>
          </thead>
          <tbody>
            {d.history.map((h, i) => (
              <tr key={i}>
                <td>{stages[h.status]}</td>
                {admin && <td>{h.actorId == null ? '—' : '#' + h.actorId}</td>}
                <td>
                  <time dateTime={h.at}>{orderTime(h.at)}</time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

export default function Returns({
  admin = false,
  start = false,
}: {
  admin?: boolean
  start?: boolean
}) {
  const { id } = useParams()
  const { permission, userId } = useShop()
  if (admin && permission !== 'ADMIN') return <p role="alert">Bạn không có quyền xử lý trả hàng.</p>
  if (id && !/^\d+$/.test(id)) return <p role="alert">Mã không hợp lệ.</p>
  return (
    <div className="rt" key={String(userId) + ':' + id}>
      {admin && !id ? <Queue /> : start ? <Start id={id!} /> : <Details id={id!} admin={admin} />}
    </div>
  )
}

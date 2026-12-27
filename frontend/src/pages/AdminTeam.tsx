import { ask } from '../components/feedback'
import { verifyAdminPassword, storeAdminPassword } from '../mocks/adminPassword'
import { useSearchParams } from 'react-router-dom'
import { useState, useEffect, type FormEvent } from 'react'
import { adminResources, type AdminRow } from '../mocks/admin'
import { DataTable, Tabs } from '../components/ui'
import { ShieldCheck, Clock, Users } from 'lucide-react'

type Team = {
  people: AdminRow[]
  owner: string
  managers: string[]
  temp?: { id: string; start: number; end: number }
  next?: string
  exit?: { id: string; end: number }
  logs: string[]
}
const key = 'badmilux-admin-team-v1'
export function readAdminTeam(): Team {
  const raw = localStorage.getItem(key)
  if (raw) return JSON.parse(raw)
  const people: AdminRow[] =
    JSON.parse(localStorage.getItem('badmilux-admin-nguoi-dung') || 'null') ??
    adminResources['nguoi-dung'].rows
  let owner = people.find((p) => p.role === 'Quản trị viên' && p.status === 'Hoạt động')
  if (!owner) {
    owner = {
      id: 'admin-demo',
      name: 'Quản trị viên',
      email: 'admin@badmilux.demo',
      status: 'Hoạt động',
    }
    people.push(owner)
  }
  return { people, owner: owner.id, managers: [], logs: [] }
}
const stamp = (n: number) => new Date(n).toLocaleString('vi-VN')
function update(actor: string, change: (t: Team) => string | undefined) {
  const t = readAdminTeam(),
    msg = change(t)
  if (!msg) return
  t.logs.unshift(stamp(Date.now()) + ' · ' + actor + ' · ' + msg)
  localStorage.setItem(key, JSON.stringify(t))
  window.dispatchEvent(new Event('team-change'))
}
export function useTeam() {
  const [team, set] = useState(readAdminTeam),
    [now, time] = useState(Date.now)
  useEffect(() => {
    const sync = () => {
      set(readAdminTeam())
      time(Date.now())
    }
    function tick() {
      const n = Date.now()
      if (!team.exit && !team.temp) return
      time(n)
      update('Hệ thống', (t) => {
        if (t.exit && t.exit.end <= n) {
          const id = t.exit.id
          delete t.exit
          return id + ' trở thành khách hàng sau 30 giây'
        }
        if (t.temp && t.temp.end <= n) {
          const id = t.temp.id
          delete t.temp
          return 'Hết hạn quản trị tạm thời · ' + id
        }
      })
    }
    const timer = setInterval(tick, 1000)
    window.addEventListener('team-change', sync)
    window.addEventListener('storage', sync)
    return () => {
      clearInterval(timer)
      window.removeEventListener('team-change', sync)
      window.removeEventListener('storage', sync)
    }
  }, [team.exit, team.temp])
  const role = (id: string) =>
    id === team.owner
      ? 'Admin chính'
      : team.temp?.id === id && now >= team.temp.start && now < team.temp.end
        ? 'Admin tạm thời'
        : team.managers.includes(id)
          ? 'Quản lý'
          : 'Khách hàng'
  return { team, now, role }
}
export function ExitChoice({
  id,
  end,
  count,
  now,
}: {
  now: number
  id: string
  end: number
  count: number
}) {
  async function finish(action: string) {
    if (action === 'Xóa' && !(await ask('Xóa tài khoản mô phỏng này khỏi danh sách?'))) return
    update(id, (t) => {
      if (t.exit?.id !== id || Date.now() >= end) return
      if (action === 'Quản lý') {
        if (t.managers.length >= 2) return
        t.managers.push(id)
      }
      if (action === 'Xóa') t.people = t.people.filter((p) => p.id !== id)
      delete t.exit
      return action + ' · ' + id
    })
  }
  return (
    <section className="admin-panel team">
      <h1>Đã chuyển quyền Admin chính</h1>
      <p>
        Bạn còn {Math.max(0, Math.ceil((end - now) / 1000))} giây để chọn vai trò. Hết giờ, tài
        khoản trở thành khách hàng.
      </p>
      {['Khách hàng', 'Quản lý', 'Xóa'].map((a) => (
        <button key={a} disabled={a === 'Quản lý' && count >= 2} onClick={() => finish(a)}>
          {a}
        </button>
      ))}
    </section>
  )
}
export function TeamPage({ actor }: { actor: string }) {
  const { team: t, role } = useTeam()
  const tabs = ['Nhân sự & phân quyền', 'Khách hàng', 'Lịch sử phân quyền']
  const [tab, select] = useState(tabs[0]),
    [search, find] = useState(''),
    [target, pick] = useState<AdminRow>(),
    [action, choose] = useState('')
  const [params, go] = useSearchParams()
  const [filter, setFilter] = useState('')
  const owner = actor === t.owner
  const person = (id?: string) => t.people.find((p) => p.id === id)
  const [issue, error] = useState('')
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const val = (k: string) => String(data.get(k) ?? '').trim()
    update(actor, (s) => {
      const id = target?.id ?? '',
        p = s.people.find((x) => x.id === id)
      const primary = s.owner === actor
      if (
        !primary &&
        !(
          s.managers.includes(actor) ||
          (s.temp?.id === actor && Date.now() >= s.temp.start && Date.now() < s.temp.end)
        )
      )
        return
      if (action === 'Thêm' || action === 'Sửa') {
        if (
          !val('name') ||
          s.people.some((x) => x.id !== id && x.email.toLowerCase() === val('email').toLowerCase())
        ) {
          error('Kiểm tra họ tên và email trùng.')
          return
        }
        if (action === 'Thêm') {
          s.people.unshift({
            id: crypto.randomUUID().slice(0, 8),
            name: val('name'),
            email: val('email'),
            status: 'Hoạt động',
            role: 'Khách hàng',
          })
          pick(undefined)
          select(tabs[1])
          return 'Thêm ' + val('name')
        }
      }
      if (!p || s.owner === id || s.exit?.id === id) return
      const reserved = s.temp?.id === id || s.managers.includes(id) || s.next === id
      if (['Sửa', 'Khóa', 'Mở khóa', 'Xóa'].includes(action)) {
        if (reserved) return
        if (action === 'Sửa') Object.assign(p, { name: val('name'), email: val('email') })
        else if (action === 'Xóa') s.people = s.people.filter((x) => x.id !== id)
        else p.status = action === 'Khóa' ? 'Tạm khóa' : 'Hoạt động'
      } else {
        if (!primary || p.status !== 'Hoạt động') return
        if (action === 'Bổ nhiệm quản lý' && !reserved && s.managers.length < 2) s.managers.push(id)
        else if (action === 'Thu hồi quản lý') s.managers = s.managers.filter((x) => x !== id)
        else if (action === 'Admin tạm thời' && !s.temp && s.next !== id) {
          const start = Date.parse(val('start')),
            end = Date.parse(val('end'))
          if (!(end > Math.max(start, Date.now()))) {
            error('Thời điểm kết thúc phải sau hiện tại và thời điểm bắt đầu.')
            return
          }
          s.temp = { id, start, end }
        } else if (action === 'Thu hồi tạm thời' && s.temp?.id === id) delete s.temp
        else if (action === 'Chọn kế nhiệm' && !s.next) s.next = id
        else if (action === 'Hủy kế nhiệm' && s.next === id) delete s.next
        else if (
          (action === 'Chuyển ngay' || (action === 'Xác nhận từ nhiệm' && s.next === id)) &&
          !s.exit
        ) {
          if (action === 'Chuyển ngay') s.exit = { id: actor, end: Date.now() + 30000 }
          s.owner = id
          s.managers = s.managers.filter((x) => x !== id)
          delete s.next
          if (s.temp?.id === id) delete s.temp
        } else return
      }
      pick(undefined)
      return action + ' · ' + p.name + ' (' + id + ')'
    })
  }
  function button(a: string, p: AdminRow) {
    return (
      <button
        key={a}
        onClick={() => {
          error('')
          pick(p)
          choose(a)
        }}
      >
        {a}
      </button>
    )
  }
  const profile = person(params.get('ho-so') || '')
  if (profile)
    return (
      <div className="team">
        <div className="admin-page-heading">
          <h1>Hồ sơ</h1>
          <button onClick={() => go({})}>Danh sách tài khoản</button>
        </div>
        <div className="profile-grid">
          <section className="admin-panel">
            <span className="initial">{profile.name.split(' ').at(-1)?.[0]}</span>
            <h2>{profile.name}</h2>
            <p>{role(profile.id)}</p>
            <p>{profile.email}</p>
            <p>{profile.status}</p>
            {profile.phone && <p>{profile.phone}</p>}
            {profile.id === actor && <PersonalSettings key={actor} person={profile} />}
          </section>
          <section className="admin-panel">
            <h2>Hoạt động gần đây</h2>
            {owner ? (
              t.logs.filter((l) => l.includes(profile.id)).map((l, i) => <p key={i}>{l}</p>)
            ) : (
              <p>Chỉ Admin chính được xem nhật ký.</p>
            )}
            {owner && !t.logs.some((l) => l.includes(profile.id)) && (
              <p>Chưa có hoạt động được ghi nhận.</p>
            )}
          </section>
        </div>
      </div>
    )
  return (
    <div className="team">
      <div className="admin-page-heading">
        <h1>Tài khoản</h1>
        {button('Thêm', { id: '' })}
      </div>
      <section className="admin-panel current-account">
        <div>
          <small>Tài khoản hiện tại</small>
          <h2>{person(actor)?.name}</h2>
          <p>
            {role(actor)} · {person(actor)?.email}
          </p>
        </div>
        <button onClick={() => go({ 'ho-so': actor })}>Quản lý hồ sơ</button>
      </section>
      <div className="staff">
        {(
          [
            [ShieldCheck, 'Admin chính', person(t.owner)?.name],
            [Clock, 'Admin tạm thời', person(t.temp?.id)?.name ?? 'Chưa bổ nhiệm'],
            [
              Users,
              'Quản lý · ' + t.managers.length + '/2',
              t.managers.map((id) => person(id)?.name).join(', ') || 'Còn 2 vị trí',
            ],
          ] as const
        ).map(([Icon, title, name]) => (
          <section className="admin-panel" key={String(title)}>
            {typeof Icon !== 'string' && Icon && <Icon />}
            <p>{String(title)}</p>
            <strong>{String(name)}</strong>
          </section>
        ))}
      </div>
      {t.temp && (
        <p>
          Ủy quyền · {stamp(t.temp.start)} → {stamp(t.temp.end)}
        </p>
      )}
      {t.next && (
        <p>Người kế nhiệm · {person(t.next)?.name} — chờ Admin chính xác nhận từ nhiệm.</p>
      )}
      <Tabs options={owner ? tabs : tabs.slice(0, 2)} value={tab} onChange={select} />
      <section className="admin-panel">
        {tab === tabs[2] && owner ? (
          <>{t.logs.length ? t.logs.map((l, i) => <p key={i}>{l}</p>) : 'Chưa có thay đổi.'}</>
        ) : (
          <>
            <div className="linebar">
              <strong>{t.people.length} tài khoản</strong>
              <span className="grow" />
              <select
                aria-label="Lọc vai trò"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Tất cả vai trò</option>
                {[...new Set(t.people.map((p) => role(p.id)))].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <input
                placeholder="Tìm tên hoặc email"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
            </div>
            <DataTable headers={['Tài khoản', 'Vai trò', 'Trạng thái tài khoản', 'Bổ nhiệm']}>
              {t.people
                .filter(
                  (p) =>
                    (tab !== tabs[1] || role(p.id) === 'Khách hàng') &&
                    (!filter || role(p.id) === filter) &&
                    (p.name + p.email).toLowerCase().includes(search.toLowerCase()),
                )
                .map((p) => {
                  const id = p.id,
                    m = t.managers.includes(id),
                    tmp = t.temp?.id === id,
                    next = t.next === id
                  return (
                    <tr key={id}>
                      <td>
                        <button className="cell-name" onClick={() => go({ 'ho-so': p.id })}>
                          <span className="initial">{p.name.split(' ').at(-1)?.[0]}</span>
                          <span>
                            {p.name}
                            <small>{p.email}</small>
                          </span>
                        </button>
                      </td>
                      <td>{role(id)}</td>
                      <td>
                        {id === t.owner || id === t.exit?.id || m || tmp || next ? (
                          <span
                            className="state-chip"
                            data-tone={p.status === 'Hoạt động' ? 'green' : 'red'}
                          >
                            {p.status}
                          </span>
                        ) : (
                          <select
                            data-account-state={p.status}
                            aria-label={'Trạng thái tài khoản ' + p.name}
                            value=""
                            onChange={(e) => {
                              error('')
                              pick(p)
                              choose(e.target.value)
                            }}
                          >
                            <option value="" disabled>
                              {p.status}
                            </option>
                            <option>Sửa</option>
                            <option>{p.status === 'Hoạt động' ? 'Khóa' : 'Mở khóa'}</option>
                            <option>Xóa</option>
                          </select>
                        )}
                      </td>
                      <td>
                        {id === t.owner ? (
                          'Được bảo vệ'
                        ) : id === t.exit?.id ? (
                          'Đang chuyển quyền'
                        ) : !owner || p.status !== 'Hoạt động' ? (
                          '—'
                        ) : (
                          <select
                            className="appoint"
                            aria-label={'Bổ nhiệm ' + p.name}
                            value=""
                            onChange={(e) => {
                              error('')
                              pick(p)
                              choose(e.target.value)
                            }}
                          >
                            <option disabled value="">
                              {next ? 'Kế nhiệm' : tmp || m ? 'Quản lý quyền' : 'Bổ nhiệm'}
                            </option>
                            {tmp ? (
                              <option>Thu hồi tạm thời</option>
                            ) : (
                              !next && <option disabled={!!t.temp}>Admin tạm thời</option>
                            )}
                            {!tmp &&
                              !next &&
                              (m ? (
                                <option>Thu hồi quản lý</option>
                              ) : (
                                <option disabled={t.managers.length >= 2}>Bổ nhiệm quản lý</option>
                              ))}
                            {next ? (
                              <>
                                <option>Hủy kế nhiệm</option>
                                {!t.exit && <option>Xác nhận từ nhiệm</option>}
                              </>
                            ) : (
                              !t.next && <option>Chọn kế nhiệm</option>
                            )}
                            {!t.exit && <option>Chuyển ngay</option>}
                          </select>
                        )}
                      </td>
                    </tr>
                  )
                })}
            </DataTable>
          </>
        )}
      </section>
      {target && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal()
          }}
          onCancel={() => pick(undefined)}
        >
          <form onSubmit={save} onInput={() => error('')}>
            {issue && (
              <p role="alert" className="form-issue">
                {issue}
              </p>
            )}
            <h2>
              {action} · {target.name || 'Tài khoản'}
            </h2>
            {['Thêm', 'Sửa'].includes(action) && (
              <>
                <label>
                  Họ tên
                  <input name="name" required defaultValue={target.name} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" required defaultValue={target.email} />
                </label>
              </>
            )}
            {action === 'Admin tạm thời' && (
              <>
                <label>
                  Bắt đầu
                  <input
                    required
                    name="start"
                    type="datetime-local"
                    defaultValue={new Date(
                      new Date().getTime() - new Date().getTimezoneOffset() * 60000,
                    )
                      .toISOString()
                      .slice(0, 16)}
                  />
                </label>
                <label>
                  Kết thúc
                  <input required name="end" type="datetime-local" />
                </label>
                <p>Không thể thay đổi nhân sự quản trị. Hết hạn tự động trở về vai trò cũ.</p>
              </>
            )}
            {action === 'Chuyển ngay' && (
              <p>
                Bạn mất quyền ngay và có 30 giây để chọn vai trò khác hoặc xóa tài khoản mô phỏng.
                Mặc định là khách hàng. Lựa chọn kế nhiệm cũ sẽ bị hủy.
              </p>
            )}
            {action === 'Xác nhận từ nhiệm' && (
              <p>Bạn sẽ trở thành khách hàng ngay khi xác nhận.</p>
            )}
            <button type="button" onClick={() => pick(undefined)}>
              Hủy
            </button>
            <button type="submit">Xác nhận</button>
          </form>
        </dialog>
      )}
    </div>
  )
}

function PersonalSettings({ person }: { person: AdminRow }) {
  const [mode, setMode] = useState(''),
    [message, notify] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget),
      field = (name: string) => String(data.get(name) || '')
    try {
      if (mode === 'password') {
        if (field('new') !== field('confirm')) throw Error('Mật khẩu xác nhận chưa khớp.')
        if (!(await verifyAdminPassword(person.id, field('old'))))
          throw Error('Mật khẩu hiện tại chưa đúng.')
        await storeAdminPassword(person.id, field('new'))
      } else {
        const name = field('name').trim(),
          email = field('email').trim().toLowerCase()
        if (!name) throw Error('Vui lòng nhập họ tên.')
        update(person.id, (t) => {
          if (t.people.some((p) => p.id !== person.id && p.email.toLowerCase() === email))
            throw Error('Email đã được sử dụng.')
          const record = t.people.find((p) => p.id === person.id)
          if (!record) throw Error('Không tìm thấy tài khoản.')
          Object.assign(record, { name, email, phone: field('phone').trim() })
          return 'Cập nhật hồ sơ cá nhân'
        })
      }
      setMode('')
      notify('Đã lưu thay đổi.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Chưa lưu được thay đổi.')
    }
  }
  return (
    <div className="personal-settings">
      <div>
        {[
          ['profile', 'Chỉnh sửa thông tin'],
          ['password', 'Đổi mật khẩu'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              setMode(id)
              notify('')
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {mode && (
        <form className="stack-form" key={mode} onSubmit={submit}>
          {(mode === 'profile'
            ? [
                ['name', 'Họ tên', 'text'],
                ['email', 'Email', 'email'],
                ['phone', 'Số điện thoại', 'tel'],
              ]
            : [
                ['old', 'Mật khẩu hiện tại', 'password'],
                ['new', 'Mật khẩu mới', 'password'],
                ['confirm', 'Xác nhận mật khẩu mới', 'password'],
              ]
          ).map(([key, label, type]) => (
            <label key={key}>
              {label}
              <input
                name={key}
                type={type}
                minLength={key === 'new' ? 8 : undefined}
                required={key !== 'phone'}
                defaultValue={mode === 'profile' ? person[key] : ''}
              />
            </label>
          ))}
          <div>
            <button type="button" onClick={() => setMode('')}>
              Hủy
            </button>
            <button>Lưu thay đổi</button>
          </div>
        </form>
      )}
      <p role="status">{message}</p>
    </div>
  )
}

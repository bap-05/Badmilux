import { TeamSecurity } from './TeamSecurity'
import { createContext, useContext, type ReactNode, useCallback } from 'react'
import { teamRequest } from '../services/auth'
import { useShop } from '../stores/shop'
import { AdminProfile, Avatar } from './AdminProfile'
import { useSearchParams } from 'react-router-dom'
import { useState, useEffect, type FormEvent } from 'react'
import { type AdminRow } from '../mocks/admin'
import { DataTable, Tabs } from '../components/ui'
import { ShieldCheck, Clock, Users } from 'lucide-react'

type Team = {
  people: AdminRow[]
  owner: string
  managers: string[]
  temp?: { id: string; start: number; end: number }
  next?: string
  actor: string
  hasPassword: boolean
  logs: { time: number; actor: string; target: string; text: string }[]
}

const stamp = (n: number) => new Date(n).toLocaleString('vi-VN')
const logText = (l: Team['logs'][number]) => stamp(l.time) + ' · ' + l.text
const empty: Team = { people: [], managers: [], owner: '', actor: '', hasPassword: false, logs: [] }
const Context = createContext({ data: empty, reload: async () => {}, failure: '' })
export function TeamProvider({ children }: { children: ReactNode }) {
  const [data, set] = useState(empty)
  const [failure, fail] = useState('')
  const reload = useCallback(async () => {
    try {
      const result: Team = await teamRequest()
      if (result.actor !== useShop.getState().userId) return
      set(result)
      fail('')
      const p = result.people.find((x) => x.id === result.actor)
      if (p)
        useShop.setState({
          profile: {
            name: p.name,
            email: p.email,
            phone: p.phone || '',
            avatar: p.avatar || undefined,
          },
        })
    } catch (e) {
      fail((e as Error).message)
      set(empty)
    }
  }, [])
  useEffect(() => {
    const initial = setTimeout(() => void reload(), 0)
    const timer = setInterval(() => void reload(), 60000)
    window.addEventListener('focus', reload)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
      window.removeEventListener('focus', reload)
    }
  }, [reload])
  return <Context.Provider value={{ data, reload, failure }}>{children}</Context.Provider>
}
export function useTeam() {
  const { data, reload, failure } = useContext(Context)
  const [now, time] = useState(Date.now)
  useEffect(() => {
    if (!data.temp) return
    const first = setTimeout(() => time(Date.now()), 0)
    const timer = setInterval(() => time(Date.now()), 1000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [data.temp])
  const team = {
    ...data,
    temp: data.temp && data.temp.end > now ? data.temp : undefined,
    logs: data.logs.map(logText),
  }
  const role = (id: string) =>
    id === team.owner
      ? 'Admin chính'
      : team.temp?.id === id && team.temp.start <= now
        ? 'Admin tạm thời'
        : team.managers.includes(id)
          ? 'Quản lý'
          : 'Khách hàng'
  return { team, role, reload, failure, history: data.logs }
}
type Page = { people: AdminRow[]; total: number; page: number; pages: number }
export function usePeople(query: string, refresh?: unknown) {
  const [result, setResult] = useState<{ key: string; data?: Page; error?: string }>()
  useEffect(() => {
    if (!query) return
    let current = true
    const timer = setTimeout(
      async () => {
        try {
          const data: Page = await teamRequest('people?' + query)
          if (current) setResult({ key: query, data })
        } catch (err) {
          if (current) setResult({ key: query, error: (err as Error).message })
        }
      },
      new URLSearchParams(query).get('q') ? 250 : 0,
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [query, refresh])
  return result?.key === query ? result : undefined
}

export function TeamPage() {
  const { team: t, role, reload, failure, history } = useTeam()
  const actor = t.actor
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

  const [busy, setBusy] = useState(false)
  const [status, filterStatus] = useState('')
  const [page, setPage] = useState(1)
  const profileId = params.get('ho-so')
  const query = profileId
    ? 'profile=' + encodeURIComponent(profileId)
    : tab === tabs[2]
      ? ''
      : new URLSearchParams({
          page: String(page),
          q: search.trim(),
          role: tab === tabs[1] ? 'KHACH' : filter,
          status,
        }).toString()
  const result = usePeople(actor ? query : '', history)
  const list = result?.data
  const current = list?.page ?? page
  const pages = list?.pages ?? 1
  const first = Math.max(1, Math.min(current - 2, pages - 4))
  if (!actor)
    return (
      <section className="admin-panel">
        {failure || 'Đang tải tài khoản…'}
        {failure && <button onClick={reload}>Thử lại</button>}
      </section>
    )
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!target || busy) return
    const fields = new FormData(e.currentTarget)
    setBusy(true)
    try {
      const body: Record<string, string> = { action }
      for (const key of ['start', 'end'])
        if (fields.get(key)) body[key] = new Date(String(fields.get(key))).toISOString()
      await teamRequest('people/' + target.id, body)
      pick(undefined)
      await reload()
    } catch (e) {
      error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const profile = profileId && (person(profileId) || list?.people[0])
  if (profileId && !profile)
    return (
      <section className="admin-panel">
        <button onClick={() => go({})}>Danh sách tài khoản</button>
        <p>{result?.error || (list ? 'Không tìm thấy tài khoản.' : 'Đang tải hồ sơ…')}</p>
      </section>
    )
  if (profile)
    return (
      <div className="team">
        <div className="admin-page-heading">
          <h1>Hồ sơ</h1>
          <button onClick={() => go({})}>Danh sách tài khoản</button>
        </div>
        <AdminProfile
          person={profile}
          role={role(profile.id)}
          editable={profile.id === actor}
          hasPassword={t.hasPassword}
          reload={reload}
          logs={
            owner || profile.id === actor
              ? history
                  .filter((l) => l.actor === profile.id || l.target === profile.id)
                  .map(logText)
              : undefined
          }
        />
      </div>
    )
  return (
    <div className="team">
      <div className="admin-page-heading">
        <h1>Tài khoản</h1>
        {owner && <TeamSecurity mode="invite" />}
      </div>
      <section className="admin-panel current-account">
        <span className="initial">
          <Avatar person={person(actor)} />
        </span>
        <div style={{ flex: 1 }}>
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
        <section className="linebar admin-panel">
          <strong>Người kế nhiệm · {person(t.next)?.name}</strong>
          <span className="grow" />
          {owner && (
            <TeamSecurity
              key={t.next}
              mode="transfer"
              target={t.next}
              recipient={person(t.next)?.name}
            />
          )}
        </section>
      )}
      <Tabs
        options={owner ? tabs : tabs.slice(0, 2)}
        value={tab}
        onChange={(value) => {
          select(value)
          setPage(1)
          setFilter('')
        }}
      />
      <section className="admin-panel">
        {tab === tabs[2] && owner ? (
          <>{t.logs.length ? t.logs.map((l, i) => <p key={i}>{l}</p>) : 'Chưa có thay đổi.'}</>
        ) : (
          <>
            <div className="linebar">
              <strong>{list ? list.total + ' tài khoản' : 'Tài khoản'}</strong>
              <span className="grow" />
              <select
                aria-label="Lọc vai trò"
                disabled={tab === tabs[1]}
                value={tab === tabs[1] ? 'KHACH' : filter}
                onChange={(e) => {
                  setPage(1)
                  setFilter(e.target.value)
                }}
              >
                <option value="">Tất cả vai trò</option>
                <option value="ADMIN">Admin chính</option>
                <option value="ADMIN_TAM_THOI">Admin tạm thời</option>
                <option value="QUAN_LY">Quản lý</option>
                <option value="KHACH">Khách hàng</option>
              </select>
              <select
                aria-label="Lọc trạng thái"
                value={status}
                onChange={(e) => {
                  setPage(1)
                  filterStatus(e.target.value)
                }}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="HOAT_DONG">Hoạt động</option>
                <option value="KHOA">Tạm khóa</option>
              </select>
              <input
                placeholder="Tìm tên hoặc email"
                value={search}
                maxLength={254}
                onChange={(e) => {
                  setPage(1)
                  find(e.target.value)
                }}
              />
            </div>
            <DataTable headers={['Tài khoản', 'Vai trò', 'Trạng thái tài khoản', 'Bổ nhiệm']}>
              {list?.people.map((p) => {
                const id = p.id,
                  m = t.managers.includes(id),
                  tmp = t.temp?.id === id,
                  next = t.next === id
                return (
                  <tr key={id}>
                    <td>
                      <button className="cell-name" onClick={() => go({ 'ho-so': p.id })}>
                        <span className="initial">
                          <Avatar person={p} />
                        </span>
                        <span>
                          {p.name}
                          <small>{p.email}</small>
                        </span>
                      </button>
                    </td>
                    <td>{role(id)}</td>
                    <td>
                      {id === t.owner || m || tmp || next ? (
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

                          <option>{p.status === 'Hoạt động' ? 'Khóa' : 'Mở khóa'}</option>
                          {owner && <option>Xóa</option>}
                        </select>
                      )}
                    </td>
                    <td>
                      {id === t.owner ? (
                        'Được bảo vệ'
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
                            </>
                          ) : (
                            !tmp && !t.next && <option>Chọn kế nhiệm</option>
                          )}
                        </select>
                      )}
                    </td>
                  </tr>
                )
              })}
            </DataTable>
            {!list && <p role="status">{result?.error || 'Đang tải tài khoản…'}</p>}
            {list && !list.total && <p>Không tìm thấy tài khoản phù hợp.</p>}
            {list && pages > 1 && (
              <div className="linebar" style={{ marginTop: 16, flexWrap: 'wrap' }}>
                <small aria-live="polite">
                  {(current - 1) * 10 + 1}–{(current - 1) * 10 + list.people.length} / {list.total}{' '}
                  tài khoản
                </small>
                <span className="grow" />
                <nav className="pagination" aria-label="Phân trang tài khoản">
                  <button
                    className="icon-btn"
                    aria-label="Trang trước"
                    disabled={current === 1}
                    onClick={() => setPage(current - 1)}
                  >
                    ‹
                  </button>
                  {Array.from({ length: Math.min(5, pages) }, (_, i) => first + i).map((n) => (
                    <button
                      key={n}
                      className={'icon-btn ' + (current === n ? 'selected' : '')}
                      aria-current={current === n ? 'page' : undefined}
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    className="icon-btn"
                    aria-label="Trang sau"
                    disabled={current === pages}
                    onClick={() => setPage(current + 1)}
                  >
                    ›
                  </button>
                </nav>
              </div>
            )}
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
            {action === 'Xóa' && (
              <p>
                Tài khoản sẽ bị xóa mềm và đăng xuất trên mọi thiết bị. Lịch sử đơn hàng được giữ
                lại.
              </p>
            )}
            {action === 'Khóa' && <p>Tất cả phiên đăng nhập của khách hàng sẽ bị thu hồi.</p>}
            {action === 'Chọn kế nhiệm' && (
              <p>Chỉ ghi nhận người kế nhiệm. Quyền hiện tại không thay đổi.</p>
            )}
            <button type="button" onClick={() => pick(undefined)}>
              Hủy
            </button>
            <button disabled={busy} type="submit">
              Xác nhận
            </button>
          </form>
        </dialog>
      )}
    </div>
  )
}

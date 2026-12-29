import { TeamSecurity } from './TeamSecurity'
import { useState, type FormEvent } from 'react'
import {
  Activity,
  ArrowRight,
  Camera,
  Clock3,
  ImagePlus,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import type { AdminRow } from '../mocks/admin'
import { teamRequest } from '../services/auth'
import { ask } from '../components/feedback'
import { notify } from '../components/feedback'
import { imageFile } from './adminData'
import './AdminProfile.css'

type Draft = { name: string; email: string; phone: string; avatar: string }
type Props = {
  person: AdminRow
  role: string
  editable: boolean
  logs?: string[]
  hasPassword: boolean
  reload: () => Promise<void>
}
type Mode = 'profile' | 'password'

export function Avatar({ person }: { person?: AdminRow | Draft }) {
  return person?.avatar ? (
    <img className="staff-photo" src={person.avatar} alt="Ảnh đại diện" />
  ) : (
    <>{person?.name.trim().split(' ').at(-1)?.[0] || 'A'}</>
  )
}

export function AdminProfile(props: Props) {
  const { person, role, editable, logs } = props
  const [mode, open] = useState<Mode | null>(null)
  const [limit, show] = useState(6)
  return (
    <div className="staff-profile">
      <section className="admin-panel staff-card">
        <div className="staff-cover" />
        <div className="staff-portrait">
          <Avatar person={person} />
          {editable && (
            <button aria-label="Đổi ảnh đại diện" onClick={() => open('profile')}>
              <Camera size={17} />
            </button>
          )}
        </div>
        <h2>{person.name}</h2>
        <span className="staff-role">
          <ShieldCheck size={15} />
          {role}
        </span>
        <dl>
          <div>
            <dt>
              <Mail />
              Email
            </dt>
            <dd>{person.email}</dd>
          </div>
          <div>
            <dt>
              <Phone />
              Điện thoại
            </dt>
            <dd>{person.phone || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt>
              <Activity />
              Trạng thái
            </dt>
            <dd className={person.status === 'Hoạt động' ? 'active-state' : ''}>{person.status}</dd>
          </div>
        </dl>
        {editable && (
          <div className="staff-actions">
            <TeamSecurity mode="email" recipient={person.email} />
            <button className="positive" onClick={() => open('profile')}>
              <Pencil />
              Chỉnh sửa thông tin
            </button>
            {props.hasPassword && (
              <button onClick={() => open('password')}>
                <KeyRound />
                Đổi mật khẩu
              </button>
            )}
            <button
              onClick={async () => {
                if (!(await ask('Đăng xuất tài khoản này trên tất cả thiết bị khác?'))) return
                try {
                  await teamRequest('logout-others', {})
                  await props.reload()
                  notify('Đã đăng xuất các thiết bị khác.')
                } catch (e) {
                  notify((e as Error).message)
                }
              }}
            >
              Thoát các thiết bị khác
            </button>
          </div>
        )}
      </section>
      <section className="admin-panel staff-history">
        <h2>
          <Clock3 size={19} />
          Hoạt động gần đây
        </h2>
        {!logs ? (
          <p>Chỉ Admin chính được xem nhật ký.</p>
        ) : !logs.length ? (
          <p>Chưa có hoạt động được ghi nhận.</p>
        ) : (
          <ol>
            {logs.slice(0, limit).map((log, i) => {
              const [date, actor, ...description] = log.split(' · ')
              return (
                <li key={i}>
                  <strong>{description.join(' · ') || log}</strong>
                  <small>
                    {date} · {actor}
                  </small>
                </li>
              )
            })}
          </ol>
        )}
        {logs && logs.length > limit && <button onClick={() => show(limit + 6)}>Xem thêm</button>}
      </section>
      {editable && mode && <ProfileDialog {...props} mode={mode} close={() => open(null)} />}
    </div>
  )
}

function ProfileDialog({ person, mode, close, reload }: Props & { mode: Mode; close: () => void }) {
  const [busy, setBusy] = useState(false)
  const [issue, error] = useState('')
  const [avatar, setAvatar] = useState(person.avatar || '')
  const [review, confirm] = useState(false)
  const password = mode === 'password'
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const val = (key: string) => String(data.get(key) || '')
    if (password && val('new') !== val('confirm')) return error('Mật khẩu xác nhận không khớp.')
    if (!review) {
      confirm(true)
      return
    }
    setBusy(true)
    try {
      if (password) await teamRequest('password', { old: val('old'), new: val('new') })
      else
        await teamRequest('profile', {
          name: val('name'),
          phone: val('phone').trim(),
          ...(avatar !== (person.avatar || '') ? { avatar } : {}),
        })
      await reload()
      close()
      notify('Đã lưu thay đổi.')
    } catch (e) {
      error((e as Error).message)
      confirm(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      className="staff-modal"
      ref={(el) => {
        if (el && !el.open) el.showModal()
      }}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="staff-title">
        <h2>{password ? 'Đổi mật khẩu' : 'Chỉnh sửa thông tin'}</h2>
        <button disabled={busy} onClick={close} aria-label="Đóng">
          <X />
        </button>
      </div>
      <form onSubmit={save} onInput={() => error('')}>
        {password ? (
          ['old', 'new', 'confirm'].map((k, i) => (
            <label key={k}>
              {['Mật khẩu hiện tại', 'Mật khẩu mới', 'Nhập lại mật khẩu'][i]}
              <input
                name={k}
                type="password"
                required
                minLength={i ? 8 : 1}
                maxLength={256}
                readOnly={review}
                autoComplete={i ? 'new-password' : 'current-password'}
              />
            </label>
          ))
        ) : (
          <>
            <div className="staff-actions">
              <TeamSecurity mode="email" recipient={person.email} />
              <span className="initial">
                <Avatar person={{ ...person, avatar }} />
              </span>
              {!review && (
                <>
                  <label>
                    <ImagePlus size={16} /> Chọn ảnh
                    <input
                      hidden
                      disabled={busy}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        const file = e.currentTarget.files?.[0]
                        if (!file) return
                        setBusy(true)
                        try {
                          setAvatar(await imageFile(file))
                        } catch {
                          error('Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.')
                        } finally {
                          setBusy(false)
                        }
                      }}
                    />
                  </label>
                  {avatar && (
                    <button disabled={busy} type="button" onClick={() => setAvatar('')}>
                      <Trash2 size={16} /> Gỡ ảnh
                    </button>
                  )}
                </>
              )}
            </div>
            <label>
              Họ tên
              <input
                name="name"
                readOnly={review}
                defaultValue={person.name}
                required
                maxLength={150}
              />
            </label>
            <label>
              Email
              <input readOnly value={person.email} />
            </label>
            <label>
              Số điện thoại
              <input
                name="phone"
                readOnly={review}
                type="tel"
                defaultValue={person.phone}
                pattern="[+]?[0-9]{9,15}"
                title="Nhập 9 đến 15 chữ số, có thể bắt đầu bằng dấu +"
              />
            </label>
          </>
        )}
        {review && (
          <strong>
            {password
              ? 'Đổi mật khẩu và đăng xuất các thiết bị khác?'
              : 'Xác nhận lưu thông tin trên?'}
          </strong>
        )}
        {issue && (
          <p className="form-issue" role="alert">
            {issue}
          </p>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={() => (review ? confirm(false) : close())}>
            {review ? 'Quay lại' : 'Hủy'}
          </button>
          <button className="positive" type="submit" disabled={busy}>
            {review ? 'Xác nhận lưu' : 'Lưu thay đổi'}
            <ArrowRight />
          </button>
        </footer>
      </form>
    </dialog>
  )
}

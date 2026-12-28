import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Activity,
  ArrowRight,
  Camera,
  Check,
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
import { verifyAdminPassword, storeAdminPassword } from '../mocks/adminPassword'
import { notify } from '../components/feedback'
import { imageFile } from './adminData'
import './AdminProfile.css'

type Draft = { name: string; email: string; phone: string; avatar: string }
type Props = {
  person: AdminRow
  role: string
  editable: boolean
  logs?: string[]
  save: (draft: Draft) => void
  emailTaken: (email: string) => boolean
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
            <button className="positive" onClick={() => open('profile')}>
              <Pencil />
              Chỉnh sửa thông tin
            </button>
            <button onClick={() => open('password')}>
              <KeyRound />
              Đổi mật khẩu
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

function demoCodes() {
  const random = () => String(100000 + Math.floor(Math.random() * 900000))
  const old = random()
  let next = random()
  while (next === old) next = random()
  return { old, next, created: Date.now() }
}

function EmailCheck({
  oldEmail,
  newEmail,
  complete,
  back,
}: {
  oldEmail: string
  newEmail: string
  complete: () => void
  back: () => void
}) {
  const [codes, setCodes] = useState(demoCodes)
  const [now, setNow] = useState(Date.now)
  const [issue, error] = useState('')
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const elapsed = Math.floor((now - codes.created) / 1000)
  const left = Math.max(0, 300 - elapsed)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    if (Date.now() - codes.created >= 300000) return error('Mã đã hết hạn. Vui lòng gửi lại mã.')
    if (data.get('old') !== codes.old || data.get('next') !== codes.next)
      return error('Mã chưa đúng. Hãy kiểm tra mã của từng địa chỉ.')
    complete()
  }
  return (
    <form key={codes.created} onSubmit={submit}>
      <p className="staff-note">
        Mô phỏng trên trình duyệt. Không có thư thật được gửi đi. Nhập đúng cả hai mã để lưu hồ sơ.
      </p>
      {(['old', 'next'] as const).map((k) => (
        <div className="staff-code" key={k}>
          <label htmlFor={'otp-' + k}>
            {k === 'old' ? 'Email hiện tại' : 'Email mới'}
            <strong>{k === 'old' ? oldEmail : newEmail}</strong>
          </label>
          <div>
            <input
              id={'otp-' + k}
              name={k}
              required
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="6 chữ số"
              onChange={() => error('')}
            />
            <span>
              Mã demo <b>{codes[k]}</b>
            </span>
          </div>
        </div>
      ))}
      <div className="staff-resend">
        <span>
          {left
            ? 'Còn ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
            : 'Mã đã hết hạn'}
        </span>
        <button
          type="button"
          disabled={elapsed < 60}
          onClick={() => {
            setCodes(demoCodes())
            setNow(Date.now())
            error('')
          }}
        >
          Gửi lại mã{elapsed < 60 ? ' (' + (60 - elapsed) + 's)' : ''}
        </button>
      </div>
      {issue && (
        <p role="alert" className="form-issue">
          {issue}
        </p>
      )}
      <footer>
        <button type="button" onClick={back}>
          Quay lại
        </button>
        <button className="positive" disabled={!left}>
          <Check />
          Xác nhận và lưu
        </button>
      </footer>
    </form>
  )
}

function ProfileDialog({
  person,
  mode,
  close,
  save,
  emailTaken,
}: Props & { mode: Mode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [initial] = useState<Draft>({
    name: person.name,
    email: person.email,
    phone: person.phone || '',
    avatar: person.avatar || '',
  })
  const [draft, set] = useState(initial)
  const [step, go] = useState<'edit' | 'review' | 'otp'>('edit')
  const [issue, error] = useState('')
  const [busy, wait] = useState(false)
  const password = mode === 'password'
  const changedMail = initial.email.toLowerCase() !== draft.email.trim().toLowerCase()
  const fields = ['name', 'email', 'phone'] as const
  const labels = { name: 'Họ tên', email: 'Email', phone: 'Số điện thoại' }
  const [passwords, setPasswords] = useState({ old: '', next: '', confirm: '' })
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('form input:not([hidden]),footer .positive')?.focus()
  }, [step])
  function fail(e: unknown) {
    error(e instanceof Error ? e.message : 'Chưa lưu được thay đổi.')
  }
  function back() {
    error('')
    go('edit')
  }
  function finish() {
    try {
      if (changedMail && step !== 'otp') return
      if (emailTaken(draft.email)) throw Error('Email đã được sử dụng.')
      save(draft)
      close()
      notify('Đã cập nhật hồ sơ.')
    } catch (e) {
      fail(e)
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    error('')
    if (step === 'review') {
      if (!password) return changedMail ? go('otp') : finish()
      wait(true)
      try {
        await storeAdminPassword(person.id, passwords.next)
        close()
        notify('Đã đổi mật khẩu.')
      } catch (e) {
        fail(e)
      } finally {
        wait(false)
      }
      return
    }
    if (password) {
      const data = new FormData(e.currentTarget)
      const values = {
        old: String(data.get('old')),
        next: String(data.get('next')),
        confirm: String(data.get('confirm')),
      }
      if (values.next !== values.confirm) return error('Mật khẩu xác nhận chưa khớp.')
      if (values.next === values.old) return error('Mật khẩu mới phải khác mật khẩu hiện tại.')
      wait(true)
      try {
        if (!(await verifyAdminPassword(person.id, values.old)))
          return error('Mật khẩu hiện tại chưa đúng.')
        setPasswords(values)
        go('review')
      } catch (e) {
        fail(e)
      } finally {
        wait(false)
      }
      return
    }
    const clean = {
      ...draft,
      name: draft.name.trim(),
      email: changedMail ? draft.email.trim().toLowerCase() : initial.email,
      phone: draft.phone.trim(),
    }
    if (!clean.name) return error('Vui lòng nhập họ tên.')
    if (clean.phone && !/^\+?[0-9]{9,15}$/.test(clean.phone.replace(/[ ()-]/g, '')))
      return error('Số điện thoại cần có từ 9 đến 15 chữ số.')
    if (emailTaken(clean.email)) return error('Email đã được sử dụng.')
    if (fields.every((k) => initial[k] === clean[k]) && clean.avatar === initial.avatar)
      return error('Bạn chưa thay đổi thông tin nào.')
    set(clean)
    go('review')
  }
  return (
    <dialog
      className="staff-modal"
      ref={dialog}
      aria-labelledby="staff-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="staff-title">
        <h2 id="staff-title">
          {step === 'otp'
            ? 'Xác minh hai email'
            : step === 'review'
              ? 'Xác nhận thay đổi'
              : password
                ? 'Đổi mật khẩu'
                : 'Chỉnh sửa thông tin'}
        </h2>
        <button disabled={busy} aria-label="Đóng" onClick={close}>
          <X />
        </button>
      </div>
      {step === 'otp' ? (
        <EmailCheck oldEmail={initial.email} newEmail={draft.email} complete={finish} back={back} />
      ) : (
        <form key={step} onSubmit={submit} onInput={() => error('')}>
          {step === 'review' ? (
            password ? (
              <p>Bạn có muốn lưu mật khẩu mới cho tài khoản {person.email}?</p>
            ) : (
              <div className="staff-review">
                {draft.avatar !== initial.avatar && (
                  <div>
                    <span>Ảnh đại diện</span>
                    <strong>
                      {draft.avatar ? <img src={draft.avatar} alt="Ảnh mới" /> : 'Gỡ ảnh đại diện'}
                    </strong>
                  </div>
                )}
                {fields
                  .filter((k) => draft[k] !== initial[k])
                  .map((k) => (
                    <div key={k}>
                      <span>{labels[k]}</span>
                      <del>{initial[k] || 'Chưa cập nhật'}</del>
                      <strong>{draft[k] || 'Chưa cập nhật'}</strong>
                    </div>
                  ))}
                {changedMail && (
                  <p className="staff-note">
                    Bạn cần xác minh cả email hiện tại và email mới bằng hai mã OTP mô phỏng.
                  </p>
                )}
              </div>
            )
          ) : password ? (
            (['old', 'next', 'confirm'] as const).map((k, i) => (
              <label key={k}>
                {['Mật khẩu hiện tại', 'Mật khẩu mới', 'Xác nhận mật khẩu mới'][i]}
                <input
                  type="password"
                  name={k}
                  autoComplete={i ? 'new-password' : 'current-password'}
                  defaultValue={passwords[k]}
                  minLength={i ? 8 : undefined}
                  placeholder={i === 1 ? 'Ít nhất 8 ký tự' : ''}
                  required
                />
              </label>
            ))
          ) : (
            <>
              <div className="staff-upload">
                <span className="staff-portrait">
                  <Avatar person={draft} />
                </span>
                <div>
                  <input
                    ref={file}
                    hidden
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (!f) return
                      wait(true)
                      error('')
                      try {
                        const avatar = await imageFile(f)
                        set((old) => ({ ...old, avatar }))
                      } catch {
                        error('Ảnh không hợp lệ. Hãy chọn PNG, JPG hoặc WebP tối đa 5 MB.')
                      } finally {
                        wait(false)
                      }
                    }}
                  />
                  <button type="button" disabled={busy} onClick={() => file.current?.click()}>
                    <ImagePlus />
                    {busy ? 'Đang xử lý…' : 'Chọn ảnh'}
                  </button>
                  {draft.avatar && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => set({ ...draft, avatar: '' })}
                    >
                      <Trash2 />
                      Gỡ ảnh
                    </button>
                  )}
                  <small>JPG, PNG hoặc WebP · Tối đa 5 MB</small>
                </div>
              </div>
              {fields.map((k, i) => (
                <label key={k}>
                  {labels[k]}
                  <input
                    name={k}
                    type={['text', 'email', 'tel'][i]}
                    required={k !== 'phone'}
                    value={draft[k]}
                    maxLength={[150, 254, 20][i]}
                    onChange={(e) => set({ ...draft, [k]: e.target.value })}
                    placeholder={k === 'phone' ? 'Thêm số điện thoại' : ''}
                  />
                </label>
              ))}
            </>
          )}
          {issue && (
            <p className="form-issue" role="alert">
              {issue}
            </p>
          )}
          <footer>
            <button type="button" disabled={busy} onClick={step === 'edit' ? close : back}>
              {step === 'edit' ? 'Hủy' : 'Quay lại'}
            </button>
            <button type="submit" className="positive" disabled={busy}>
              {step === 'edit' ? 'Lưu thay đổi' : changedMail ? 'Xác minh email' : 'Xác nhận lưu'}
              <ArrowRight />
            </button>
          </footer>
        </form>
      )}
      {step === 'otp' && issue && (
        <p role="alert" className="form-issue">
          {issue}
        </p>
      )}
    </dialog>
  )
}

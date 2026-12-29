import { useState, useEffect } from 'react'
import { Mail, ShieldCheck, UserPlus, X } from 'lucide-react'
import { teamRequest } from '../services/auth'
import { ask, notify } from '../components/feedback'

type Props = { mode: 'email' | 'transfer' | 'invite'; recipient?: string; target?: string }
const labels = { email: 'Đổi email', transfer: 'Chuyển quyền Admin chính', invite: 'Mời tài khoản' }

export function TeamSecurity(props: Props) {
  const [open, setOpen] = useState(false)
  const Icon = props.mode === 'invite' ? UserPlus : props.mode === 'email' ? Mail : ShieldCheck
  return (
    <>
      <button
        type="button"
        className={props.mode === 'email' ? '' : 'positive'}
        onClick={() => setOpen(true)}
      >
        <Icon size={16} /> {labels[props.mode]}
      </button>
      {open && <SecurityDialog {...props} close={() => setOpen(false)} />}
    </>
  )
}

function SecurityDialog({ mode, recipient, target, close }: Props & { close: () => void }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ticket, setTicket] = useState('')
  const [remaining, setRemaining] = useState(0)
  const [version, setVersion] = useState(0)
  const transfer = mode === 'transfer'
  const invite = mode === 'invite'
  useEffect(() => {
    if (!remaining) return
    const timer = setTimeout(() => {
      if (ticket && remaining === 1) location.replace('/dang-nhap')
      else setRemaining(remaining - 1)
    }, 1000)
    return () => clearTimeout(timer)
  }, [remaining, ticket])
  async function submit(fields: Record<string, string>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await teamRequest(
        ticket ? 'exit' : transfer ? 'transfer/' + target : mode,
        ticket ? { ticket, ...fields } : transfer ? fields : { email, ...fields },
      )
      if (result.ticket) {
        setTicket(result.ticket)
        setRemaining(30)
      } else if (result.sent) {
        setSent(true)
        setRemaining(60)
        setVersion(version + 1)
      } else if (invite) {
        notify('Đã gửi lời mời vào Mailtrap Sandbox.')
        close()
      } else {
        location.replace('/dang-nhap')
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const cancel = () => {
    if (!busy) {
      if (ticket) location.replace('/dang-nhap')
      else close()
    }
  }
  return (
    <dialog
      className="staff-modal security-dialog"
      ref={(node) => {
        if (node && !node.open) node.showModal()
      }}
      aria-label={labels[mode]}
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
    >
      <div className="staff-title">
        <h2>{ticket ? 'Đã chuyển quyền' : labels[mode]}</h2>
        <button type="button" disabled={busy} aria-label="Đóng" onClick={cancel}>
          <X size={16} />
        </button>
      </div>
      {ticket ? (
        <div className="staff-review">
          <p>
            {recipient} đã là Admin chính. Bạn còn {remaining} giây để chọn vai trò. Nếu đóng cửa sổ
            hoặc hết giờ, bạn sẽ là khách hàng.
          </p>
          <button disabled={busy} onClick={() => submit({ choice: 'KHACH' })}>
            Giữ vai trò khách hàng
          </button>
          <button disabled={busy} onClick={() => submit({ choice: 'QUAN_LY' })}>
            Chuyển sang quản lý
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              if (await ask('Xóa tài khoản của bạn sau khi chuyển quyền?'))
                await submit({ choice: 'DA_XOA' })
            }}
          >
            Xóa tài khoản của tôi
          </button>
        </div>
      ) : (
        <form
          key={version}
          onSubmit={(e) => {
            e.preventDefault()
            void submit(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
          }}
        >
          <p>
            {invite
              ? 'Người nhận đặt mật khẩu qua liên kết có hiệu lực 24 giờ. Tài khoản mới có vai trò khách hàng.'
              : transfer
                ? 'Bạn sẽ trao quyền cho ' +
                  recipient +
                  '. Quyền Admin của bạn sẽ kết thúc ngay khi xác nhận.'
                : 'Email hiện tại · ' +
                  recipient +
                  '. Cần xác nhận cả hai địa chỉ. Sau khi đổi, bạn sẽ đăng nhập lại.'}
          </p>
          {!transfer && (
            <label>
              {invite ? 'Email nhận lời mời' : 'Email mới'}
              <input
                required
                type="email"
                maxLength={254}
                readOnly={sent}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {sent &&
            (transfer
              ? [['otp', 'OTP của Admin chính']]
              : [
                  ['old', 'OTP email hiện tại'],
                  ['new', 'OTP email mới'],
                ]
            ).map(([name, label]) => (
              <label key={name}>
                {label}
                <input
                  name={name}
                  required
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="Nhập 6 chữ số"
                />
              </label>
            ))}
          <small>
            Mailtrap Sandbox ·{' '}
            {sent ? 'Mã có hiệu lực 5 phút.' : 'Thư chỉ xuất hiện trong hộp thư thử nghiệm.'}
          </small>
          {sent && (
            <button type="button" disabled={busy || remaining > 0} onClick={() => submit({})}>
              Gửi lại mã {remaining > 0 ? '(' + remaining + 's)' : ''}
            </button>
          )}
          <footer>
            <button type="button" disabled={busy} onClick={cancel}>
              Hủy
            </button>
            <button className="positive" disabled={busy}>
              {busy
                ? 'Đang xử lý…'
                : invite
                  ? 'Gửi lời mời'
                  : sent
                    ? transfer
                      ? 'Xác nhận chuyển quyền'
                      : 'Xác nhận đổi email'
                    : 'Gửi mã OTP'}
            </button>
          </footer>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  )
}

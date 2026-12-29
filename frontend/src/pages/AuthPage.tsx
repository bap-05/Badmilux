import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, ArrowRight, Eye, EyeOff, LoaderCircle, ArrowLeft } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { Input } from '../components/ui'
import { athletes } from '../components/bannerConfig'
import { authService, pendingAuthFlow, type AuthMode, type AuthResult } from '../services/auth'
import { safeReturn } from '../routes/RequireSession'
import { useShop } from '../stores/shop'

const copy = {
  login: {
    title: 'Chào mừng trở lại.',
    text: 'Đăng nhập để tiếp tục cuộc chơi của bạn.',
    action: 'Đăng nhập',
  },
  register: {
    title: 'Gia nhập cuộc chơi.',
    text: 'Một tài khoản. Mọi lựa chọn dành riêng cho bạn.',
    action: 'Tạo tài khoản',
  },
  forgot: {
    title: 'Tìm lại kết nối.',
    text: 'Nhập email của tài khoản để bắt đầu khôi phục mật khẩu.',
    action: 'Tiếp tục',
  },
  otp: {
    title: 'Chỉ một bước nữa.',
    text: 'Nhập mã xác thực 6 chữ số để tiếp tục.',
    action: 'Xác nhận mã',
  },
}

const passwordRules = (value: string) => [
  { label: 'Ít nhất 8 ký tự', valid: Array.from(value).length >= 8 },
  { label: 'Không quá 128 ký tự', valid: Array.from(value).length <= 128 },
  { label: 'Có chữ hoa', valid: /\p{Lu}/u.test(value) },
  { label: 'Có chữ thường', valid: /\p{Ll}/u.test(value) },
  { label: 'Có ký tự đặc biệt (ví dụ: !, @, #)', valid: /[\p{P}\p{S}]/u.test(value) },
]

function PasswordField({ confirm = false, registration = false, onPasswordChange }: {
  confirm?: boolean
  registration?: boolean
  onPasswordChange?: (value: string) => void
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="auth-password">
      <Input
        label={confirm ? 'Nhập lại mật khẩu' : 'Mật khẩu'}
        name={confirm ? 'confirm' : 'password'}
        type={visible ? 'text' : 'password'}
        autoComplete={registration || confirm ? 'new-password' : 'current-password'}
        aria-describedby={registration && !confirm ? 'password-requirements' : undefined}
        onChange={registration && !confirm ? (event) => onPasswordChange?.(event.target.value) : undefined}
        placeholder="Tối thiểu 8 ký tự"
        required
      />
      <button
        type="button"
        aria-label={`${visible ? 'Ẩn' : 'Hiện'} ${confirm ? 'mật khẩu xác nhận' : 'mật khẩu'}`}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const location = useLocation()
  const [error, setError] = useState(() => {
    const result = new URLSearchParams(location.search).get('oauth')
    if (result === 'exists') return 'Email đã có tài khoản. Hãy đăng nhập bằng phương thức ban đầu.'
    if (result === 'email')
      return 'Chưa nhận được email. Hãy cấp quyền chia sẻ email hoặc đăng ký bằng email.'
    return result ? 'Đăng nhập chưa thành công. Vui lòng thử lại.' : ''
  })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(() => (location.state as { message?: string } | null)?.message ?? '')
  const [password, setPassword] = useState('')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const next = safeReturn(params.get('next'))
  const query = `?next=${encodeURIComponent(next)}`
  const isRegister = mode === 'register'
  const isReset = mode === 'otp' && pendingAuthFlow() === 'forgot'
  const needsNewPassword = isRegister || isReset
  const complete = (result: AuthResult) => {
    if (result.identity) {
      useShop.getState().signIn(true, result.identity)
      navigate(result.identity.role === 'admin' && next === '/tai-khoan' ? '/admin' : next, {
        replace: true,
      })
    } else if (result.nextStep === 'otp') navigate(`/xac-thuc-otp${query}`)
    else if (result.nextStep === 'login') navigate(`/dang-nhap${query}`, { replace: true, state: { message: result.message } })
  }
  const run = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await work()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không thể hoàn tất thao tác. Vui lòng thử lại.',
      )
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    if (needsNewPassword && passwordRules(fields.password ?? '').some((rule) => !rule.valid)) {
      setError('Mật khẩu chưa đáp ứng các yêu cầu bên dưới.')
      return
    }
    if (needsNewPassword && fields.password !== fields.confirm) {
      setError('Mật khẩu xác nhận chưa khớp.')
      return
    }
    void run(async () => complete(await authService.submit(mode, fields)))
  }
  return (
    <section className={`auth-screen container ${isRegister ? 'auth-register' : ''}`}>
      <div className="auth-poster">
        <div className="auth-court" aria-hidden="true" />
        <div className="auth-poster-top">
          <span>BADMILUX / COURT CLUB</span>
          <ArrowUpRight size={23} />
        </div>
        <h1>
          YOUR GAME.
          <br />
          <span>YOUR RULES.</span>
        </h1>
        <p className="auth-manifesto">
          Mang cá tính lên sân.
          <br />
          Viết tiếp cuộc chơi của riêng bạn.
        </p>
        <div className="auth-orbit" aria-hidden="true" />
        <motion.img
          src={athletes[0].image}
          alt="Vận động viên cầu lông trong trang phục xanh"
          className="auth-athlete"
          initial={reduced ? false : { opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
        <div className="auth-poster-bottom">
          <span>01 / THE NEXT CHAPTER</span>
          <span>
            ELEVATE
            <br />
            YOUR GAME ↗
          </span>
        </div>
      </div>
      <motion.div
        key={mode}
        className="auth-panel"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <Link to="/" className="auth-back">
          <ArrowLeft size={15} /> Về cửa hàng
        </Link>
        {(mode === 'login' || isRegister) && (
          <nav className="auth-switch" aria-label="Tài khoản">
            <Link aria-current={mode === 'login' ? 'page' : undefined} to={`/dang-nhap${query}`}>
              Đăng nhập
            </Link>
            <Link aria-current={isRegister ? 'page' : undefined} to={`/dang-ky${query}`}>
              Đăng ký
            </Link>
          </nav>
        )}
        <div className="auth-heading">
          <span className="eyebrow">{isRegister ? 'MAKE IT YOURS' : 'WELCOME TO YOUR COURT'}</span>
          <h2>{isReset ? 'Tạo mật khẩu mới.' : copy[mode].title}</h2>
          <p>{isReset ? 'Nếu email đủ điều kiện, mã xác thực đã được gửi. Nhập mã và mật khẩu mới bên dưới.' : copy[mode].text}</p>
        </div>
        <form onSubmit={submit} className="auth-fields" aria-busy={busy}>
          <fieldset disabled={busy}>
            {isRegister && (
              <Input
                label="Họ và tên"
                name="name"
                autoComplete="name"
                required
                placeholder="Tên của bạn"
              />
            )}
            {mode !== 'otp' && (
              <Input
                label="Địa chỉ email"
                name="email"
                defaultValue={isRegister ? new URLSearchParams(location.hash.slice(1)).get('email') || '' : ''}
                readOnly={isRegister && new URLSearchParams(location.hash.slice(1)).has('invite')}
                type="email"
                autoComplete={mode === 'login' ? 'username' : 'email'}
                placeholder={
                  mode === 'login' ? 'Email của bạn' : 'ban@example.com'
                }
                required
              />
            )}
            {(mode === 'login' || needsNewPassword) && (
              <PasswordField registration={needsNewPassword} onPasswordChange={setPassword} />
            )}
            {needsNewPassword && (
              <ul id="password-requirements" className="password-requirements" aria-label="Yêu cầu mật khẩu">
                {passwordRules(password).map((rule) => (
                  <li key={rule.label} className={rule.valid ? 'is-met' : 'is-missing'}>
                    <span aria-hidden="true">{rule.valid ? '✓' : '○'}</span>
                    <span>{rule.label} — {rule.valid ? 'Đã đạt' : 'Chưa đạt'}</span>
                  </li>
                ))}
              </ul>
            )}
            {needsNewPassword && <PasswordField confirm registration />}
            {mode === 'login' && (
              <Link className="auth-forgot" to={`/quen-mat-khau${query}`}>
                Quên mật khẩu?
              </Link>
            )}
            {mode === 'otp' && (
              <Input
                label="Mã xác thực 6 chữ số"
                name="otp"
                className="otp-input"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                placeholder="• • • • • •"
              />
            )}
            {isRegister && (
              <label className="check-field auth-consent">
                <input type="checkbox" required />
                <span>
                  Tôi đồng ý với <Link to="/lien-he?topic=bao-mat">chính sách quyền riêng tư</Link>{' '}
                  của Badmilux.
                </span>
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {isRegister && error && sessionStorage.getItem('badmilux-pending-registration') && (
              <Link className="auth-back" to={`/xac-thuc-otp${query}`}>Đã đăng ký? Đến trang xác minh email</Link>
            )}
            <button className="auth-submit" type="submit">
              {busy ? (
                <>
                  <LoaderCircle className="auth-spinner" size={18} /> Đang xử lý…
                </>
              ) : (
                <>
                  {copy[mode].action}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </fieldset>
        </form>
        {(mode === 'login' || isRegister) && (
          <>
            <div className="auth-divider">
              <span>hoặc tiếp tục với</span>
            </div>
            <div className="auth-social">
              {(['Google', 'Facebook'] as const).map((provider) => (
                <button
                  disabled={busy}
                  key={provider}
                  onClick={() => void run(async () => complete(await authService.social(provider)))}
                >
                  <span className={`auth-provider ${provider.toLowerCase()}`} aria-hidden="true">
                    {provider === 'Google' ? 'G' : 'f'}
                  </span>
                  {provider}
                </button>
              ))}
            </div>
            <p className="auth-bottom-note">
              {isRegister ? 'Đã có tài khoản?' : 'Mới đến với Badmilux?'}{' '}
              <Link to={`${isRegister ? '/dang-nhap' : '/dang-ky'}${query}`}>
                {isRegister ? 'Đăng nhập' : 'Tạo tài khoản'} <ArrowUpRight size={13} />
              </Link>
            </p>
          </>
        )}
        {mode === 'otp' && (
          <button
            className="auth-resend"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await authService.resend()
                setMessage(isReset ? 'Nếu email đủ điều kiện, mã mới sẽ được gửi.' : 'Bạn có thể nhập mã xác thực mới.')
              })
            }
          >
            Yêu cầu mã mới
          </button>
        )}
        {message && <p role="status">{message}</p>}
        {(mode === 'otp' || mode === 'forgot') && (
          <Link className="auth-back" to={`/dang-nhap${query}`}>
            <ArrowLeft size={15} /> Quay lại đăng nhập
          </Link>
        )}
        <div className="auth-signature">BADMINTON. LIFESTYLE. YOU.</div>
      </motion.div>
    </section>
  )
}

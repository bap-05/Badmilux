import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useShop } from '../stores/shop'

export function safeReturn(value: string | null) {
  return value &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !/^\/(dang-nhap|dang-ky|xac-thuc-otp|quen-mat-khau)/.test(value)
    ? value
    : '/tai-khoan'
}

export function RequireSession({ admin = false }: { admin?: boolean }) {
  const { demoSignedIn, userId, role } = useShop()
  const location = useLocation()
  if (!demoSignedIn || !userId)
    return (
      <Navigate
        replace
        to={`/dang-nhap?next=${encodeURIComponent(location.pathname + location.search)}`}
      />
    )
  if (admin && role !== 'admin')
    return <Navigate replace to="/" />
  return <Outlet />
}

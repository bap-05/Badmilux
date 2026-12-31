import { AuthPage } from '../pages/AuthPage'
import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { StoreLayout } from '../layouts/StoreLayout'
import { Skeleton } from '../components/ui'
import HomePage from '../pages/HomePage'
import { RequireSession } from './RequireSession'
import {
  CatalogPage,
  ComparePage,
  FavoritesPage,
  NotFoundPage,
  ProductPage,
} from '../pages/CatalogPages'
import { AdvisorPage, BuilderPage } from '../pages/ExperiencePages'
import { CartPage, CheckoutPage, OrderDetailPage, OrderSuccessPage } from '../pages/CommercePages'
import {
  AccountLayout,
  AddressesPage,
  ContactPage,
  OrdersPage,
  ProfilePage,
} from '../pages/AccountPages'
const AdminLayout = lazy(() => import('../layouts/AdminLayout'))
const DashboardPage = lazy(() =>
  import('../pages/AdminPages').then((module) => ({ default: module.DashboardPage })),
)
const AdminResourcePage = lazy(() =>
  import('../pages/AdminPages').then((module) => ({ default: module.AdminResourcePage })),
)
const ConversationsPage = lazy(() =>
  import('../pages/AdminPages').then((module) => ({ default: module.ConversationsPage })),
)
const Returns = lazy(() => import('../pages/Returns'))
const DeliveryReports = lazy(() => import('../pages/DeliveryReports'))

export function AppRoutes() {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
    document.title = 'Badmilux — Elevate Your Game'
  }, [location.pathname])
  return (
    <Suspense
      fallback={
        <div className="container page-space">
          <Skeleton />
        </div>
      }
    >
      <Routes>
        <Route element={<StoreLayout />}>
          <Route index element={<HomePage />} />
          <Route path="san-pham" element={<CatalogPage />} />
          <Route path="san-pham/:id" element={<ProductPage key={location.pathname} />} />
          <Route path="tim-kiem" element={<CatalogPage search />} />
          <Route path="so-sanh" element={<ComparePage />} />
          <Route path="yeu-thich" element={<FavoritesPage />} />
          <Route element={<RequireSession />}>
            <Route path="gio-hang" element={<CartPage />} />
            <Route path="thanh-toan" element={<CheckoutPage />} />
            <Route path="dat-hang-thanh-cong/:id" element={<OrderSuccessPage />} />
          </Route>
          <Route path="nhan-hang/:token" element={<OrderDetailPage />} />
          <Route path="dang-nhap" element={<AuthPage key={location.pathname} mode="login" />} />
          <Route path="dang-ky" element={<AuthPage key={location.pathname} mode="register" />} />
          <Route
            path="quen-mat-khau"
            element={<AuthPage key={location.pathname} mode="forgot" />}
          />
          <Route path="xac-thuc-otp" element={<AuthPage key={location.pathname} mode="otp" />} />
          <Route element={<RequireSession />}>
            <Route path="tai-khoan" element={<AccountLayout />}>
              <Route index element={<ProfilePage />} />
              <Route path="dia-chi" element={<AddressesPage />} />
              <Route path="yeu-thich" element={<FavoritesPage inAccount />} />
              <Route path="don-hang" element={<OrdersPage />} />
              <Route path="don-hang/:id" element={<OrderDetailPage />} />
              <Route path="don-hang/:id/tra-hang" element={<Returns start />} />
              <Route path="tra-hang/:id" element={<Returns />} />
            </Route>
          </Route>
          <Route path="tu-van" element={<AdvisorPage />} />
          <Route path="ca-nhan-hoa" element={<BuilderPage />} />
          <Route path="lien-he" element={<ContactPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route element={<RequireSession admin />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="hoi-thoai" element={<ConversationsPage />} />
            <Route path="tra-hang" element={<Returns admin />} />
            <Route path="xac-minh-giao-hang" element={<DeliveryReports />} />
            <Route path="tra-hang/:id" element={<Returns admin />} />
            <Route path=":resource" element={<AdminResourcePage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}

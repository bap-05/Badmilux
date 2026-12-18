import { MotionConfig } from 'framer-motion'
import { AppRoutes } from './routes/AppRoutes'
import { Toast } from './components/ui'

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppRoutes />
      <Toast />
    </MotionConfig>
  )
}

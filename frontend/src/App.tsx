import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { AppRoutes } from './routes/AppRoutes'
import { Toast } from './components/ui'

export default function App() {
  const [client] = useState(() => new QueryClient())
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={client}>
        <AppRoutes />
      </QueryClientProvider>
      <Toast />
    </MotionConfig>
  )
}

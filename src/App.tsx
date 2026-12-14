import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider'
import { LoginPage } from '@/features/auth/LoginPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { Onboarding } from '@/features/auth/Onboarding'
import { AppShell } from '@/components/layout/AppShell'
import { Logo } from '@/components/layout/Logo'
import { isConfigured } from '@/lib/supabase'
import { Skeleton } from '@/components/ui/skeleton'

const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Orders = lazy(() => import('@/pages/Orders'))
const OrderForm = lazy(() => import('@/pages/OrderForm'))
const OrderDetail = lazy(() => import('@/pages/OrderDetail'))
const Stock = lazy(() => import('@/pages/Stock'))
const QuickEntry = lazy(() => import('@/pages/QuickEntry'))
const Inventory = lazy(() => import('@/pages/Inventory'))
const Customers = lazy(() => import('@/pages/Customers'))
const Reports = lazy(() => import('@/pages/Reports'))
const Settings = lazy(() => import('@/pages/Settings'))
const More = lazy(() => import('@/pages/More'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24,
      retry: 1,
      refetchOnWindowFocus: true,
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'online' },
  },
})

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-4">
        <Logo />
        <Skeleton className="h-1.5 w-40" />
      </div>
    </div>
  )
}

function Protected() {
  const { loading, session, memberships } = useAuth()
  const loc = useLocation()
  if (loading) return <Splash />
  if (!session) return <Navigate to="/entrar" replace state={{ from: loc.pathname + loc.search }} />
  if (memberships.length === 0) return <Onboarding />
  return <AppShell />
}

function SetupScreen() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md space-y-4">
        <Logo />
        <h1 className="text-2xl font-extrabold">Falta conectar o Supabase</h1>
        <p className="text-muted-foreground">
          Copie <code className="rounded bg-muted px-1">.env.example</code> para{' '}
          <code className="rounded bg-muted px-1">.env</code> e preencha{' '}
          <code className="rounded bg-muted px-1">VITE_SUPABASE_URL</code> e{' '}
          <code className="rounded bg-muted px-1">VITE_SUPABASE_ANON_KEY</code> (chave <b>anon</b>). Depois
          reinicie o <code className="rounded bg-muted px-1">npm run dev</code>. Veja o README.
        </p>
      </div>
    </main>
  )
}

export default function App() {
  if (!isConfigured) return <SetupScreen />
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<Splash />}>
            <Routes>
              <Route path="/entrar" element={<LoginPage />} />
              <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
              <Route element={<Protected />}>
                <Route index element={<Dashboard />} />
                <Route path="pedidos" element={<Orders />} />
                <Route path="pedidos/novo" element={<OrderForm />} />
                <Route path="pedidos/:id" element={<OrderDetail />} />
                <Route path="pedidos/:id/editar" element={<OrderForm />} />
                <Route path="estoque" element={<Stock />} />
                <Route path="estoque/entrada" element={<QuickEntry />} />
                <Route path="estoque/inventario" element={<Inventory />} />
                <Route path="clientes" element={<Customers />} />
                <Route path="relatorios" element={<Reports />} />
                <Route path="configuracoes" element={<Settings />} />
                <Route path="mais" element={<More />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
      <Toaster
        position="top-center"
        richColors
        closeButton
        toastOptions={{ style: { fontFamily: 'inherit' } }}
      />
    </QueryClientProvider>
  )
}

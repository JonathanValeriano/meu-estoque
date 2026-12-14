import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { explainError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Logo } from '@/components/layout/Logo'
import { useAuth } from './AuthProvider'

const schema = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido'),
  password: z.string().min(6, 'Mínimo de 6 caracteres'),
})
type Values = z.infer<typeof schema>
type Mode = 'login' | 'signup' | 'forgot'

export function LoginPage() {
  const { session, loading } = useAuth()
  const loc = useLocation()
  const [mode, setMode] = useState<Mode>('login')
  const [busy, setBusy] = useState(false)
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '' },
  })
  const { register, handleSubmit, formState } = form
  const e = formState.errors

  if (!loading && session)
    return <Navigate to={(loc.state as { from?: string } | null)?.from ?? '/'} replace />

  const submit = handleSubmit(async (v) => {
    setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: v.email,
          password: v.password,
          options: { data: { full_name: v.name || undefined }, emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        if (!data.session) toast.success('Conta criada! Confirme o e-mail que enviamos para entrar.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(v.email, {
          redirectTo: `${window.location.origin}/redefinir-senha`,
        })
        if (error) throw error
        toast.success('Se o e-mail existir, enviamos um link para redefinir a senha.')
        setMode('login')
      }
    } catch (err) {
      toast.error(explainError(err))
    } finally {
      setBusy(false)
    }
  })

  const google = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) toast.error(explainError(error))
  }

  const titles: Record<Mode, string> = { login: 'Entrar', signup: 'Criar conta', forgot: 'Recuperar senha' }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* painel de marca (desktop) */}
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <Logo className="text-sidebar-foreground" />
        <div className="relative z-10 max-w-md space-y-5">
          <p className="text-4xl font-extrabold leading-[1.1] tracking-tight">
            Pedido saiu,{' '}
            <span className="rounded-md bg-accent px-2 text-accent-foreground">estoque baixou.</span>
          </p>
          <p className="text-sidebar-muted">
            Um só saldo, em todos os aparelhos, em tempo real. Sem planilha paralela.
          </p>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -right-24 size-[28rem] rotate-12 rounded-[3rem] border-[3rem] border-primary/50"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-10 right-40 size-40 rounded-3xl bg-accent/90"
        />
      </aside>

      <main className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mx-auto w-full max-w-sm space-y-6"
        >
          <Logo className="lg:hidden" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{titles[mode]}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === 'login' && 'Acesse seu painel de pedidos e estoque.'}
              {mode === 'signup' && 'Leva 1 minuto. Depois você cria a organização.'}
              {mode === 'forgot' && 'Enviaremos um link para criar uma nova senha.'}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {mode === 'signup' && (
              <Field label="Seu nome" htmlFor="name" error={e.name?.message}>
                <Input id="name" autoComplete="name" {...register('name')} />
              </Field>
            )}
            <Field label="E-mail" htmlFor="email" error={e.email?.message}>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                aria-invalid={!!e.email}
                {...register('email')}
              />
            </Field>
            {mode !== 'forgot' && (
              <Field label="Senha" htmlFor="password" error={e.password?.message}>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  aria-invalid={!!e.password}
                  {...register('password')}
                />
              </Field>
            )}
            <Button type="submit" className="w-full" size="lg" loading={busy}>
              {mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}
            </Button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
              </div>
              <Button type="button" variant="outline" size="lg" className="w-full" onClick={google}>
                <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
                  <path
                    fill="#4285F4"
                    d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.4Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A12 12 0 0 0 12 24Z"
                  />
                  <path fill="#FBBC05" d="M5.6 14.7a7.2 7.2 0 0 1 0-4.6v-3H1.8a12 12 0 0 0 0 10.6l3.8-3Z" />
                  <path
                    fill="#EA4335"
                    d="M12 4.8c1.7 0 3.2.6 4.4 1.7l3.3-3.3A12 12 0 0 0 1.8 7.1l3.8 3C6.5 6.800 9 4.800 12 4.800Z"
                  />
                </svg>
                Entrar com Google
              </Button>
            </>
          )}

          <div className="space-y-1.5 text-center text-sm">
            {mode === 'login' && (
              <>
                <button
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                  onClick={() => setMode('forgot')}
                >
                  Esqueci minha senha
                </button>
                <p className="text-muted-foreground">
                  Novo por aqui?{' '}
                  <button
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                    onClick={() => setMode('signup')}
                  >
                    Criar conta
                  </button>
                </p>
              </>
            )}
            {mode !== 'login' && (
              <button
                className="font-semibold text-primary underline-offset-4 hover:underline"
                onClick={() => setMode('login')}
              >
                Voltar para entrar
              </button>
            )}
          </div>
          <p className="text-center text-xs text-muted-foreground">
            <Link to="/" className="hover:underline">
              Estoq
            </Link>{' '}
            · pedidos e estoque sincronizados
          </p>
        </motion.div>
      </main>
    </div>
  )
}

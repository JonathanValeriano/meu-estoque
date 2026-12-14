import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { explainError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Logo } from '@/components/layout/Logo'

/** Aberta pelo link do e-mail de recuperação (o supabase-js já cria a sessão de recuperação). */
export function ResetPasswordPage() {
  const nav = useNavigate()
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const invalid = pw.length > 0 && pw.length < 6

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (pw.length < 6) return
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return void toast.error(explainError(error))
    toast.success('Senha atualizada!')
    nav('/', { replace: true })
  }

  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5">
        <Logo />
        <h1 className="text-2xl font-extrabold tracking-tight">Nova senha</h1>
        <Field label="Nova senha" htmlFor="pw" error={invalid ? 'Mínimo de 6 caracteres' : undefined}>
          <Input
            id="pw"
            type="password"
            autoComplete="new-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Salvar senha
        </Button>
      </form>
    </main>
  )
}

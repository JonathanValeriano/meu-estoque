import { useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { explainError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Logo } from '@/components/layout/Logo'
import { useAuth } from './AuthProvider'

export function Onboarding() {
  const { refresh, signOut, user } = useAuth()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return
    setBusy(true)
    const { data, error } = await supabase.rpc('create_organization', { p_name: name })
    if (error) {
      setBusy(false)
      return void toast.error(explainError(error))
    }
    localStorage.setItem('estoq-org', data as string)
    await refresh()
    setBusy(false)
  }

  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <form onSubmit={create} className="w-full max-w-sm space-y-5">
        <Logo />
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Crie sua organização</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            É o espaço onde ficam seus pedidos, produtos e equipe. Se alguém já convidou {user?.email}, é só
            entrar de novo: o convite é aceito automaticamente.
          </p>
        </div>
        <Field label="Nome da empresa" htmlFor="org" hint="Ex.: Mercearia Boa Vista">
          <Input id="org" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={name.trim().length < 2}>
          Criar e continuar
        </Button>
        <button
          type="button"
          onClick={signOut}
          className="block w-full text-center text-sm text-muted-foreground hover:underline"
        >
          Sair
        </button>
      </form>
    </main>
  )
}

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { explainError } from '@/lib/errors'
import { useNewOrg } from '@/lib/drawer'
import { ROLE_LABEL } from '@/lib/business'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

/** Troca a empresa ativa. Cada empresa tem pedidos, estoque, clientes e equipe totalmente separados. */
export function useSwitchOrg() {
  const { setOrgId, org } = useAuth()
  const nav = useNavigate()
  return (id: string) => {
    if (id === org?.id) return
    setOrgId(id)
    nav('/', { replace: true })
  }
}

export function OrgSwitcher({ collapsed }: { collapsed?: boolean }) {
  const { org, memberships } = useAuth()
  const setNew = useNewOrg((s) => s.set)
  const switchOrg = useSwitchOrg()
  if (!org) return null
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        title={collapsed ? org.name : undefined}
        className={cn(
          'mx-3 mb-2 flex h-11 items-center gap-2 rounded-xl bg-sidebar-border/60 px-3 text-left text-sm font-semibold text-sidebar-foreground outline-none hover:bg-sidebar-border',
          collapsed && 'mx-auto size-11 justify-center px-0',
        )}
        aria-label={`Empresa atual: ${org.name}. Trocar de empresa`}
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-accent text-xs font-extrabold text-accent-foreground">
          {org.name.slice(0, 1).toUpperCase()}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate">{org.name}</span>
            <ChevronsUpDown className="size-4 shrink-0 text-sidebar-muted" aria-hidden />
          </>
        )}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          sideOffset={6}
          align="start"
          className="z-[90] w-64 rounded-xl border bg-card p-1.5 text-card-foreground shadow-float"
        >
          <p className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Suas empresas
          </p>
          {memberships.map((m) => (
            <Dropdown.Item
              key={m.org_id}
              onSelect={() => switchOrg(m.org_id)}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm outline-none data-[highlighted]:bg-muted"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{m.organizations.name}</span>
                <span className="text-xs text-muted-foreground">{ROLE_LABEL[m.role]}</span>
              </span>
              {m.org_id === org.id && <Check className="size-4 text-primary" aria-label="Empresa atual" />}
            </Dropdown.Item>
          ))}
          <Dropdown.Separator className="my-1 h-px bg-border" />
          <Dropdown.Item
            onSelect={() => setNew(true)}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-semibold outline-none data-[highlighted]:bg-muted"
          >
            <Plus className="size-4" aria-hidden /> Nova empresa
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}

/** Sheet "Nova empresa" — montado uma única vez no AppShell. */
export function NewOrgSheet() {
  const { open, set } = useNewOrg()
  const { createOrg } = useAuth()
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return
    setBusy(true)
    try {
      await createOrg(name.trim())
      toast.success(`Empresa “${name.trim()}” criada`)
      setName('')
      set(false)
      nav('/', { replace: true })
    } catch (err) {
      toast.error(explainError(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      open={open}
      onOpenChange={set}
      title="Nova empresa"
      description="Terá pedidos, estoque, clientes e equipe separados das outras."
      footer={
        <Button
          form="new-org"
          type="submit"
          size="lg"
          className="w-full"
          loading={busy}
          disabled={name.trim().length < 2}
        >
          Criar empresa
        </Button>
      }
    >
      <form id="new-org" onSubmit={submit} className="pt-1">
        <Field label="Nome da empresa" htmlFor="no-name" hint="Ex.: Biscoitos da Vó, Ateliê de Bordados">
          <Input
            id="no-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoFocus
            autoComplete="off"
          />
        </Field>
      </form>
    </Sheet>
  )
}

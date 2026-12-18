import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Copy, Download, Pencil, Share, Trash2 } from 'lucide-react'
import { useAuth, useOrg } from '@/features/auth/AuthProvider'
import { useNewOrg } from '@/lib/drawer'
import { useSwitchOrg } from '@/components/layout/OrgSwitcher'
import { useCategories, useInvites, useMembers, useProfiles, useUnits } from '@/lib/queries'
import { ROLE_LABEL } from '@/lib/business'
import { explainError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { generatePalette } from '@/lib/palette'
import { useUi } from '@/lib/theme'
import { useInstall } from '@/hooks/use-install'
import type { Role } from '@/lib/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { SyncIndicator } from '@/components/layout/SyncIndicator'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Sheet } from '@/components/ui/sheet'
import { Chip } from '@/components/shared'

const HUES: [string, number][] = [
  ['Azul', 220],
  ['Verde', 150],
  ['Roxo', 270],
  ['Vermelho', 355],
  ['Laranja', 25],
  ['Turquesa', 185],
]

export default function Settings() {
  const { orgId, org, isAdmin, role, user } = useOrg()
  const { refresh, signOut, memberships } = useAuth()
  const switchOrg = useSwitchOrg()
  const openNewOrg = useNewOrg((n) => n.set)
  const qc = useQueryClient()
  const ui = useUi()
  const inst = useInstall()
  const [name, setName] = useState(org.name)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [minStock, setMinStock] = useState(String(org.default_min_stock))
  const [currency, setCurrency] = useState(org.currency)
  const { data: cats = [] } = useCategories(orgId)
  const { data: units = [] } = useUnits(orgId)
  const { data: members = [] } = useMembers(orgId)
  const { data: profiles = {} } = useProfiles(orgId)
  const { data: invites = [] } = useInvites(orgId, isAdmin)
  const [newCat, setNewCat] = useState('')
  const [newUnit, setNewUnit] = useState({ code: '', name: '' })
  const [inv, setInv] = useState({ email: '', role: 'operator' as Role })

  const done = (msg: string, keys: string[]) => {
    keys.forEach((k) => void qc.invalidateQueries({ queryKey: [k, orgId] }))
    toast.success(msg)
  }
  const fail = (e: unknown) => toast.error(explainError(e))

  const saveOrg = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      const { error } = await supabase.from('organizations').update(patch).eq('id', orgId)
      if (error) throw error
    },
    onSuccess: async () => {
      await refresh()
      toast.success('Configuração salva')
    },
    onError: fail,
  })
  const renameOrg = useMutation({
    mutationFn: async ({ id, newName }: { id: string; newName: string }) => {
      const { error } = await supabase.from('organizations').update({ name: newName }).eq('id', id)
      if (error) throw error
      return { id, newName }
    },
    onSuccess: async ({ id, newName }) => {
      await refresh()
      if (id === orgId) setName(newName)
      setRenaming(null)
      toast.success('Nome da empresa atualizado')
    },
    onError: fail,
  })
  const addCat = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('categories').insert({ org_id: orgId, name: newCat.trim() })
      if (error) throw error
    },
    onSuccess: () => {
      setNewCat('')
      done('Categoria criada', ['categories'])
    },
    onError: fail,
  })
  const delCat = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('categories').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => done('Categoria removida', ['categories', 'products']),
    onError: fail,
  })
  const addUnit = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('units')
        .insert({ org_id: orgId, code: newUnit.code.trim(), name: newUnit.name.trim() })
      if (error) throw error
    },
    onSuccess: () => {
      setNewUnit({ code: '', name: '' })
      done('Unidade criada', ['units'])
    },
    onError: fail,
  })
  const delUnit = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('units').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => done('Unidade removida', ['units']),
    onError: fail,
  })
  const invite = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('invites')
        .insert({ org_id: orgId, email: inv.email.trim().toLowerCase(), role: inv.role })
      if (error) throw error
    },
    onSuccess: () => {
      setInv({ ...inv, email: '' })
      done('Convite criado', ['invites'])
    },
    onError: fail,
  })
  const delInvite = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('invites').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => done('Convite removido', ['invites']),
    onError: fail,
  })
  const setRole = useMutation({
    mutationFn: async ({ uid, r }: { uid: string; r: Role }) => {
      const { error } = await supabase
        .from('members')
        .update({ role: r })
        .eq('org_id', orgId)
        .eq('user_id', uid)
      if (error) throw error
    },
    onSuccess: () => done('Papel atualizado', ['members']),
    onError: fail,
  })
  const rmMember = useMutation({
    mutationFn: async (uid: string) => {
      const { error } = await supabase.from('members').delete().eq('org_id', orgId).eq('user_id', uid)
      if (error) throw error
    },
    onSuccess: () => done('Membro removido', ['members']),
    onError: fail,
  })

  const p = generatePalette(ui.hue)
  const link = `${window.location.origin}/`

  return (
    <>
      <Sheet
        open={!!renaming}
        onOpenChange={(o) => !o && setRenaming(null)}
        title="Renomear empresa"
        description="O novo nome aparece para toda a equipe."
        footer={
          <Button
            form="rename-org"
            type="submit"
            size="lg"
            className="w-full"
            loading={renameOrg.isPending}
            disabled={!renaming || renaming.name.trim().length < 2}
          >
            Salvar nome
          </Button>
        }
      >
        <form
          id="rename-org"
          className="pt-1"
          onSubmit={(e) => {
            e.preventDefault()
            if (renaming && renaming.name.trim().length >= 2)
              renameOrg.mutate({ id: renaming.id, newName: renaming.name.trim() })
          }}
        >
          <Field label="Nome da empresa" htmlFor="rn-name">
            <Input
              id="rn-name"
              value={renaming?.name ?? ''}
              onChange={(e) => setRenaming((r) => (r ? { ...r, name: e.target.value } : r))}
              maxLength={80}
              autoFocus
              autoComplete="off"
            />
          </Field>
        </form>
      </Sheet>
      <PageHeader title="Configurações" subtitle={`Seu papel: ${ROLE_LABEL[role]}`} />
      <div className="grid gap-4 pb-32 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Minhas empresas</CardTitle>
            <Button size="sm" onClick={() => openNewOrg(true)}>
              + Nova empresa
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {memberships.map((m) => {
                const canRename = m.role === 'owner' || m.role === 'admin'
                return (
                  <li key={m.org_id} className="relative">
                    <button
                      onClick={() => switchOrg(m.org_id)}
                      aria-current={m.org_id === orgId}
                      className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left ${canRename ? 'pr-14' : ''} ${m.org_id === orgId ? 'border-primary bg-muted' : 'hover:bg-muted'}`}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary font-extrabold text-primary-foreground dark:bg-accent dark:text-accent-foreground">
                        {m.organizations.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{m.organizations.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {ROLE_LABEL[m.role]}
                          {m.org_id === orgId && ' · em uso'}
                        </span>
                      </span>
                    </button>
                    {canRename && (
                      <button
                        type="button"
                        onClick={() => setRenaming({ id: m.org_id, name: m.organizations.name })}
                        aria-label={`Renomear ${m.organizations.name}`}
                        className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Cada empresa tem produtos, estoque, pedidos, clientes e equipe totalmente separados.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Organização</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Nome" htmlFor="o-name">
              <Input id="o-name" value={name} disabled={!isAdmin} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Estoque mínimo padrão" htmlFor="o-min" hint="Usado em novos produtos">
                <Input
                  id="o-min"
                  type="number"
                  min="0"
                  step="any"
                  disabled={!isAdmin}
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                />
              </Field>
              <Field label="Moeda" htmlFor="o-cur">
                <Select
                  id="o-cur"
                  disabled={!isAdmin}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  <option value="BRL">BRL — Real</option>
                  <option value="USD">USD — Dólar</option>
                  <option value="EUR">EUR — Euro</option>
                </Select>
              </Field>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <label htmlFor="o-neg" className="text-sm font-semibold">
                Permitir estoque negativo
                <span className="block text-xs font-normal text-muted-foreground">
                  Deixa confirmar pedidos mesmo sem saldo suficiente
                </span>
              </label>
              <Switch
                id="o-neg"
                disabled={!isAdmin}
                checked={org.allow_negative_stock}
                onCheckedChange={(c) => saveOrg.mutate({ allow_negative_stock: c })}
              />
            </div>
            {isAdmin && (
              <Button
                loading={saveOrg.isPending}
                onClick={() =>
                  saveOrg.mutate({ name: name.trim(), default_min_stock: Number(minStock) || 0, currency })
                }
              >
                Salvar organização
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Aparência e aplicativo</CardTitle>
            <SyncIndicator showLabel />
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-semibold">Tema</p>
              <div className="flex gap-2">
                {(
                  [
                    ['light', 'Claro'],
                    ['dark', 'Escuro'],
                    ['system', 'Sistema'],
                  ] as const
                ).map(([m, l]) => (
                  <Chip key={m} active={ui.mode === m} onClick={() => ui.setMode(m)}>
                    {l}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">
                Cor principal{' '}
                <span className="font-normal text-muted-foreground">(recalcula toda a paleta)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {HUES.map(([n, h]) => (
                  <button
                    key={h}
                    aria-label={n}
                    aria-pressed={ui.hue === h}
                    onClick={() => ui.setHue(h)}
                    className="size-11 rounded-full border-4 border-card ring-2 ring-transparent aria-pressed:ring-foreground"
                    style={{ background: generatePalette(h).primary }}
                  />
                ))}
              </div>
              <div className="mt-3 flex gap-1.5" aria-hidden>
                {[p.primary, p.accent, p.light, p.dark].map((c) => (
                  <span key={c} className="h-6 flex-1 rounded-md" style={{ background: c }} />
                ))}
              </div>
            </div>
            <div className="rounded-lg bg-muted p-3 text-sm">
              <p className="mb-2 font-semibold">Instalar app</p>
              {inst.installed ? (
                <p className="text-muted-foreground">✓ O app já está instalado neste aparelho.</p>
              ) : inst.canPrompt ? (
                <Button onClick={inst.install}>
                  <Download className="size-4" /> Instalar app
                </Button>
              ) : inst.ios ? (
                <p className="flex items-start gap-2 text-muted-foreground">
                  <Share className="mt-0.5 size-4 shrink-0" /> No iPhone/iPad: toque em <b>Compartilhar</b> e
                  depois em <b>Adicionar à Tela de Início</b>.
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Use o menu do navegador → “Instalar app” / “Adicionar à tela inicial”.
                </p>
              )}
            </div>
            <Button variant="outline" onClick={signOut}>
              Sair ({user.email})
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Membros e papéis</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="divide-y">
              {members.map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-2 py-2.5">
                  <span className="min-w-0 truncate text-sm font-semibold">
                    {profiles[m.user_id] ?? 'Usuário'}
                    {m.user_id === user.id && (
                      <span className="font-normal text-muted-foreground"> (você)</span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {isAdmin && m.user_id !== user.id && (m.role !== 'owner' || role === 'owner') ? (
                      <>
                        <Select
                          aria-label="Papel"
                          className="h-10 w-36"
                          value={m.role}
                          onChange={(e) => setRole.mutate({ uid: m.user_id, r: e.target.value as Role })}
                        >
                          {(role === 'owner'
                            ? (['owner', 'admin', 'operator'] as Role[])
                            : (['admin', 'operator'] as Role[])
                          ).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </Select>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Remover membro"
                          onClick={() => confirm('Remover este membro?') && rmMember.mutate(m.user_id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </>
                    ) : (
                      <span className="text-sm text-muted-foreground">{ROLE_LABEL[m.role]}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {isAdmin && (
              <form
                className="space-y-2 border-t pt-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  invite.mutate()
                }}
              >
                <p className="text-sm font-semibold">Convidar por e-mail</p>
                <div className="flex gap-2">
                  <Input
                    type="email"
                    required
                    aria-label="E-mail do convidado"
                    placeholder="pessoa@empresa.com"
                    value={inv.email}
                    onChange={(e) => setInv({ ...inv, email: e.target.value })}
                  />
                  <Select
                    aria-label="Papel do convidado"
                    className="w-36"
                    value={inv.role}
                    onChange={(e) => setInv({ ...inv, role: e.target.value as Role })}
                  >
                    <option value="operator">Operador</option>
                    <option value="admin">Administrador</option>
                  </Select>
                </div>
                <Button type="submit" loading={invite.isPending}>
                  Criar convite
                </Button>
                <p className="text-xs text-muted-foreground">
                  Quando a pessoa criar conta (ou entrar) com este e-mail, entra automaticamente na
                  organização. Envie o link do app a ela.{' '}
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold text-primary underline"
                    onClick={() =>
                      void navigator.clipboard.writeText(link).then(() => toast.success('Link copiado'))
                    }
                  >
                    <Copy className="size-3" /> copiar link
                  </button>
                </p>
                {invites.length > 0 && (
                  <ul className="space-y-1 text-sm">
                    {invites.map((i) => (
                      <li
                        key={i.id}
                        className="flex items-center justify-between rounded-md bg-muted px-3 py-1.5"
                      >
                        <span className="truncate">
                          {i.email} · {ROLE_LABEL[i.role]} · <i>pendente</i>
                        </span>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Remover convite"
                          onClick={() => delInvite.mutate(i.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Categorias e unidades</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-semibold">Categorias</p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {cats.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-sm font-medium"
                  >
                    {c.name}
                    {isAdmin && (
                      <button
                        aria-label={`Remover ${c.name}`}
                        className="grid size-6 place-items-center rounded-full hover:bg-border"
                        onClick={() => delCat.mutate(c.id)}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
                {!cats.length && <span className="text-sm text-muted-foreground">Nenhuma ainda.</span>}
              </div>
              {isAdmin && (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (newCat.trim()) addCat.mutate()
                  }}
                >
                  <Input
                    aria-label="Nova categoria"
                    placeholder="Nova categoria"
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    maxLength={60}
                  />
                  <Button type="submit" variant="secondary">
                    Adicionar
                  </Button>
                </form>
              )}
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Unidades</p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {units.map((u) => (
                  <span
                    key={u.id}
                    className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-sm font-medium"
                    title={u.name}
                  >
                    {u.code}
                    {isAdmin && (
                      <button
                        aria-label={`Remover ${u.code}`}
                        className="grid size-6 place-items-center rounded-full hover:bg-border"
                        onClick={() => delUnit.mutate(u.id)}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {isAdmin && (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (newUnit.code.trim() && newUnit.name.trim()) addUnit.mutate()
                  }}
                >
                  <Input
                    aria-label="Código da unidade"
                    className="w-24"
                    placeholder="cx"
                    maxLength={10}
                    value={newUnit.code}
                    onChange={(e) => setNewUnit({ ...newUnit, code: e.target.value })}
                  />
                  <Input
                    aria-label="Nome da unidade"
                    placeholder="Caixa"
                    maxLength={40}
                    value={newUnit.name}
                    onChange={(e) => setNewUnit({ ...newUnit, name: e.target.value })}
                  />
                  <Button type="submit" variant="secondary">
                    Adicionar
                  </Button>
                </form>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

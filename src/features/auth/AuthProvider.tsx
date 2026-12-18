import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Member, Organization, Role } from '@/lib/types'

export interface Membership extends Pick<Member, 'org_id' | 'role'> {
  organizations: Organization
}

interface AuthCtx {
  loading: boolean
  session: Session | null
  user: User | null
  memberships: Membership[]
  org: Organization | null
  role: Role | null
  /** admin e owner */
  isAdmin: boolean
  setOrgId: (id: string) => void
  refresh: () => Promise<void>
  /** cria uma nova empresa (organização), já com você como dono, e passa a usá-la */
  createOrg: (name: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthCtx | null>(null)
const ORG_KEY = 'estoq-org'

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [orgId, setOrgIdState] = useState<string | null>(() => localStorage.getItem(ORG_KEY))

  const loadMemberships = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setMemberships([])
      return
    }
    // convites pendentes para o e-mail do usuário viram membership
    await supabase.rpc('accept_pending_invites')
    const { data } = await supabase
      .from('members')
      .select('org_id, role, organizations(id, name, currency, allow_negative_stock, default_min_stock)')
      .eq('user_id', uid)
    setMemberships((data ?? []) as unknown as Membership[])
  }, [])

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session)
      await loadMemberships(data.session?.user.id)
      if (alive) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // adia para fora do callback (evita deadlock do supabase-js)
        setTimeout(() => void loadMemberships(s?.user.id), 0)
      }
      if (event === 'SIGNED_OUT') setMemberships([])
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [loadMemberships])

  const current = useMemo(
    () => memberships.find((m) => m.org_id === orgId) ?? memberships[0] ?? null,
    [memberships, orgId],
  )

  const value = useMemo<AuthCtx>(
    () => ({
      loading,
      session,
      user: session?.user ?? null,
      memberships,
      org: current?.organizations ?? null,
      role: current?.role ?? null,
      isAdmin: current?.role === 'owner' || current?.role === 'admin',
      setOrgId: (id) => {
        localStorage.setItem(ORG_KEY, id)
        setOrgIdState(id)
      },
      refresh: () => loadMemberships(session?.user.id),
      createOrg: async (name) => {
        const { data, error } = await supabase.rpc('create_organization', { p_name: name })
        if (error) throw error
        localStorage.setItem(ORG_KEY, data as string)
        setOrgIdState(data as string)
        await loadMemberships(session?.user.id)
      },
      signOut: async () => {
        await supabase.auth.signOut()
      },
    }),
    [loading, session, memberships, current, loadMemberships],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth fora do AuthProvider')
  return c
}

/** Organização atual garantida (usar dentro das rotas protegidas). */
export function useOrg() {
  const { org, role, isAdmin, user } = useAuth()
  if (!org || !role || !user) throw new Error('Organização não carregada')
  return { org, orgId: org.id, role, isAdmin, user }
}

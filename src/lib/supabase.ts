import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

/** false → o app mostra a tela de configuração em vez de quebrar. */
export const isConfigured = Boolean(url && key && !url.includes('SEU-PROJETO'))

// Somente a chave anon (pública). A segurança vem das políticas RLS do banco.
export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'anon-key-nao-configurada', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  realtime: { params: { eventsPerSecond: 10 } },
})

export const PHOTO_BUCKET = 'product-photos'
export const photoUrl = (path: string | null | undefined) =>
  path ? supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl : null

/** Busca todas as linhas paginando (PostgREST limita a 1000 por requisição). */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
  max = 20000,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; from < max; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < pageSize) break
  }
  return out
}

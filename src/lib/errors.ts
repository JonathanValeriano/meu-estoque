const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [
    /estoque_insuficiente: (.+?) \(saldo (-?[\d.]+), necessário ([\d.]+)\)/,
    (m) => `Estoque insuficiente para “${m[1]}”: saldo ${m[2]}, necessário ${m[3]}.`,
  ],
  [/pedido_sem_itens/, () => 'Adicione ao menos um item antes de confirmar.'],
  [/transicao_invalida/, () => 'Essa mudança de status não é permitida.'],
  [/saldo_(somente|inicial)/, () => 'O saldo só muda por movimentações de estoque.'],
  [/movimentacoes_imutaveis/, () => 'Movimentações não podem ser alteradas; faça um ajuste.'],
  [/ultimo_dono/, () => 'A organização precisa de ao menos um dono.'],
  [/acesso_negado|row-level security|permission denied/i, () => 'Você não tem permissão para esta ação.'],
  [/products_org_sku_uq|duplicate key.*sku/i, () => 'Já existe um produto com este SKU.'],
  [/invites_open_unique/, () => 'Já existe um convite pendente para este e-mail.'],
  [
    /foreign key constraint.*(order_items|stock_movements)/i,
    () => 'Este item já tem histórico. Inative-o em vez de excluir.',
  ],
  [/Invalid login credentials/i, () => 'E-mail ou senha incorretos.'],
  [/Email not confirmed/i, () => 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).'],
  [/User already registered/i, () => 'Este e-mail já está cadastrado.'],
  [/Password should be at least/i, () => 'A senha precisa ter ao menos 6 caracteres.'],
  [/Failed to fetch|NetworkError|Load failed/i, () => 'Sem conexão com o servidor. Verifique sua internet.'],
  [/JWT expired/i, () => 'Sua sessão expirou. Entre novamente.'],
]

export function explainError(e: unknown): string {
  const msg =
    e instanceof Error
      ? e.message
      : typeof e === 'object' && e && 'message' in e
        ? String((e as { message: unknown }).message)
        : String(e)
  for (const [re, fn] of RULES) {
    const m = msg.match(re)
    if (m) return fn(m)
  }
  return msg || 'Erro inesperado.'
}

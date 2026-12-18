# Design System — padrões para reaproveitar em outros projetos

Extraído do app **Estoq** (Vite + React + TypeScript + Tailwind v4 + Radix + Framer Motion).
Dá para copiar este arquivo para outro projeto e pedir ao Claude: *"aplique o `DESIGN-SYSTEM.md` neste projeto"*.

Arquivos de referência no Estoq (copie-os para começar):

| O quê | Onde |
|---|---|
| Tokens CSS + utilitários | `src/index.css` |
| Gerador de paleta (1 matiz → tudo) | `src/lib/palette.ts` (+ `palette.test.ts`) |
| Tema claro/escuro/matiz (Zustand) | `src/lib/theme.ts` |
| Botão, input, card, badge, skeleton, estados, switch | `src/components/ui/*` |
| Sheet (bottom sheet ↔ painel lateral) | `src/components/ui/sheet.tsx` |
| Navegação mobile (pílula flutuante) | `src/components/layout/BottomNav.tsx`, `nav.ts` |
| Cabeçalho com título grande → compacto | `src/components/layout/PageHeader.tsx` |
| Busca embaixo, drawer, paleta de comandos | `BottomSearch.tsx`, `AppShell.tsx`, `CommandPalette.tsx` |
| KPI, StatusBadge, ConfirmDialog, Chip | `src/components/shared.tsx` |

---

## 1. Princípios

1. **Uma cor define o produto.** Tudo deriva de uma matiz (regra dos 30 segundos). Trocar a marca = trocar um número.
2. **Tokens semânticos, nunca cores soltas.** Em componentes só se usa `bg-primary`, `text-muted-foreground`, `border-destructive`… nunca `#003BB3` nem `blue-700`.
3. **Mobile primeiro, polegar primeiro.** Ações principais ao alcance do polegar (parte de baixo da tela). Alvos de toque ≥ 44 px.
4. **Aparência de produto, não de template.** Gestos reais (swipe, long-press, arrastar para fechar), microanimações com propósito, nada de gradiente roxo genérico, emoji como ícone ou card com sombra em tudo.
5. **Acessível por padrão.** Contraste AA testado em código, foco visível, `prefers-reduced-motion`, rótulos em todo ícone-botão.
6. **Todo estado existe:** carregando (skeleton), vazio (com ação), erro (com "Tentar novamente"), offline, sucesso (toast).
7. **Texto de interface em pt-BR**, números com `tabular-nums`, moeda/data via `Intl`.

---

## 2. Cor — regra dos 30 segundos

A partir de **uma matiz H (0–360)**, em HSB:

| Papel | Fórmula |
|---|---|
| Principal | `H, S100, B70` |
| Destaque (accent) | `H − 137,5°` (ângulo áureo), `S100, B95` |
| Clara | `H, S38, B81` |
| Escura | `H, S100, B70 × 0,382` (≈ 27) |

Matiz padrão: **220** (azul) → principal ≈ `#003BB3`, destaque limão ≈ `#9BF300`, escura ≈ `#00134A`.
(Valores exatos saem da fórmula; qualquer hex de referência é aproximado — os testes usam tolerância.)

- Cada cor gera uma **escala 50–950** (`buildScale`) mantendo a matiz.
- `semanticTokens(palette, 'light' | 'dark')` mapeia a paleta para os tokens abaixo; `applyPalette(hue, mode)` escreve as variáveis CSS em `:root`.
- **Tema escuro:** fundo = escala escura 950, cartões 900, e o **CTA vira o destaque (limão)** com texto escuro — melhor contraste que azul sobre azul.
- Cores de **status** são fixas (não seguem a matiz): sucesso verde, atenção âmbar, erro vermelho, info = principal. Cada uma tem versão `-soft` para fundos.
- Texto secundário (`muted-foreground`) usa HSL `(H, 30%, 35%)`: legível (AA) e menos saturado que a escala.
- **Teste obrigatório:** contraste ≥ 4,5:1 para texto normal nas combinações `foreground/background`, `primary-foreground/primary`, `accent-foreground/accent`, `muted-foreground/background`, em claro e escuro, para várias matizes.
- O usuário escolhe a matiz em Configurações (6 presets: Azul 220, Verde 150, Roxo 270, Vermelho 355, Laranja 25, Turquesa 185) e o tema (claro / escuro / sistema). Persistir em `localStorage` (Zustand `persist`).

### Tokens semânticos (CSS variables)

```
background  foreground  card  card-foreground  muted  muted-foreground
border  input  ring  primary  primary-foreground  accent  accent-foreground
sidebar  sidebar-foreground  sidebar-muted  sidebar-border
success  success-soft  warning  warning-soft  destructive  destructive-soft  info  info-soft
overlay
```

Fallback do primeiro paint (matiz 220, claro) está em `src/index.css`; `applyPalette` roda antes da hidratação para evitar *flash* de cor errada.

---

## 3. Forma, profundidade e movimento

```css
--radius: 0.875rem;      /* cartões, botões  (md) */
--radius-sm: 0.5rem;     /* chips, inputs pequenos */
--radius-lg: 1.25rem;    /* painéis grandes */
/* sheets mobile: 1.5rem no topo; pílula de navegação: 9999px */

--shadow-soft:  0 1px 2px rgb(0 19 74 / .06), 0 4px 14px -4px rgb(0 19 74 / .10);   /* cartões */
--shadow-float: 0 10px 30px -8px rgb(0 19 74 / .35), 0 2px 6px rgb(0 19 74 / .12); /* elementos flutuantes */

--ease-out: cubic-bezier(.22, 1, .36, 1);
--dur-fast: 150ms;  --dur: 220ms;
```

- **Elevação em 2 níveis:** `soft` (cartão em repouso) e `float` (pílula, sheet, menus). Sem terceiro nível.
- **Vidro (`.glass`)** só em barras que flutuam sobre conteúdo: `color-mix(card 72%, transparent)` + `blur(18px) saturate(1.4)`.
- **Springs** para gestos e layout (`damping 28–34, stiffness 380–420`); **tween curto (150–220 ms)** para opacidade/altura.
- Pressionar = `active:scale-[0.97]` (botões) / `0.95–0.98` (cartões e atalhos).
- **`prefers-reduced-motion`:** `useReducedMotion()` zera as animações de layout/spring (`duration: 0`).
- Skeleton com *shimmer* (`1.4s linear infinite`), nunca spinner de página inteira.

---

## 4. Tipografia

- **Inter Variable** (`@fontsource-variable/inter`), `font-feature-settings: 'cv11','ss01'`.
- Utilitário **`tnum`** (`font-variant-numeric: tabular-nums`) em todo número, preço, quantidade, KPI.
- Escala em uso:

| Uso | Classe |
|---|---|
| Título de página (mobile, grande) | `text-3xl font-extrabold tracking-tight` |
| Título compacto fixo | `text-base font-bold` |
| Título de cartão | `text-sm font-semibold tracking-tight` |
| Rótulo de KPI / seção | `text-xs font-semibold uppercase tracking-wide text-muted-foreground` |
| Valor de KPI | `font-extrabold leading-none tracking-tight tnum` (`text-[1.35rem] sm:text-3xl`) |
| Corpo | `text-sm` · Auxiliar `text-xs text-muted-foreground` |
| Rótulo da aba | `text-[11px] font-semibold` |

- Valores grandes: usar `formatMoneyRound` (sem centavos) para não estourar o cartão em 360 px.

---

## 5. Layout e responsividade

- Breakpoints Tailwind: `sm 640`, `md 768`, `lg 1024` (**vira desktop**: sidebar fixa, some a pílula), `xl 1280`.
- **Regra de ouro:** nenhuma rota pode ter rolagem horizontal em **360 / 390 / 768 / 1024 / 1440 px** — existe teste Playwright que garante isso para todas as rotas.
- Grades de KPI: `grid-cols-2` → `lg:grid-cols-3` → `xl:grid-cols-6` (em `lg` a sidebar já come ~250 px; não force 6 colunas).
- Conteúdo com respiro inferior (`pb-32`) para não ficar atrás da pílula/FAB.
- **Safe areas:** `--safe-top` / `--safe-bottom` (`env(safe-area-inset-*)`) em barras fixas; utilitário `pb-safe`.
- Desktop: sidebar escura (colapsável, estado persistido), topbar com busca/atalho **Ctrl+K**, tabelas densas. Mobile: cartões empilhados no lugar de tabelas.
- `overflow-x: hidden` e `overscroll-behavior-y: none` no `body`; `touch-action: manipulation` em botões/links; `-webkit-tap-highlight-color: transparent`.

---

## 6. Componentes base

Construídos com **Radix** (acessibilidade) + **CVA** (variantes) + `cn()` (clsx + tailwind-merge).

- **Button** — variantes `default · accent · secondary · outline · ghost · destructive · destructive-soft`; tamanhos `default h-11 · sm h-9 · lg h-12 · icon 44 · icon-sm 36`; prop `loading` (spinner + desabilita).
- **Input / Select / Field** — `Field` junta rótulo, controle, dica e erro; altura 44 px; borda `input`; foco com anel `ring`.
- **Card** — `rounded-lg border bg-card shadow-soft`; `CardHeader` (título + ação à direita), `CardContent`.
- **Badge** com `tone` (`success|warning|destructive|info|neutral`) usando as cores `-soft` de fundo; **StatusBadge** mapeia status de domínio → tom.
- **Switch**, **Chip** (filtro selecionável), **Skeleton**.
- **EmptyState** (ícone num círculo `muted`, título, descrição, ação) e **ErrorState** (`role="alert"`, "Tentar novamente").
- **ConfirmDialog** para ações destrutivas ou irreversíveis (nunca `window.confirm`).
- **Toasts** com **sonner**; mensagens de erro passam por um tradutor (`explainError`) para pt-BR amigável, sem vazar texto técnico.
- **Ícones:** `lucide-react`, traço 2 (2,4 quando ativo), `aria-hidden` quando decorativo. Nunca emoji.
- **Sheet** — único componente para formulários/detalhes: **mobile = bottom sheet** (`max-h-[92dvh]`, cantos 1,5 rem, arrastar para baixo fecha, `pb-safe`), **desktop = painel à direita** (`max-w-lg`). Rodapé fixo com o botão principal em `size="lg"` largura total.
- **KPI** — cartão `min-h-[132px]` com rótulo, valor, variação (↗/↘ colorida) e sparkline (Recharts `AreaChart`; id do gradiente com `useId`, sem espaços). Tom `hero` (fundo sidebar), `warn` e `default`.

---

## 7. Navegação mobile (o que tira o ar de "feito por IA")

1. **Pílula flutuante** no rodapé: `glass`, `rounded-full`, `shadow-float`, `max-w-md`, margem `1rem` + safe-area.
2. **Encolhe ao rolar para baixo** (some o rótulo, altura 54 → 44 px) e volta ao rolar para cima.
3. **Indicador ativo animado** (`layoutId`, spring) que **acompanha o dedo** durante o swipe entre abas.
4. **Ícone "quica"** ao ativar (`scale [0.7,1.25,1]`, `rotate [0,-10,0]`).
5. **"Mais" expande a própria pílula** num menu em grade 3×N (cantos 28 px), com overlay desfocado.
6. **Long-press** (≈ 450 ms) numa aba abre atalhos contextuais (ex.: Pedidos → "Novo pedido", "Pendentes").
7. **Swipe horizontal** troca de aba; **swipe da borda esquerda** volta (ou abre o drawer nas telas raiz).
8. **Título grande** que vira barra compacta com `glass` ao rolar (`IntersectionObserver`); raiz tem ☰ (abre drawer), telas internas têm `‹` voltar.
9. **Busca embaixo** (acima da pílula) nas listas — alcança com o polegar; no desktop vira campo no topo + `Ctrl+K`.
10. **FAB** contextual por tela (ex.: "Novo pedido"), subindo quando há busca embaixo para não sobrepor.
11. **Drawer lateral** para itens secundários (empresas, configurações, sair).
12. Respeitar `prefers-reduced-motion` em todos os itens acima.

---

## 8. Padrões de tela

- **Dashboard:** KPIs (1 em destaque `hero`) → gráficos (linha/área de vendas, barras, rosca de status) → listas "precisa de atenção" (estoque baixo, atrasados). Variação vs. período anterior sempre visível.
- **Lista + detalhe:** lista com filtros em `Chip`s rolando na horizontal (`scrollbar-none`), busca, ordenação; clicar abre página de detalhe (ou Sheet quando é edição curta).
- **Kanban** (desktop) com `dnd-kit`; no mobile, a mesma informação como lista filtrada por status.
- **Detalhe de pedido:** *stepper* de status (`grid-cols-5`, conectores finos), linha do tempo de eventos, ações condicionadas ao papel e ao status; cabeçalho próprio para impressão (`data-no-print` nos controles).
- **Formulários:** `react-hook-form` + `zod`; erro por campo logo abaixo; botão principal no rodapé do Sheet; máscara/formatos pt-BR.
- **Importar/exportar CSV** com proteção contra *CSV injection* (prefixar `'` em células começando com `= + - @`).
- **Troca de organização/empresa:** seletor no topo da sidebar (Radix Dropdown) + lista no drawer mobile + cartão em Configurações; renomear por lápis em cada empresa (Sheet).
- **Indicador de sincronização** (online · sincronizando · offline) no cabeçalho e banner quando offline.
- **Papéis (RBAC) na UI:** esconder/desabilitar o que o papel não pode, **mas a regra real vive no banco (RLS)**.

---

## 9. Dados, estado e PWA (convenções que sustentam a UI)

- **TanStack Query** com `networkMode: 'offlineFirst'`; chaves sempre incluem `orgId`; invalidar via Realtime.
- **Zustand** só para UI persistida (tema, matiz, sidebar, gaveta aberta).
- **PWA:** `vite-plugin-pwa` (`generateSW`), `NetworkFirst` para `/rest/v1/`, ícones gerados de um único SVG (`scripts/gen-icons.mjs`), `theme_color`/`background_color` da paleta.
- **Segurança de front:** só chave pública (anon/publishable) no cliente; cabeçalhos CSP/HSTS/`X-Frame-Options` em `netlify.toml`; nenhum segredo no repositório.

---

## 10. Qualidade (parte do design system)

- `tsc` + ESLint + Prettier sem avisos (`npm run verify`).
- **Vitest:** paleta (fórmula + contraste AA), regras de negócio, CSV, formatação.
- **Playwright smoke:** todas as rotas × 5 larguras, sem rolagem horizontal; pílula mobile; `Ctrl+K`.
- **Teste de banco** (PGlite) para RLS, isolamento entre empresas e integridade de estoque.
- Seed apenas com **dados fictícios**; nunca dados reais de clientes.

---

## 11. Checklist para aplicar em um projeto novo

1. Instalar: `tailwindcss@4`, `@fontsource-variable/inter`, `@radix-ui/*`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `framer-motion`, `sonner`, `zustand`.
2. Copiar `src/index.css` (tokens + utilitários `tnum`, `pb-safe`, `glass`, `scrollbar-none`, `.skeleton`).
3. Copiar `src/lib/palette.ts`, `theme.ts` e chamar `applyPalette` no boot (antes de renderizar) e ao mudar tema/matiz. Copiar `palette.test.ts`.
4. Copiar `components/ui/*` e `components/shared.tsx`; ajustar só textos/ícones.
5. Montar o `AppShell` (sidebar ≥ lg, pílula < lg, `PageHeader`, drawer, FAB).
6. Definir os status do domínio em um mapa `STATUS_LABEL` / `STATUS_TONE` para o `StatusBadge`.
7. Escolher a matiz da marca (ou deixar 220) e conferir os testes de contraste.
8. Adicionar o smoke de responsividade (5 larguras) antes de publicar.
9. Revisar contra os princípios da seção 1 — se algo parece "template", troque por gesto/microinteração específica do produto.

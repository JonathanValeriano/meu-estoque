import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/layout/PageHeader'
import { SECONDARY } from '@/components/layout/nav'

export default function More() {
  return (
    <>
      <PageHeader title="Mais" />
      <ul className="grid grid-cols-2 gap-3">
        {SECONDARY.map((s) => (
          <li key={s.to}>
            <Link
              to={s.to}
              className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-lg border bg-card p-4 text-sm font-semibold shadow-soft active:scale-[0.98]"
            >
              <s.icon className="size-6 text-primary dark:text-accent" aria-hidden />
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

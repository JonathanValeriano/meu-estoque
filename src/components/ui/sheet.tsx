import * as React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { motion, useDragControls, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useIsDesktop } from '@/hooks/use-media'

/**
 * Mobile: bottom sheet com arrastar-para-fechar. Desktop (≥ lg): painel lateral à direita.
 * Todos os formulários do app usam este componente.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
  className?: string
}) {
  const desktop = useIsDesktop()
  const reduce = useReducedMotion()
  const controls = useDragControls()

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.18 }}
          />
        </Dialog.Overlay>
        <Dialog.Content asChild aria-describedby={description ? undefined : undefined}>
          <motion.div
            className={cn(
              'fixed z-50 flex flex-col bg-card text-card-foreground shadow-float outline-none',
              desktop
                ? 'inset-y-0 right-0 w-full max-w-lg border-l'
                : 'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[1.5rem] border-t pb-safe',
              className,
            )}
            initial={desktop ? { x: '100%' } : { y: '100%' }}
            animate={desktop ? { x: 0 } : { y: 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', damping: 34, stiffness: 380 }}
            drag={desktop ? false : 'y'}
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onOpenChange(false)
            }}
          >
            {!desktop && (
              <div
                className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center"
                onPointerDown={(e) => controls.start(e)}
                aria-hidden
              >
                <span className="h-1.5 w-10 rounded-full bg-border" />
              </div>
            )}
            <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-1 lg:pt-5">
              <div className="min-w-0">
                <Dialog.Title className="text-lg font-bold tracking-tight">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-0.5 text-sm text-muted-foreground">
                    {description}
                  </Dialog.Description>
                ) : (
                  <Dialog.Description className="sr-only">{title}</Dialog.Description>
                )}
              </div>
              <Dialog.Close
                className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label="Fechar"
              >
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
            {footer && <div className="border-t bg-card px-5 py-3">{footer}</div>}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

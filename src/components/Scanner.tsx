import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff } from 'lucide-react'

interface Detector {
  detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]>
}
declare global {
  interface Window {
    BarcodeDetector?: { new (o?: { formats: string[] }): Detector }
  }
}

/**
 * Leitor de código de barras pela câmera.
 * 1º BarcodeDetector (nativo, Chrome/Android); 2º fallback @zxing (carregado sob demanda).
 */
export function Scanner({ onDetect, onClose }: { onDetect: (code: string) => void; onClose?: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState<string | null>(null)
  const last = useRef({ code: '', at: 0 })

  useEffect(() => {
    let stream: MediaStream | undefined
    let stopped = false
    let stopZxing: (() => void) | undefined
    const emit = (code: string) => {
      const now = Date.now()
      if (code === last.current.code && now - last.current.at < 2000) return
      last.current = { code, at: now }
      navigator.vibrate?.(40)
      onDetect(code)
    }
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error('Este navegador não permite acessar a câmera (use HTTPS).')
        if (window.BarcodeDetector) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          })
          if (stopped || !video.current) return
          video.current.srcObject = stream
          await video.current.play()
          const det = new window.BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
          })
          const tick = async () => {
            if (stopped || !video.current) return
            try {
              const r = await det.detect(video.current)
              if (r[0]?.rawValue) emit(r[0].rawValue)
            } catch {
              /* frame ainda não pronto */
            }
            setTimeout(tick, 200)
          }
          void tick()
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser')
          const reader = new BrowserMultiFormatReader()
          const controls = await reader.decodeFromConstraints(
            { video: { facingMode: { ideal: 'environment' } } },
            video.current!,
            (res) => res && emit(res.getText()),
          )
          stopZxing = () => controls.stop()
        }
      } catch (e) {
        setErr(
          e instanceof Error && e.name === 'NotAllowedError'
            ? 'Permissão da câmera negada. Libere nas configurações do navegador.'
            : e instanceof Error
              ? e.message
              : 'Não foi possível abrir a câmera.',
        )
      }
    })()
    return () => {
      stopped = true
      stopZxing?.()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onDetect])

  if (err)
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-2 rounded-lg bg-muted p-6 text-center text-sm"
      >
        <CameraOff className="size-6 text-muted-foreground" />
        {err}
        {onClose && (
          <button className="font-semibold text-primary underline" onClick={onClose}>
            Digitar manualmente
          </button>
        )}
      </div>
    )
  return (
    <div className="relative overflow-hidden rounded-xl bg-black">
      <video
        ref={video}
        muted
        playsInline
        className="aspect-[4/3] w-full object-cover"
        aria-label="Câmera para leitura de código de barras"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[12%] top-1/2 h-0.5 -translate-y-1/2 bg-accent shadow-[0_0_12px_var(--accent)]"
      />
      <p className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-white">
        <Camera className="size-3.5" /> Aponte para o código de barras
      </p>
      {onClose && (
        <button
          onClick={onClose}
          className="absolute right-2 top-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white"
        >
          Fechar
        </button>
      )}
    </div>
  )
}

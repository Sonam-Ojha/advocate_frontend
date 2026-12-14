import { create } from 'qrcode'
import { useMemo } from 'react'

const QUIET = 4

/**
 * Phase 19 (D1): the two-factor QR code, drawn in the browser from the `otpauth://` URI (the `qrcode` package, offline; the
 * secret never leaves the page). Dark modules on a light square in both themes (the sidebar tokens do not change with the
 * theme), with the quiet zone scanners need.
 */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const modules = create(value, { errorCorrectionLevel: 'M' }).modules
    const parts: string[] = []
    for (let row = 0; row < modules.size; row++) {
      for (let col = 0; col < modules.size; col++) {
        if (modules.get(row, col)) parts.push(`M${col + QUIET} ${row + QUIET}h1v1h-1z`)
      }
    }
    return { size: modules.size + QUIET * 2, path: parts.join('') }
  }, [value])

  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={className ?? 'h-48 w-48 rounded-control'} shapeRendering="crispEdges" data-testid="two-factor-qr">
      <rect width={size} height={size} className="fill-sidebar-foreground" />
      <path d={path} className="fill-sidebar" />
    </svg>
  )
}

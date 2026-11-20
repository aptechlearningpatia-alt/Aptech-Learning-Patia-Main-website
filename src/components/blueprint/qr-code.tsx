/**
 * A QR code drawn from `qrPath()` (dark modules only). The caller supplies the light
 * background and quiet zone (padding) and names the control around it; the drawing is decoration.
 */
export function QrCode({
  size,
  path,
  className,
}: {
  size: number
  path: string
  className?: string
}) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={path} />
    </svg>
  )
}

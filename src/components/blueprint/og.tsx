import { BRAND_MARK } from './brand-mark'
import { HEX, PROGRAMME_HEX } from './palette'

/**
 * Shared artwork for generated images (Open Graph cards, app icons).
 * Rendered by next/og (Satori), so styles are inline and flexbox-only.
 */
const C = HEX

/** The brand mark as plain SVG (Satori can't use CSS classes). */
function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <circle {...BRAND_MARK.start} fill={C.yellow} />
      <path
        d={BRAND_MARK.route}
        fill="none"
        stroke={C.yellow}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <circle {...BRAND_MARK.goal} fill="none" stroke={C.yellow} strokeWidth={3} />
    </svg>
  )
}

/** 1200×630 social card on black: the brand, a big title, up to three facts and the four programme colours along the foot. */
export function OgCard({
  brand,
  title,
  kicker,
  facts,
}: {
  brand: string
  title: string
  kicker?: string
  facts?: string[]
}) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '64px 72px 0',
        color: C.bandInk,
        backgroundColor: C.black,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', fontSize: 38, fontWeight: 700 }}>
        <Mark size={52} />
        <div style={{ display: 'flex', marginLeft: 16 }}>{brand}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto' }}>
        {kicker && (
          <div style={{ display: 'flex', fontSize: 28, color: C.yellow, marginBottom: 18 }}>
            {kicker}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            fontSize: title.length > 40 ? 68 : 84,
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: -2,
            maxWidth: 1040,
          }}
        >
          {title}
        </div>
        {facts && (
          <div
            style={{
              display: 'flex',
              marginTop: 32,
              fontSize: 30,
              fontWeight: 600,
              color: C.bandInkSoft,
            }}
          >
            {facts.join('   |   ')}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', height: 14, margin: '56px -72px 0' }}>
        {PROGRAMME_HEX.map((colour) => (
          <div key={colour} style={{ display: 'flex', flexGrow: 1, backgroundColor: colour }} />
        ))}
      </div>
    </div>
  )
}

/** Square app icon: the yellow route mark on black (inside the maskable safe zone). */
export function AppIcon({ size }: { size: number }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.black,
      }}
    >
      <Mark size={Math.round(size * 0.58)} />
    </div>
  )
}

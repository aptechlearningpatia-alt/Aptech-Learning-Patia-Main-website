import { LOGO_PAW_PNG, LOGO_PNG } from './logo-data'
import { HEX, PROGRAMME_HEX } from './palette'

/**
 * Shared artwork for generated images (Open Graph cards, app icons).
 * Rendered by next/og (Satori), so styles are inline and flexbox-only.
 */
const C = HEX

/** The logo at a given height (Satori draws images only from data, with explicit sizes). */
function Logo({ height }: { height: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/og renders plain elements only
    <img
      src={LOGO_PNG.src}
      alt=""
      width={Math.round((height * LOGO_PNG.width) / LOGO_PNG.height)}
      height={height}
    />
  )
}

/** 1200×630 social card on black: the logo, a big title, up to three facts and the four programme colours along the foot. */
export function OgCard({
  title,
  kicker,
  facts,
}: {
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
        <Logo height={84} />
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

/** Square app icon: the logo's paw on black (inside the maskable safe zone). */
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
      {/* eslint-disable-next-line @next/next/no-img-element -- next/og renders plain elements only */}
      <img
        src={LOGO_PAW_PNG.src}
        alt=""
        width={Math.round(size * 0.8)}
        height={Math.round(size * 0.8)}
      />
    </div>
  )
}

import type { ProgrammeArt as Art } from '@/modules/catalog/programmes'

/**
 * A programme's illustration as SVG content for a `0 0 120 70` box: a
 * network (AI), bars and a trend line (data), code and a window (full stack)
 * a cloud over servers (cloud) or stacked layers (any subject, D144). Everything is drawn in `currentColor`, so
 * the colour comes from the surrounding text colour (usually `text-tone`).
 */
export function ProgrammeGlyph({ art }: { art: Art }) {
  switch (art) {
    case 'network':
      return (
        <>
          <g stroke="currentColor" strokeWidth={1.2} opacity={0.8}>
            <path d="M10 15L60 10M10 15L60 35M10 15L60 60M10 55L60 10M10 55L60 35M10 55L60 60M60 10L110 35M60 35L110 35M60 60L110 35" />
          </g>
          <g fill="currentColor">
            <circle cx={10} cy={15} r={5} />
            <circle cx={10} cy={55} r={5} />
            <circle cx={60} cy={10} r={5} />
            <circle cx={60} cy={35} r={5} />
            <circle cx={60} cy={60} r={5} />
            <circle cx={110} cy={35} r={7} />
          </g>
        </>
      )
    case 'chart':
      return (
        <>
          <g fill="currentColor">
            <rect x={4} y={40} width={14} height={28} rx={3} />
            <rect x={24} y={26} width={14} height={42} rx={3} />
            <rect x={44} y={34} width={14} height={34} rx={3} />
            <rect x={64} y={14} width={14} height={54} rx={3} />
          </g>
          <path
            d="M86 52L96 38L104 44L116 18"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )
    case 'code':
      return (
        <>
          <text
            x={0}
            y={22}
            className="font-mono"
            fontSize={20}
            fontWeight={600}
            fill="currentColor"
          >
            &lt;/&gt;
          </text>
          <g fill="currentColor">
            <rect x={0} y={34} width={60} height={6} rx={3} />
            <rect x={12} y={46} width={80} height={6} rx={3} opacity={0.6} />
            <rect x={12} y={58} width={44} height={6} rx={3} opacity={0.4} />
          </g>
          <rect
            x={74}
            y={4}
            width={44}
            height={30}
            rx={5}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          />
        </>
      )
    case 'cloud':
      return (
        <>
          <path
            d="M30 34h34a12 12 0 0 0 1-24 18 18 0 0 0-34 4 10 10 0 0 0-1 20z"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
          />
          <path d="M20 34v16M47 34v26M74 34v16" stroke="currentColor" strokeWidth={2} />
          <g fill="currentColor">
            <rect x={12} y={50} width={16} height={12} rx={3} />
            <rect x={39} y={58} width={16} height={12} rx={3} />
            <rect x={66} y={50} width={16} height={12} rx={3} />
          </g>
        </>
      )
    case 'general':
      return (
        <>
          <path d="M60 4L112 22L60 40L8 22Z" fill="currentColor" />
          <path
            d="M8 36L60 54L112 36M8 50L60 68L112 50"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.7}
          />
        </>
      )
  }
}

/** A programme's illustration (decorative). Size and colour it with classes, e.g. `text-tone`. */
export function ProgrammeArt({ art, className }: { art: Art; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 70" fill="none" className={className}>
      <ProgrammeGlyph art={art} />
    </svg>
  )
}

import { type ReactNode, useId } from 'react'

import type { ProgrammeArt as Art } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'

/** A block seen slightly from above and the right: a front face, a lit top and a shaded side. */
function Block({
  x,
  y,
  w,
  h,
  d = 10,
  front,
  top,
  side,
}: {
  x: number
  y: number
  w: number
  h: number
  /** Depth of the top and side faces. */
  d?: number
  front: string
  top: string
  side: string
}) {
  const lift = d / 2
  return (
    <g>
      <path d={`M${x} ${y}l${d} ${-lift}h${w}l${-d} ${lift}z`} fill={top} />
      <path d={`M${x + w} ${y}l${d} ${-lift}v${h}l${-d} ${lift}z`} fill={side} />
      <rect x={x} y={y} width={w} height={h} fill={front} />
    </g>
  )
}

/** A small learner: a round head with hair, a soft body and one raised arm. Drawn with its feet at (x, y). */
function Learner({
  x,
  y,
  skin,
  shirt,
  arm = 'M6 -17q9 -5 13 -15',
}: {
  x: number
  y: number
  skin: string
  shirt: string
  /** The raised arm's path, from the shoulder. */
  arm?: string
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={0} cy={1} rx={12} ry={3} fill="var(--art-ink)" opacity={0.28} />
      <path d={arm} stroke={skin} strokeWidth={4.5} strokeLinecap="round" fill="none" />
      <rect x={-8.5} y={-24} width={17} height={25} rx={8.5} fill={shirt} />
      <circle cx={0} cy={-32} r={8} fill={skin} />
      <path d="M-8 -33a8 8 0 0 1 16 0c-4 -4 -11 -5 -16 0z" fill="var(--art-ink)" />
      <circle cx={3} cy={-31} r={1} fill="var(--art-ink)" />
    </g>
  )
}

/** A four-point sparkle, for a little life in an empty corner. */
function Sparkle({ x, y, r = 5 }: { x: number; y: number; r?: number }) {
  const k = r * 0.28
  return (
    <path
      className="art-pulse"
      d={`M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}z`}
      fill="var(--art-sun)"
    />
  )
}

const WARM = 'var(--art-skin-warm)'
const DEEP = 'var(--art-skin-deep)'

/** AI: a learner chats with a friendly robot while a small network of ideas floats by. */
function NetworkScene({ glow }: { glow: string }) {
  return (
    <>
      <g className="art-float-slow">
        <path
          d="M246 34L272 50M246 34L262 70M272 50L262 70M272 50L294 40"
          stroke="var(--art-light)"
          strokeWidth={1.6}
          opacity={0.7}
        />
        <circle cx={246} cy={34} r={6} fill="var(--art-sun)" />
        <circle cx={272} cy={50} r={8} fill="var(--art-cream)" />
        <circle cx={262} cy={70} r={5} fill="var(--art-light)" />
        <circle cx={294} cy={40} r={4.5} fill="var(--art-sun)" className="art-pulse" />
      </g>

      <ellipse cx={166} cy={124} rx={44} ry={6} fill="var(--art-ink)" opacity={0.3} />
      <g className="art-float">
        <path d="M166 36v-12" stroke="var(--art-cream)" strokeWidth={3} strokeLinecap="round" />
        <circle cx={166} cy={21} r={5.5} fill="var(--art-sun)" className="art-pulse" />
        <path d="M204 46l10 -5v48l-10 5z" fill="var(--art-deep)" opacity={0.55} />
        <rect x={128} y={36} width={76} height={64} rx={18} fill={`url(#${glow})`} />
        <rect x={139} y={50} width={54} height={26} rx={13} fill="var(--art-ink)" />
        <g className="art-blink">
          <circle cx={156} cy={63} r={5} fill="var(--art-sun)" />
          <circle cx={176} cy={63} r={5} fill="var(--art-sun)" />
        </g>
        <path
          d="M154 86q12 8 24 0"
          stroke="var(--art-ink)"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
        <rect x={119} y={58} width={9} height={20} rx={4.5} fill="var(--art-light)" />
      </g>

      <g className="art-pop">
        <path
          d="M44 34h46a9 9 0 0 1 9 9v14a9 9 0 0 1 -9 9h-24l-10 9v-9h-12a9 9 0 0 1 -9 -9v-14a9 9 0 0 1 9 -9z"
          fill="var(--art-cream)"
        />
        <circle cx={55} cy={50} r={3.2} fill="var(--art-tone)" />
        <circle cx={67} cy={50} r={3.2} fill="var(--art-tone)" />
        <circle cx={79} cy={50} r={3.2} fill="var(--art-tone)" />
      </g>
      <Learner x={62} y={124} skin={WARM} shirt="var(--art-sun)" />
      <Sparkle x={108} y={24} r={6} />
    </>
  )
}

/** Data science: bars rise like steps and a learner plants a flag on the tallest. */
function ChartScene() {
  const bars = [
    { x: 92, h: 30 },
    { x: 130, h: 48 },
    { x: 168, h: 40 },
    { x: 206, h: 68 },
  ]
  return (
    <>
      <ellipse cx={170} cy={125} rx={110} ry={7} fill="var(--art-ink)" opacity={0.28} />
      {bars.map((bar, i) => (
        <g
          key={bar.x}
          className={i === 3 ? undefined : 'art-grow'}
          style={{ animationDelay: `${i * 0.25}s` }}
        >
          <Block
            x={bar.x}
            y={122 - bar.h}
            w={26}
            h={bar.h}
            front={i === 3 ? 'var(--art-sun)' : 'var(--art-light)'}
            top="var(--art-cream)"
            side={i === 3 ? 'var(--art-sun-deep)' : 'var(--art-tone)'}
          />
        </g>
      ))}
      <path
        d="M66 98C112 90 150 64 196 42"
        stroke="var(--art-cream)"
        strokeWidth={2.5}
        strokeDasharray="1 7"
        strokeLinecap="round"
        className="art-flow"
      />
      <path d="M236 50v-32" stroke="var(--art-cream)" strokeWidth={2.5} strokeLinecap="round" />
      <path d="M236 18l20 6l-20 8z" fill="var(--art-sun)" className="art-pop" />
      <Learner x={222} y={50} skin={DEEP} shirt="var(--art-cream)" arm="M6 -17q6 -2 8 -8" />
      <Sparkle x={56} y={40} r={7} />
      <Sparkle x={286} y={86} r={5} />
    </>
  )
}

/** Data analyst: a learner studies a dashboard through a magnifying glass. */
function DashboardScene() {
  const bars = [
    { x: 190, h: 18 },
    { x: 204, h: 30 },
    { x: 218, h: 24 },
    { x: 232, h: 40 },
  ]
  return (
    <>
      <ellipse cx={184} cy={126} rx={96} ry={6} fill="var(--art-ink)" opacity={0.28} />
      <g className="art-float-slow">
        <path d="M252 34l10 -5v74l-10 5z" fill="var(--art-deep)" opacity={0.55} />
        <rect x={112} y={30} width={140} height={82} rx={10} fill="var(--art-cream)" />
        <circle cx={124} cy={41} r={2.5} fill="var(--art-tone)" />
        <circle cx={133} cy={41} r={2.5} fill="var(--art-sun)" />
        <rect x={146} y={39} width={40} height={4} rx={2} fill="var(--art-light)" />

        <g transform="translate(152 78)">
          <circle r={19} fill="none" stroke="var(--art-light)" strokeWidth={10} />
          <g className="art-spin">
            <circle
              r={19}
              fill="none"
              stroke="var(--art-tone)"
              strokeWidth={10}
              strokeDasharray="52 120"
            />
            <circle
              r={19}
              fill="none"
              stroke="var(--art-sun)"
              strokeWidth={10}
              strokeDasharray="26 120"
              strokeDashoffset={-58}
            />
          </g>
        </g>

        {bars.map((bar, i) => (
          <rect
            key={bar.x}
            x={bar.x}
            y={102 - bar.h}
            width={9}
            height={bar.h}
            rx={3}
            fill={i === 3 ? 'var(--art-sun)' : 'var(--art-tone)'}
            className="art-grow"
            style={{ animationDelay: `${i * 0.2}s` }}
          />
        ))}
      </g>

      <Learner x={56} y={124} skin={WARM} shirt="var(--art-sun)" arm="M6 -17q8 0 14 6" />
      <g className="art-scan">
        <path d="M90 86l-12 16" stroke="var(--art-ink)" strokeWidth={5} strokeLinecap="round" />
        <circle cx={100} cy={72} r={16} fill="var(--art-cream)" opacity={0.35} />
        <circle cx={100} cy={72} r={16} fill="none" stroke="var(--art-ink)" strokeWidth={4.5} />
        <path
          d="M91 66q5 -6 12 -4"
          stroke="var(--art-cream)"
          strokeWidth={2.5}
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <Sparkle x={286} y={36} r={6} />
    </>
  )
}

/** Cloud: a learner works from the top of a cloud while data moves up from the servers. */
function CloudScene({ glow }: { glow: string }) {
  return (
    <>
      <ellipse cx={160} cy={128} rx={92} ry={5} fill="var(--art-ink)" opacity={0.28} />
      {[96, 148, 200].map((x, i) => (
        <g key={x}>
          <path
            d={`M${x + 16} 100V88`}
            stroke="var(--art-cream)"
            strokeWidth={2.5}
            strokeDasharray="2 6"
            strokeLinecap="round"
            className="art-flow"
            style={{ animationDelay: `${i * 0.3}s` }}
          />
          <Block
            x={x}
            y={104}
            w={32}
            h={20}
            d={8}
            front="var(--art-cream)"
            top="var(--art-light)"
            side="var(--art-tone)"
          />
          <rect x={x + 5} y={110} width={14} height={3} rx={1.5} fill="var(--art-light)" />
          <circle
            cx={x + 25}
            cy={117}
            r={2.2}
            fill="var(--art-sun)"
            className="art-pulse"
            style={{ animationDelay: `${i * 0.4}s` }}
          />
        </g>
      ))}

      <g className="art-float">
        <g transform="translate(0 10)">
          <g fill={`url(#${glow})`}>
            <circle cx={118} cy={58} r={17} />
            <circle cx={146} cy={46} r={23} />
            <circle cx={180} cy={50} r={20} />
            <circle cx={206} cy={60} r={15} />
            <rect x={104} y={54} width={116} height={21} rx={10.5} />
          </g>
          <Learner x={184} y={36} skin={DEEP} shirt="var(--art-sun)" arm="M6 -15q7 3 11 5" />
          <path d="M193 27h20l3 8h-26z" fill="var(--art-ink)" />
          <path d="M195 27h17l-2 -12h-17z" fill="var(--art-tone)" />
        </g>
      </g>
      <Sparkle x={60} y={38} r={7} />
      <Sparkle x={272} y={72} r={5} />
    </>
  )
}

/** Full stack: a learner builds a page, block by block, in a browser window. */
function CodeScene() {
  return (
    <>
      <ellipse cx={176} cy={126} rx={92} ry={6} fill="var(--art-ink)" opacity={0.28} />
      <g className="art-float-slow">
        <path d="M250 32l10 -5v78l-10 5z" fill="var(--art-deep)" opacity={0.55} />
        <rect x={106} y={28} width={144} height={86} rx={10} fill="var(--art-cream)" />
        <path d="M106 44v-6a10 10 0 0 1 10 -10h124a10 10 0 0 1 10 10v6z" fill="var(--art-ink)" />
        <circle cx={118} cy={36} r={2.5} fill="var(--art-sun)" />
        <circle cx={127} cy={36} r={2.5} fill="var(--art-light)" />
        <rect x={118} y={54} width={44} height={8} rx={4} fill="var(--art-tone)" />
        <rect x={130} y={68} width={70} height={8} rx={4} fill="var(--art-light)" />
        <rect x={130} y={82} width={40} height={8} rx={4} fill="var(--art-sun)" />
        <rect x={118} y={96} width={26} height={8} rx={4} fill="var(--art-tone)" />
        <rect x={176} y={81} width={3} height={10} fill="var(--art-ink)" className="art-blink" />
      </g>
      <g className="art-float">
        <Block
          x={268}
          y={62}
          w={26}
          h={18}
          d={8}
          front="var(--art-sun)"
          top="var(--art-cream)"
          side="var(--art-sun-deep)"
        />
      </g>
      <Learner x={62} y={124} skin={WARM} shirt="var(--art-sun)" />
      <Sparkle x={84} y={36} r={6} />
    </>
  )
}

/** Any other subject (D144): a learner stacks blocks into a growing tower of skills. */
function LayersScene() {
  return (
    <>
      <ellipse cx={180} cy={126} rx={96} ry={6} fill="var(--art-ink)" opacity={0.28} />
      <g className="art-float-slow">
        <Block
          x={150}
          y={98}
          w={90}
          h={22}
          front="var(--art-cream)"
          top="var(--art-light)"
          side="var(--art-deep)"
        />
        <Block
          x={162}
          y={70}
          w={66}
          h={20}
          front="var(--art-sun)"
          top="var(--art-cream)"
          side="var(--art-sun-deep)"
        />
        <Block
          x={174}
          y={44}
          w={42}
          h={18}
          front="var(--art-light)"
          top="var(--art-cream)"
          side="var(--art-deep)"
        />
      </g>
      <g className="art-float">
        <Block
          x={258}
          y={40}
          w={22}
          h={16}
          d={8}
          front="var(--art-sun)"
          top="var(--art-cream)"
          side="var(--art-sun-deep)"
        />
      </g>
      <Learner x={96} y={124} skin={DEEP} shirt="var(--art-tone)" />
      <Sparkle x={70} y={34} r={6} />
      <Sparkle x={292} y={96} r={5} />
    </>
  )
}

/**
 * A programme's card illustration (decorative): a small scene with a learner
 * in it, lit from the top left, in the programme's own colour. `art` picks
 * the scene; `variant` picks a second scene for an art that has one, so two
 * programmes with the same art still look different (data: bars, then a
 * dashboard). It fills its box: size the box, not the drawing. Motion is
 * gentle, CSS only, and stops with reduced motion (`.art-*` in globals.css).
 */
export function ProgrammeArt({
  art,
  tone,
  variant = 0,
  className,
}: {
  art: Art
  tone: SubjectTone
  variant?: number
  className?: string
}) {
  const id = useId()
  const sky = `${id}-sky`
  const glow = `${id}-glow`
  const scenes: Record<Art, ReactNode> = {
    network: <NetworkScene glow={glow} />,
    chart: variant % 2 ? <DashboardScene /> : <ChartScene />,
    cloud: <CloudScene glow={glow} />,
    code: <CodeScene />,
    general: <LayersScene />,
  }
  return (
    <svg
      aria-hidden
      data-art-tone={tone}
      viewBox="0 0 320 140"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--art-tone)" />
          <stop offset="1" stopColor="var(--art-deep)" />
        </linearGradient>
        <linearGradient id={glow} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="var(--art-cream)" />
          <stop offset="1" stopColor="var(--art-light)" />
        </linearGradient>
      </defs>
      <rect width={320} height={140} fill={`url(#${sky})`} />
      <circle cx={40} cy={10} r={70} fill="var(--art-light)" opacity={0.16} />
      <circle cx={300} cy={150} r={80} fill="var(--art-ink)" opacity={0.14} />
      {scenes[art]}
    </svg>
  )
}

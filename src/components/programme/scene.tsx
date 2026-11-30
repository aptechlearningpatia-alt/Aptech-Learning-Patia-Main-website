import type { CSSProperties } from 'react'

import type { ProgrammeArt } from '@/modules/catalog/programmes'

/** A transform as an inline style (computed per item; colours always come from tokens). */
const at = (transform: string, extra: CSSProperties = {}): CSSProperties => ({
  transform,
  ...extra,
})

/** AI & ML: a sphere of connected nodes around a glowing core. */
function Network() {
  const nodes = Array.from({ length: 14 }, (_, i) => ({
    y: (i % 2 ? -1 : 1) * (24 + (i % 5) * 24),
    a: i * (360 / 14),
    r: 120 + (i % 3) * 40,
    s: 12 + (i % 3) * 5,
  }))
  return (
    <div className="scene-3d scene-spin-slow">
      <span
        className="scene-node"
        style={{ width: 84, height: 84, margin: '-42px 0 0 -42px', background: 'var(--yellow)' }}
      />
      {[0, 60, 120].map((deg) => (
        <span
          key={deg}
          className="absolute top-1/2 left-1/2 rounded-full border border-[color-mix(in_srgb,var(--tone)_60%,transparent)]"
          style={at(`translate(-50%, -50%) rotateY(${deg}deg) rotateX(70deg)`, {
            width: 340,
            height: 340,
          })}
        />
      ))}
      {nodes.map((n, i) => (
        <span
          key={i}
          className="scene-node"
          style={at(`rotateY(${n.a}deg) translateZ(${n.r}px) translateY(${n.y}px)`, {
            width: n.s,
            height: n.s,
            margin: `${-n.s / 2}px 0 0 ${-n.s / 2}px`,
          })}
        />
      ))}
    </div>
  )
}

/** Data: a 3D bar chart on a grid, its bars growing in. */
function Chart() {
  const bars = [
    [-90, -40, 70],
    [-30, -40, 120],
    [30, -40, 90],
    [90, -40, 160],
    [-90, 40, 110],
    [-30, 40, 60],
    [30, 40, 140],
    [90, 40, 190],
  ] as const
  return (
    <div className="scene-3d scene-spin-slow">
      <span
        className="absolute top-1/2 left-1/2 rounded-2xl border border-[color-mix(in_srgb,var(--tone)_55%,transparent)] bg-[color-mix(in_srgb,var(--tone)_10%,transparent)]"
        style={at('translate(-50%, 40px) rotateX(90deg)', { width: 280, height: 200 })}
      />
      {bars.map(([x, z, h], i) =>
        [0, 90].map((turn) => (
          <span
            key={`${i}-${turn}`}
            className="absolute top-1/2 left-1/2"
            style={at(`translate3d(${x - 14}px, ${40 - h}px, ${z}px) rotateY(${turn}deg)`, {
              width: 28,
              height: h,
            })}
          >
            <span
              className="scene-bar inset-x-0 h-full"
              style={{ animationDelay: `${i * 0.12}s`, opacity: turn ? 0.75 : 1 }}
            />
          </span>
        )),
      )}
    </div>
  )
}

/** Cloud & DevOps: three platforms stacked and floating, one per cloud skill. */
function Cloud({ labels }: { labels: string[] }) {
  return (
    <div className="scene-3d" style={at('rotateX(58deg) rotateZ(-30deg)')}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="scene-plate flex items-end justify-end p-3"
          style={at(`translateZ(${i * 70 - 70}px)`, { animationDelay: `${-i * 1.2}s` })}
        >
          <span className="rounded-lg bg-paper-raised px-2.5 py-1 text-xs font-bold text-ink">
            {labels[i] ?? ''}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Full stack: stacked code windows. */
function Code() {
  return (
    <div className="scene-3d" style={at('rotateX(20deg) rotateY(-25deg)')}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="scene-plate flex flex-col gap-2 p-5"
          style={at(`translateZ(${i * 60 - 60}px)`, {
            animationDelay: `${-i}s`,
            height: 170,
            marginTop: -85,
          })}
        >
          {[70, 90, 55, 80].map((w, j) => (
            <span
              key={j}
              className="h-2 rounded bg-tone"
              style={{ width: `${w}%`, opacity: 0.5 + j * 0.12 }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Any subject (D144): three plain layers stacked and floating. */
function Layers() {
  return (
    <div className="scene-3d" style={at('rotateX(55deg) rotateZ(-30deg)')}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="scene-plate"
          style={at(`translateZ(${i * 70 - 70}px)`, {
            animationDelay: `${-i}s`,
            height: 200,
            marginTop: -100,
            opacity: 0.55 + i * 0.2,
          })}
        />
      ))}
    </div>
  )
}

/**
 * A programme's 3D scene (M36, D111): a centrepiece drawn from its art —
 * a node network for AI & ML, a bar chart for data, stacked cloud platforms
 * for Cloud & DevOps — with the programme's phases orbiting as chips. Purely
 * decorative (the phases are listed properly further down); it pauses on
 * hover and stands still with reduced motion.
 */
export function ProgrammeScene({
  art,
  phases,
  cloudLabels,
}: {
  art: ProgrammeArt
  phases: string[]
  /** Three short labels for the cloud platforms. */
  cloudLabels: string[]
}) {
  const step = 360 / Math.max(phases.length, 1)
  return (
    <div aria-hidden className="scene-stage mx-auto w-full max-w-[60rem] max-sm:scale-[0.72]">
      <span className="scene-floor" />
      {art === 'network' ? (
        <Network />
      ) : art === 'chart' ? (
        <Chart />
      ) : art === 'cloud' ? (
        <Cloud labels={cloudLabels} />
      ) : art === 'general' ? (
        <Layers />
      ) : (
        <Code />
      )}
      <div className="scene-3d scene-spin">
        {phases.map((title, i) => (
          <span
            key={title}
            className="scene-chip"
            style={at(`rotateY(${i * step}deg) translateZ(18rem)`)}
          >
            <span className="block font-mono text-[0.6875rem] text-tone-deep">
              {String(i + 1).padStart(2, '0')}
            </span>
            {title}
          </span>
        ))}
      </div>
    </div>
  )
}

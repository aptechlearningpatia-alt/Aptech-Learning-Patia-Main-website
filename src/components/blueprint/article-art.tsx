import { cn } from '@/lib/utils'
import type { ArticleArt as Art } from '@/modules/content/topics'

/** The colour behind each illustration; it fills the whole cover, the drawing stays centred. */
const BACKGROUND: Record<Art, string> = {
  path: 'bg-yellow',
  bars: 'bg-black',
  network: 'bg-night',
  chat: 'bg-red',
  code: 'bg-night-coral',
  cloud: 'bg-night-sky',
}

function Drawing({ art }: { art: Art }) {
  switch (art) {
    case 'path':
      return (
        <>
          <circle cx={240} cy={40} r={60} className="fill-black/8" />
          <path
            d="M30 140 C 90 140, 100 70, 160 70 S 230 30, 270 30"
            className="stroke-black"
            strokeWidth={5}
            strokeLinecap="round"
            fill="none"
          />
          <circle cx={30} cy={140} r={9} className="fill-black" />
          <circle cx={270} cy={30} r={12} className="fill-red" />
        </>
      )
    case 'bars':
      return (
        <>
          <g className="fill-teal">
            <rect x={40} y={90} width={30} height={50} rx={5} />
            <rect x={85} y={60} width={30} height={80} rx={5} />
            <rect x={130} y={75} width={30} height={65} rx={5} />
            <rect x={175} y={35} width={30} height={105} rx={5} />
          </g>
          <rect x={220} y={20} width={44} height={120} rx={5} className="fill-yellow" />
        </>
      )
    case 'network':
      return (
        <>
          <g className="stroke-violet" strokeWidth={1.5} opacity={0.7}>
            <path d="M60 50L150 85M60 120L150 85M150 85L240 50M150 85L240 120" />
          </g>
          <g className="fill-violet">
            <circle cx={60} cy={50} r={10} />
            <circle cx={60} cy={120} r={10} />
            <circle cx={240} cy={50} r={10} />
            <circle cx={240} cy={120} r={10} />
          </g>
          <circle cx={150} cy={85} r={18} className="fill-yellow" />
        </>
      )
    case 'chat':
      return (
        <>
          <g className="fill-yellow">
            <rect x={50} y={34} width={130} height={62} rx={18} />
            <path d="M74 96l-8 22 26-22z" />
          </g>
          <g className="fill-white">
            <rect x={130} y={80} width={120} height={54} rx={18} />
            <path d="M226 134l10 18-26-18z" />
          </g>
          <g className="fill-black">
            <rect x={70} y={56} width={70} height={7} rx={3.5} />
            <rect x={70} y={70} width={44} height={7} rx={3.5} />
            <rect x={150} y={100} width={76} height={7} rx={3.5} />
            <rect x={150} y={113} width={50} height={7} rx={3.5} />
          </g>
        </>
      )
    case 'code':
      return (
        <>
          <g className="stroke-coral" strokeWidth={3} fill="none">
            <rect x={40} y={30} width={220} height={110} rx={12} />
            <path d="M40 52h220" />
          </g>
          <g className="fill-coral">
            <circle cx={54} cy={41} r={4} />
            <circle cx={68} cy={41} r={4} />
            <rect x={60} y={68} width={90} height={8} rx={4} />
            <rect x={74} y={86} width={120} height={8} rx={4} opacity={0.6} />
            <rect x={74} y={104} width={70} height={8} rx={4} opacity={0.4} />
          </g>
          <rect x={200} y={68} width={40} height={52} rx={6} className="fill-yellow" />
        </>
      )
    case 'cloud':
      return (
        <>
          <path
            d="M110 78h80a26 26 0 0 0 2-52 38 38 0 0 0-72 8 22 22 0 0 0-10 44z"
            className="stroke-sky"
            strokeWidth={4}
            fill="none"
          />
          <path d="M100 78v28M150 78v42M200 78v28" className="stroke-sky" strokeWidth={3} />
          <g className="fill-sky">
            <rect x={84} y={106} width={32} height={24} rx={5} />
            <rect x={184} y={106} width={32} height={24} rx={5} />
          </g>
          <rect x={134} y={120} width={32} height={24} rx={5} className="fill-yellow" />
        </>
      )
  }
}

/**
 * An article cover drawn from the article's illustration choice, for
 * articles without a photo. Decorative; it fills its box. `fit="slice"`
 * fills the box with the drawing (cropping its edges), as on the blog's cards;
 * the default keeps the whole drawing in view.
 */
export function ArticleArt({
  art,
  fit = 'meet',
  className,
}: {
  art: Art
  fit?: 'meet' | 'slice'
  className?: string
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 300 170"
      preserveAspectRatio={`xMidYMid ${fit}`}
      className={cn('block size-full', BACKGROUND[art], className)}
    >
      <Drawing art={art} />
    </svg>
  )
}

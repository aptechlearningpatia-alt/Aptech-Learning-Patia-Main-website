import { TrendingDown, TrendingUp } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'
import type { ProgrammeArt } from '@/modules/catalog/programmes'

/*
 * Code, SQL, tool and cloud names below are part of the drawings (code and
 * product names, not copy or claims), so they are constants here. The words
 * around them come from the message catalog.
 */

/** Small sparklines in the dashboard tiles: a shape and a trend, never a figure (D68). */
const KPIS = [
  { key: 'revenue', d: 'M2 20 L14 16 L26 18 L38 11 L50 13 L62 6 L78 3', Trend: TrendingUp },
  { key: 'orders', d: 'M2 18 L14 19 L26 13 L38 15 L50 9 L62 10 L78 5', Trend: TrendingUp },
  { key: 'churn', d: 'M2 5 L14 8 L26 6 L38 12 L50 11 L62 16 L78 19', Trend: TrendingDown },
] as const

type Token = readonly [text: string, kind?: 'keyword' | 'name' | 'hook' | 'tag' | 'caret']

/** The React component in the full-stack editor, one line of tokens per row. */
const CODE: readonly (readonly Token[])[] = [
  [['export function', 'keyword'], [' '], ['JobCard', 'name'], ['({ job }) {']],
  [['  '], ['const', 'keyword'], [' summary = '], ['useAiSummary', 'hook'], ['(job.text);']],
  [['  '], ['return', 'keyword'], [' (']],
  [['    <'], ['article', 'tag'], ['>']],
  [['      <'], ['h3', 'tag'], ['>{job.title}</'], ['h3', 'tag'], ['>']],
  [['      <'], ['p', 'tag'], ['>{summary}</'], ['p', 'tag'], ['>'], ['▍', 'caret']],
  [['    </'], ['article', 'tag'], ['>']],
  [['  );']],
  [['}']],
]

const TOKEN_CLASS: Record<NonNullable<Token[1]>, string> = {
  keyword: 'text-tone-deep',
  name: 'text-yellow',
  hook: 'text-violet',
  tag: 'text-sky',
  caret: 'animate-blink text-yellow',
}

/** The cloud pipeline: tool, then the step it stands for. */
const STEPS = [
  { tool: 'git', step: 'commit' },
  { tool: 'docker', step: 'build' },
  { tool: 'ci', step: 'test' },
  { tool: 'k8s', step: 'deploy' },
] as const

const CLOUDS = ['AWS', 'Azure', 'Google Cloud'] as const

/** Capacity blocks under each cloud (decoration). */
const BLOCKS = ['bg-tone/70', 'bg-tone/45', 'bg-tone/70', 'bg-tone/30', 'bg-tone/70', 'bg-tone/45']

/** The input, hidden and output nodes of the neural network. */
const NODES = [
  [60, 80],
  [60, 180],
  [60, 280],
  [200, 50],
  [200, 140],
  [200, 230],
  [200, 310],
  [340, 70],
  [340, 180],
  [340, 290],
] as const

/**
 * The hero illustration a programme's record picks (`art`), drawn in its
 * colour (the hero's `data-tone`): a neural network (AI), an analytics
 * dashboard (data), a code editor and the app it builds (full stack) or a
 * deployment pipeline feeding three clouds (cloud). One named image each;
 * everything inside is decoration. Its few moving parts run a set number of
 * times after load, for under five seconds, and never for reduced motion. No
 * figures: the dashboard's tiles show a trend, not numbers (D68).
 */
export async function ProgrammeHeroArt({ art }: { art: ProgrammeArt }) {
  const t = await getTranslations('programme.art')
  switch (art) {
    case 'network':
      return (
        <div
          role="img"
          aria-label={t('network.label')}
          className="relative rounded-[1.75rem] border border-tone/25 bg-tone/6 p-4 sm:p-6"
        >
          <svg viewBox="0 0 520 360" aria-hidden className="block h-auto w-full">
            <g className="stroke-tone" strokeWidth={1} opacity={0.35}>
              <path d="M60 80L200 50M60 80L200 140M60 80L200 230M60 80L200 310M60 180L200 50M60 180L200 140M60 180L200 230M60 180L200 310M60 280L200 50M60 280L200 140M60 280L200 230M60 280L200 310" />
              <path d="M200 50L340 70M200 50L340 180M200 50L340 290M200 140L340 70M200 140L340 180M200 140L340 290M200 230L340 70M200 230L340 180M200 230L340 290M200 310L340 70M200 310L340 180M200 310L340 290" />
              <path d="M340 70L470 130M340 180L470 130M340 290L470 130M340 70L470 230M340 180L470 230M340 290L470 230" />
            </g>
            <path
              d="M60 180L200 140L340 180L470 130"
              fill="none"
              strokeWidth={2.5}
              strokeDasharray="4 10"
              className="animate-flow stroke-yellow"
            />
            <g className="fill-paper stroke-tone" strokeWidth={2.5}>
              {NODES.map(([cx, cy]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={11} />
              ))}
            </g>
            <circle
              cx={470}
              cy={130}
              r={20}
              className="origin-center animate-glow fill-tone opacity-35 [transform-box:fill-box]"
            />
            <circle cx={470} cy={130} r={12} className="fill-tone" />
            <circle cx={470} cy={230} r={12} strokeWidth={2.5} className="fill-paper stroke-tone" />
            <text x={36} y={340} fontSize={12} className="fill-ink-soft font-mono">
              {t('network.input')}
            </text>
            <text x={250} y={340} fontSize={12} className="fill-ink-soft font-mono">
              {t('network.hidden')}
            </text>
            <text x={446} y={270} fontSize={12} className="fill-ink-soft font-mono">
              {t('network.output')}
            </text>
          </svg>
          <p className="absolute top-3 right-3 rounded-[1rem] border border-rule bg-paper-raised px-3.5 py-3 text-[0.8125rem] sm:top-[1.125rem] sm:right-[1.125rem]">
            <span className="font-mono text-tone-deep">llm.generate()</span>
            <br />
            <span className="text-ink/90">{t('network.caption')}</span>
            <span className="animate-blink text-yellow">▍</span>
          </p>
        </div>
      )
    case 'chart':
      return (
        <div
          role="img"
          aria-label={t('chart.label')}
          className="grid grid-cols-3 gap-2 rounded-[1.75rem] border border-tone/30 bg-tone/6 p-3 sm:gap-3 sm:p-[1.125rem]"
        >
          {KPIS.map(({ key, d, Trend }) => (
            <div
              key={key}
              className="flex min-w-0 flex-col gap-2 rounded-[1rem] bg-paper-raised p-3 sm:p-3.5"
            >
              <span className="flex items-center justify-between gap-1.5">
                <span className="annot truncate text-[0.6875rem] text-ink-soft sm:text-[0.8125rem]">
                  {t(`chart.${key}`)}
                </span>
                <Trend aria-hidden className="size-3.5 shrink-0 text-tone-deep sm:size-4" />
              </span>
              {/* Stretched to the tile's width; the stroke keeps its thickness. */}
              <svg
                viewBox="0 0 80 24"
                preserveAspectRatio="none"
                aria-hidden
                className="h-8 w-full overflow-visible sm:h-9"
              >
                <path
                  d={d}
                  fill="none"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="stroke-tone"
                />
              </svg>
            </div>
          ))}
          <div className="col-span-2 rounded-[1rem] bg-paper-raised p-3 sm:p-3.5">
            <span className="annot text-ink-soft">{t('chart.byRegion')}</span>
            <svg viewBox="0 0 300 140" aria-hidden className="mt-2 block h-auto w-full">
              <g className="fill-tone">
                <rect x={10} y={70} width={34} height={60} rx={5} />
                <rect x={62} y={40} width={34} height={90} rx={5} />
                <rect x={114} y={86} width={34} height={44} rx={5} />
                <rect x={166} y={22} width={34} height={108} rx={5} />
                <rect x={218} y={56} width={34} height={74} rx={5} opacity={0.55} />
              </g>
              <path d="M10 130H290" className="stroke-rule" />
            </svg>
          </div>
          <div className="flex flex-col gap-2 rounded-[1rem] bg-paper-raised p-3 sm:p-3.5">
            <span className="annot text-ink-soft">{t('chart.forecast')}</span>
            <svg viewBox="0 0 120 120" aria-hidden className="h-auto w-full">
              <path
                d="M5 95 L30 80 L50 86 L70 55 L90 60"
                fill="none"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-ink"
              />
              <path
                d="M90 60 L115 30"
                fill="none"
                strokeWidth={3}
                strokeDasharray="5 5"
                strokeLinecap="round"
                className="stroke-tone"
              />
              <circle cx={115} cy={30} r={5} className="fill-tone" />
            </svg>
          </div>
          <div className="col-span-3 flex min-w-0 items-center gap-2.5 rounded-[0.875rem] bg-tone/14 px-3.5 py-3 text-[0.8125rem] sm:text-sm">
            <span className="annot shrink-0 text-tone-deep">sql&gt;</span>
            <span className="min-w-0 break-words">
              SELECT region, SUM(revenue) FROM sales GROUP BY region;
            </span>
          </div>
        </div>
      )
    case 'code':
      return (
        <div role="img" aria-label={t('code.label')} className="relative sm:pb-10">
          <div className="overflow-hidden rounded-[1.375rem] border border-tone/30 bg-paper-raised">
            <div className="flex items-center gap-2 border-b border-rule px-4 py-3">
              <span className="size-2.5 rounded-full bg-tone" />
              <span className="size-2.5 rounded-full bg-rule-strong" />
              <span className="size-2.5 rounded-full bg-rule-strong" />
              <span className="annot ml-2 text-ink-soft">src/JobCard.jsx</span>
            </div>
            <pre className="m-0 px-4 pt-4 pb-6 font-mono text-[0.6875rem] leading-[1.75] break-words whitespace-pre-wrap text-ink sm:px-5 sm:pt-[1.125rem] sm:pb-[1.625rem] sm:text-sm">
              {CODE.map((line, row) => (
                <span key={row}>
                  {row > 0 && '\n'}
                  {line.map(([text, kind], i) => (
                    <span key={i} className={kind ? TOKEN_CLASS[kind] : undefined}>
                      {text}
                    </span>
                  ))}
                </span>
              ))}
            </pre>
          </div>
          <div className="relative mt-3 flex w-full flex-col gap-2 rounded-[1.125rem] bg-ink p-3.5 text-paper shadow-lift sm:absolute sm:-right-1.5 sm:bottom-0 sm:mt-0 sm:w-[14.375rem]">
            <span className="text-[0.9375rem] font-bold">{t('code.role')}</span>
            <span className="text-xs text-rule-strong">{t('code.summary')}</span>
            <span className="h-[0.4375rem] w-[90%] rounded-full bg-paper/10" />
            <span className="h-[0.4375rem] w-[70%] rounded-full bg-paper/10" />
            <span className="self-start rounded-full bg-tone px-2.5 py-[0.3125rem] text-xs font-bold text-tone-ink">
              {t('code.save')}
            </span>
          </div>
        </div>
      )
    case 'cloud':
      return (
        <div
          role="img"
          aria-label={t('cloud.label')}
          className="flex flex-col gap-4 rounded-[1.75rem] border border-tone/30 bg-tone/5 p-4 sm:gap-[1.125rem] sm:p-6"
        >
          <div className="flex items-center">
            {STEPS.map((s, i) => (
              <span key={s.tool} className="flex flex-1 items-center last:flex-none">
                <span
                  className={cn(
                    'flex min-w-0 flex-col items-center gap-1.5 rounded-[0.875rem] border bg-paper-raised px-2 py-2.5 sm:min-w-[4.625rem] sm:px-2.5 sm:py-3',
                    i === 0
                      ? 'border-yellow/40'
                      : i === STEPS.length - 1
                        ? 'border-tone'
                        : 'border-tone/40',
                  )}
                >
                  <span
                    className={cn(
                      'annot text-[0.6875rem] sm:text-xs',
                      i === 0 ? 'text-yellow' : 'text-tone-deep',
                    )}
                  >
                    {s.tool}
                  </span>
                  <span className="text-xs font-semibold sm:text-[0.8125rem]">
                    {t(`cloud.${s.step}`)}
                  </span>
                </span>
                {i < STEPS.length - 1 && (
                  <span className="h-0.5 min-w-2 flex-1 bg-linear-to-r from-tone to-tone/20" />
                )}
              </span>
            ))}
          </div>
          <svg viewBox="0 0 460 70" aria-hidden className="block h-auto w-full">
            <path
              d="M420 0 C 420 40, 230 20, 230 60M420 0 C 420 40, 80 20, 80 60M420 0 C 420 40, 380 20, 380 60"
              fill="none"
              strokeWidth={2}
              strokeDasharray="4 10"
              className="animate-flow stroke-tone"
            />
          </svg>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {CLOUDS.map((name) => (
              <div
                key={name}
                className="flex min-w-0 flex-col gap-2.5 rounded-[1rem] border border-rule bg-paper-raised p-3 sm:p-3.5"
              >
                <span className="text-sm font-bold sm:text-base">{name}</span>
                {/* At the bottom, so the tiles line up when a name wraps on phones. */}
                <span className="mt-auto grid grid-cols-3 gap-[0.3125rem]">
                  {BLOCKS.map((block, i) => (
                    <span key={i} className={cn('h-4 rounded-[0.25rem]', block)} />
                  ))}
                </span>
                <span className="annot flex items-center gap-1.5 text-xs text-tone-deep">
                  <span className="size-1.5 rounded-full bg-tone" />
                  {t('cloud.healthy')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )
  }
}

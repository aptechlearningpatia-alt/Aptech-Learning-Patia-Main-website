import { getTranslations } from 'next-intl/server'

/**
 * How everyone's scores spread across ten bands (0–9 % … 90–100 %), with the
 * candidate's band outlined and labelled "You" — the label and outline carry
 * the meaning, the yellow repeats it. A table gives the same numbers to
 * screen readers.
 */
export async function ScoreChart({ buckets, mine }: { buckets: number[]; mine: number }) {
  const t = await getTranslations('evaluation')
  const W = 400
  const H = 190
  const top = 26
  const base = 160
  const slot = W / 10
  const bar = slot - 10
  const most = Math.max(1, ...buckets)
  const band = (b: number) => (b === 9 ? '90–100' : `${b * 10}–${b * 10 + 9}`)
  return (
    <figure className="flex flex-col gap-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-[40rem]"
        role="img"
        aria-labelledby="score-chart-caption"
      >
        <line x1="0" x2={W} y1={base} y2={base} className="stroke-rule-strong" strokeWidth="1" />
        {buckets.map((count, b) => {
          const h = count ? Math.max(3, ((base - top) * count) / most) : 0
          const x = b * slot + 5
          const isMine = b === mine
          return (
            <g key={b}>
              {h > 0 && (
                <rect
                  x={x}
                  y={base - h}
                  width={bar}
                  height={h}
                  rx="4"
                  className={isMine ? 'fill-yellow stroke-ink' : 'fill-ink/20'}
                  strokeWidth={isMine ? 2 : 0}
                />
              )}
              {isMine && (
                <text
                  x={x + bar / 2}
                  y={base - h - 8}
                  textAnchor="middle"
                  className="fill-ink text-[13px] font-semibold"
                >
                  {t('chartYou')}
                </text>
              )}
              <text
                x={x + bar / 2}
                y={base + 18}
                textAnchor="middle"
                className="fill-ink-soft font-mono text-[11px]"
              >
                {b * 10}
              </text>
            </g>
          )
        })}
      </svg>
      <figcaption id="score-chart-caption" className="text-sm text-ink-soft">
        {t('chartCaption')}
      </figcaption>
      <table className="sr-only">
        <caption>{t('chartTableCaption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('chartBand')}</th>
            <th scope="col">{t('chartPeople')}</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((count, b) => (
            <tr key={b}>
              <th scope="row">
                {band(b)} %{b === mine ? ` (${t('chartYou')})` : ''}
              </th>
              <td>{count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/**
 * Classes done so far as a slim progress bar in the course's tone. The
 * sentence carries the meaning; the bar repeats it at a glance.
 */
export function ClassProgress({
  done,
  total,
  label,
}: {
  done: number
  total: number
  label: string
}) {
  return (
    <div className="space-y-2">
      {total > 0 && (
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-paper-sunken">
          <div
            className="h-full origin-left rounded-full bg-tone"
            style={{ width: `${Math.round((Math.min(done, total) / total) * 100)}%` }}
          />
        </div>
      )}
      <p className="text-sm font-semibold">{label}</p>
    </div>
  )
}

/**
 * The profile's opening: the lede and the "On this page" jump links (board
 * chips, 40px high; they wrap onto several rows on a phone).
 */
export function ProfileIntro({
  lede,
  label,
  links,
}: {
  lede: string
  /** The nav's name ("On this page"). */
  label: string
  links: { href: string; label: string }[]
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <p className="max-w-[45rem] text-base leading-[1.55] text-ink-soft">{lede}</p>
      <nav aria-label={label}>
        <ul className="flex flex-wrap gap-2">
          {links.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className="inline-flex min-h-10 items-center rounded-full border border-rule bg-paper-raised px-3.5 text-sm font-semibold transition-colors duration-150 hover:border-rule-strong"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * The classes every profile section shares (the board's `.panel`: raised sheet, 24px padding;
 * text at the board's tight line height, not the body's 1.6).
 */
export const PANEL_CLASS =
  'sheet flex min-w-0 scroll-mt-6 flex-col gap-[1.125rem] p-6 leading-tight'

/**
 * The ID card column on the profile (the id-card part's IdCardPanel takes it as className): board
 * flex 1 1 340px, max 420px, sticky from 1100px when the window is tall enough.
 */
export const ID_COLUMN =
  'max-w-[26.25rem] flex-[1_1_21.25rem] [@media(min-width:1100px)_and_(min-height:50rem)]:sticky [@media(min-width:1100px)_and_(min-height:50rem)]:top-6'

/**
 * The head of a profile section: the black icon tile, the title and line under
 * it, and on the right an optional status and action (board `.tile` + title row).
 */
export function ProfilePanelHead({
  icon: Icon,
  titleId,
  title,
  description,
  status,
  actions,
}: {
  icon: LucideIcon
  titleId: string
  title: string
  description: string
  status?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden
          className="flex size-11 shrink-0 items-center justify-center rounded-[0.75rem] bg-black text-yellow"
        >
          <Icon className="size-[1.375rem]" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={titleId} className="text-[1.375rem] leading-[1.15]">
            {title}
          </h2>
          <p className="text-sm text-ink-soft">{description}</p>
        </div>
      </div>
      {(status || actions) && (
        <div className="flex flex-wrap items-center gap-2.5">
          {status}
          {actions}
        </div>
      )}
    </div>
  )
}

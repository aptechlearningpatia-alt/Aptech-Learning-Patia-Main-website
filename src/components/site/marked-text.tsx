import { titleParts } from '@/modules/content/page-content'

/**
 * Staff-written text with *starred* words in the accent colour (D141), e.g.
 * a title from Page content. The class colours the marked words.
 */
export function MarkedText({
  text,
  markClass = 'text-yellow',
}: {
  text: string
  markClass?: string
}) {
  return (
    <>
      {titleParts(text).map((part, i) =>
        part.mark ? (
          <span key={i} className={markClass}>
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  )
}

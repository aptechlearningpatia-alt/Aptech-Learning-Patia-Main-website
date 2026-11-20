/** Reading speed behind "N min read". */
export const WORDS_PER_MINUTE = 200

/** Minutes to read a Lexical rich-text value: words in its text nodes ÷ 200, rounded up, at least 1. */
export function readingMinutes(body: unknown): number {
  let words = 0
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    const { type, text, children } = node as { type?: unknown; text?: unknown; children?: unknown }
    if (type === 'text' && typeof text === 'string') {
      words += text.split(/\s+/).filter(Boolean).length
    }
    if (Array.isArray(children)) children.forEach(walk)
  }
  if (body && typeof body === 'object') walk((body as { root?: unknown }).root)
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
}

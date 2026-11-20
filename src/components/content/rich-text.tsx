import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { RichText as LexicalRichText } from '@payloadcms/richtext-lexical/react'

import { cn } from '@/lib/utils'

/** Staff-written rich text (articles, policies). */
export function RichText({ data, className }: { data: SerializedEditorState; className?: string }) {
  return <LexicalRichText data={data} className={cn('rich-text measure', className)} />
}

'use client'

import { Check, Copy, Download } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { Button } from '@/components/ui/button'

/** Download ID and Copy ID under the card, and one status line saying what happened (no toasts). */
export function IdCardActions({
  studentId,
  fileName,
  downloadHref,
}: {
  studentId: string
  fileName: string
  downloadHref: string
}) {
  const t = useTranslations('idCard')
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(studentId)
      setCopied(true)
      setMessage(t('copied', { id: studentId }))
    } catch {
      // Clipboard blocked: select the ID so it can be copied by hand.
      const id = document.getElementById('id-card-number')
      if (id) window.getSelection()?.selectAllChildren(id)
      setCopied(false)
      setMessage(t('copyFailed'))
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <Button
          asChild
          size="lg"
          variant="accent"
          className="flex-[1_1_10rem] text-[0.9375rem] font-bold"
        >
          <a
            href={downloadHref}
            download={fileName}
            onClick={() => setMessage(t('downloading', { file: fileName }))}
          >
            <Download aria-hidden className="size-[1.125rem]" />
            {t('download')}
          </a>
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="flex-[1_1_8.75rem] border-ink bg-paper-raised text-[0.9375rem] font-bold"
          onClick={copy}
        >
          {copied ? (
            <Check aria-hidden className="size-[1.125rem]" />
          ) : (
            <Copy aria-hidden className="size-[1.125rem]" />
          )}
          {copied ? t('copiedLabel') : t('copy')}
        </Button>
      </div>
      <p role="status" className="min-h-5 text-sm font-semibold text-ink">
        {message}
      </p>
    </>
  )
}

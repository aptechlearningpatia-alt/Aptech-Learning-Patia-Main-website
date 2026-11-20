'use client'

import { useTranslations } from 'next-intl'
import { useActionState } from 'react'

import { requestRefundAction, type RefundFormState } from '@/app/(frontend)/actions/checkout'
import { Button } from '@/components/ui/button'

import { FormAlert, TextAreaField } from './fields'

/** Ask to cancel a paid enrollment and get money back. */
export function RefundRequestForm({ reference }: { reference: string }) {
  const t = useTranslations('checkout.cancel')
  const [state, action, pending] = useActionState<RefundFormState, FormData>(requestRefundAction, {
    status: 'idle',
  })
  return (
    <form action={action} noValidate className="space-y-5">
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <input type="hidden" name="reference" value={reference} />
      <TextAreaField
        name="reason"
        label={t('reason')}
        maxLength={2000}
        defaultValue={state.status === 'error' ? state.reason : undefined}
        error={state.status === 'error' ? state.reasonError : undefined}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {t('submit')}
      </Button>
    </form>
  )
}

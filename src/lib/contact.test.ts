import { describe, expect, it } from 'vitest'

import { whatsappHref } from './contact'

describe('whatsappHref', () => {
  it('uses digits only and encodes the message', () => {
    expect(whatsappHref('+91 98765-43210', 'Hi & hello')).toBe(
      'https://wa.me/919876543210?text=Hi%20%26%20hello',
    )
    expect(whatsappHref('+919876543210')).toBe('https://wa.me/919876543210')
  })
})

/** wa.me link that opens a chat with a pre-filled message. Number in E.164 (+91…). */
export function whatsappHref(number: string, message?: string): string {
  const digits = number.replace(/\D/g, '')
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`
}

/** "+919876543210" → "+91 98765 43210"; any other number unchanged. */
export function formatIndianMobile(phone: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone)
  return m ? `+91 ${m[1]} ${m[2]}` : phone
}

/**
 * A number with all but its last four digits hidden, for showing back to the
 * person who typed it: "+91 ••••• •3210" (India) or "+••• ••• 0100" (elsewhere).
 */
export function maskedNumber(phone: string): string {
  const last4 = phone.replace(/\D/g, '').slice(-4)
  return /^\+91\d{10}$/.test(phone) ? `+91 ••••• •${last4}` : `+••• ••• ${last4}`
}

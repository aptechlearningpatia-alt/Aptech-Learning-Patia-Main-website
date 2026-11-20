/** Read emails caught by the local Mailpit server (http://localhost:8025). */
const MAILPIT = 'http://localhost:8025/api/v1'

export type MailpitMessage = {
  ID: string
  Subject: string
  To: { Address: string }[]
  Attachments?: { FileName: string; ContentType: string }[]
}

/** Messages sent to `address`, newest first. Optionally loads attachment lists. */
export async function mailpitMessages(
  address: string,
  { withAttachments = false } = {},
): Promise<MailpitMessage[]> {
  const response = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${address}"`)}`)
  if (!response.ok) throw new Error(`Mailpit search failed: ${response.status}`)
  const { messages } = (await response.json()) as { messages: MailpitMessage[] }
  if (!withAttachments) return messages
  return Promise.all(
    messages.map(async (m) => ({
      ...m,
      ...((await (await fetch(`${MAILPIT}/message/${m.ID}`)).json()) as MailpitMessage),
    })),
  )
}

/** The first link in the newest email to `address` whose path starts with `pathPrefix`. */
export async function mailpitLink(address: string, pathPrefix: string): Promise<string | null> {
  const [latest] = await mailpitMessages(address)
  if (!latest) return null
  const detail = (await (await fetch(`${MAILPIT}/message/${latest.ID}`)).json()) as { Text: string }
  const match = detail.Text.match(
    new RegExp(`https?://[^\\s"']*${pathPrefix.replace(/[/?]/g, '\\$&')}[^\\s"')\\]]*`),
  )
  return match ? match[0] : null
}

/** Plain-text body of the newest email to `address` with exactly this subject, or null if none has arrived. */
export async function mailpitText(address: string, subject: string): Promise<string | null> {
  const message = (await mailpitMessages(address)).find((m) => m.Subject === subject)
  if (!message) return null
  return ((await (await fetch(`${MAILPIT}/message/${message.ID}`)).json()) as { Text: string }).Text
}

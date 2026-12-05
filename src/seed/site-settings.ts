import type { Payload } from 'payload'

/**
 * Sample institute details, applied only while the contact email is still
 * empty, so real settings entered by an admin are never overwritten.
 * No WhatsApp number is seeded: a made-up number could belong to a real person.
 */
export async function seedSiteSettings(payload: Payload): Promise<void> {
  const current = await payload.findGlobal({ slug: 'site-settings', overrideAccess: true })
  if (current.contactEmail) {
    payload.logger.info('Seed: site settings already filled in — skipped.')
    return
  }
  await payload.updateGlobal({
    slug: 'site-settings',
    data: {
      instituteName: 'Aptech Learning',
      tagline:
        'Live online courses in programming, web development, data and cloud, with real projects and feedback.',
      contactEmail: 'aptechlearning@gmail.com',
      supportHours: 'Mon to Sat, 10 am to 7 pm IST',
      offlinePaymentInstructions:
        'Sample details: replace before going live. Pay by bank transfer to Aptech Learning Sample Account, account 000000000000, IFSC SMPL0000000, and put your enrollment reference in the payment note. Then reply to our email with a screenshot of the payment.',
    },
    overrideAccess: true,
  })
  payload.logger.info('Seed: site settings filled in with sample details.')
}

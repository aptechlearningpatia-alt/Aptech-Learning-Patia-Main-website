import type { ReactNode } from 'react'

import { AuthShell } from '@/components/site/auth-shell'

/**
 * The account pages (sign up, log in, email confirmation, password reset,
 * welcome) share the board's frame; it stays in place while moving between
 * them. Keep ACCOUNT_PAGES (components/site/own-chrome.ts) equal to the
 * folders here: it hides the site's header, footer and floating buttons.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthShell>{children}</AuthShell>
}

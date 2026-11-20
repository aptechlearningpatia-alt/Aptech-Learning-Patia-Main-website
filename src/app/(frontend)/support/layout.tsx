import { LearnerShell } from '@/components/learner/learner-shell'
import { getCurrentUser } from '@/modules/accounts/current-user'

/**
 * Help & support sits in the learner frame for students (M33 part 2, like the
 * profile); other roles and visitors keep the site's frame (ownChromeRoutes
 * switches the site's header, footer and floating buttons off for students only).
 */
export default async function SupportLayout({ children }: LayoutProps<'/support'>) {
  const user = await getCurrentUser()
  return user?.role === 'student' ? <LearnerShell>{children}</LearnerShell> : children
}

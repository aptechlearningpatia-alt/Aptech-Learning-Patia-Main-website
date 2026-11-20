import { LearnerShell } from '@/components/learner/learner-shell'

/** Every learner page sits in the learner shell (D83); visitors are sent to log in by the page itself. */
export default function DashboardLayout({ children }: LayoutProps<'/dashboard'>) {
  return <LearnerShell>{children}</LearnerShell>
}

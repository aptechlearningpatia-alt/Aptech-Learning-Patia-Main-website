import { permanentRedirect } from 'next/navigation'

import { RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'

/** Learning paths are retired (M33, D98): each programme is one career path now. */
export default function LearningPathsPage() {
  permanentRedirect(RETIRED_CATALOGUE_TARGET)
}

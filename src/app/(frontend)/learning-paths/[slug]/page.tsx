import { permanentRedirect } from 'next/navigation'

import { RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'

/** A learning path's page is retired (M33, D98): each programme is one career path now. */
export default function LearningPathPage() {
  permanentRedirect(RETIRED_CATALOGUE_TARGET)
}

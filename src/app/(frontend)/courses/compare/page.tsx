import { permanentRedirect } from 'next/navigation'

import { RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'

/** Comparing older courses is retired (M33, D98): the programmes list is the closest page. */
export default function ComparePage() {
  permanentRedirect(RETIRED_CATALOGUE_TARGET)
}

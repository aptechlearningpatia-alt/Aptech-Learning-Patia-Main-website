import { permanentRedirect } from 'next/navigation'

import { RETIRED_CATALOGUE_TARGET } from '@/modules/catalog/retired'

/** The older course list (search, filters, compare) is retired (M33, D98): the programmes replace it. */
export default function CoursesPage() {
  permanentRedirect(RETIRED_CATALOGUE_TARGET)
}

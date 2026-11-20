import { redirect } from 'next/navigation'

/** /enrol alone names no programme: the programme list. */
export default function EnrolIndexPage() {
  redirect('/programmes')
}

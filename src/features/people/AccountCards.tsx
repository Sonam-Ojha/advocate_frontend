import { DeletionRequestCard } from './DeletionRequestCard'
import { VerificationCard } from './VerificationCard'

/**
 * Phase 16 cards of the settings page: enrollment verification (advocates) and the account deletion request (advocates
 * and clients; not for accounts with admin access, which the server refuses).
 */
export function PeopleAccountCards({ advocate, deletion }: { advocate: boolean; deletion: boolean }) {
  return (
    <>
      {advocate ? <VerificationCard /> : null}
      {deletion ? <DeletionRequestCard /> : null}
    </>
  )
}

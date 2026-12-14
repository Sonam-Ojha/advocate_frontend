import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DeletionRequest, MyVerificationState } from '@/features/admin/people/types'
import { authKeys } from '@/features/auth/context'
import { apiEnvelope, apiRequest } from '@/lib/api/client'

/** Phase 16: the signed-in advocate's own verification and the account deletion request (advocates and clients). */
export const peopleAccountKeys = {
  verification: ['account', 'verification'] as const,
  deletion: ['account', 'deletion-request'] as const,
}

export function useMyVerification(enabled = true) {
  return useQuery({ queryKey: peopleAccountKeys.verification, queryFn: () => apiRequest<MyVerificationState>('/account/verification'), enabled })
}

export interface VerificationDocumentInput {
  file: File
  kind: string
}

/** `documents[i][file]`, `documents[i][kind]` (multipart). */
function appendDocuments(form: FormData, documents: VerificationDocumentInput[]) {
  documents.forEach((document, index) => {
    form.append(`documents[${index}][file]`, document.file)
    form.append(`documents[${index}][kind]`, document.kind)
  })
}

export interface VerificationSubmission {
  bar_council: string
  enrollment_number: string
  enrollment_date: string
  name_on_roll: string
  note: string
  documents: VerificationDocumentInput[]
}

type VerificationWrite =
  | { kind: 'submit'; data: VerificationSubmission }
  | { kind: 'documents'; note: string; documents: VerificationDocumentInput[] }
  | { kind: 'cancel' }

/** Submit / add documents / cancel: the server returns the new state, which replaces the cached one. */
export function useVerificationWrite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (write: VerificationWrite) => {
      if (write.kind === 'cancel') return apiEnvelope<MyVerificationState>('/account/verification/cancel', { method: 'POST' })
      const form = new FormData()
      if (write.kind === 'submit') {
        const { documents, ...fields } = write.data
        for (const [key, value] of Object.entries(fields)) if (value.trim() !== '') form.append(key, value.trim())
        appendDocuments(form, documents)
        return apiEnvelope<MyVerificationState>('/account/verification', { method: 'POST', body: form })
      }
      if (write.note.trim() !== '') form.append('note', write.note.trim())
      appendDocuments(form, write.documents)
      return apiEnvelope<MyVerificationState>('/account/verification/documents', { method: 'POST', body: form })
    },
    onSuccess: (result) => {
      queryClient.setQueryData(peopleAccountKeys.verification, result.data)
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
}

export function useMyDeletionRequest() {
  return useQuery({ queryKey: peopleAccountKeys.deletion, queryFn: () => apiRequest<{ request: DeletionRequest | null }>('/account/deletion-request') })
}

export function useDeletionRequestWrite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (write: { kind: 'request'; reason: string } | { kind: 'cancel' }) =>
      write.kind === 'cancel'
        ? apiEnvelope<{ request: DeletionRequest }>('/account/deletion-request/cancel', { method: 'POST' })
        : apiEnvelope<{ request: DeletionRequest }>('/account/deletion-request', {
            method: 'POST',
            body: { reason: write.reason.trim() || null, confirm: true },
          }),
    onSuccess: (result) => {
      queryClient.setQueryData(peopleAccountKeys.deletion, result.data)
    },
  })
}

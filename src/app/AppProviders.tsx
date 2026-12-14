import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { OfflineBanner, ToastProvider } from '@/components/ui'
import { AuthProvider } from '@/features/auth/AuthProvider'
import type { AuthUser } from '@/features/auth/types'
import { BrandingProvider } from '@/features/branding/BrandingProvider'
import { AppearanceSync } from '@/features/preferences/appearance'
import i18n from '@/lib/i18n'
import { createQueryClient } from './queryClient'

interface AppProvidersProps {
  children: ReactNode
  queryClient?: QueryClient
  initialUser?: AuthUser | null
}

export function AppProviders({ children, queryClient, initialUser }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createQueryClient())

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <BrandingProvider>
          <AuthProvider initialUser={initialUser}>
            {/* Phase 15: toasts, the offline notice and the saved theme / text size for every area. */}
            <ToastProvider>
              <AppearanceSync />
              <OfflineBanner />
              {children}
            </ToastProvider>
          </AuthProvider>
        </BrandingProvider>
      </QueryClientProvider>
    </I18nextProvider>
  )
}

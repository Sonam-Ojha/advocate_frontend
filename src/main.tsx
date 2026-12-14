import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AppProviders } from '@/app/AppProviders'
import { i18nReady } from '@/lib/i18n'
import { installCrashReporter } from '@/lib/crashReporter'
import { applyFontSize, readFontSize } from '@/lib/fontSize'
import { initTheme } from '@/lib/theme'
import { routes } from '@/routes/routes'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-devanagari'
import '@/styles/index.css'

// The inline script in index.html already set both before the first paint; this keeps them in step
// and follows system theme changes.
applyFontSize(readFontSize())
initTheme()
// Phase 19 (D9): crashes of the website are reported to the server (message and first stack frame only, capped per page load).
installCrashReporter()

const router = createBrowserRouter(routes)

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  )
}

// Languages other than English are separate chunks (Phase 15): wait for the chosen one so the first
// render is already in the reader's language. A failed load still renders (in the fallback language).
i18nReady.then(render, render)

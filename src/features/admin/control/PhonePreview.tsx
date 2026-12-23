import { Camera, Flashlight, Lock, RotateCcw, Siren } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SegmentedControl } from '@/components/ui'
import { useBranding } from '@/features/branding/context'
import { cn } from '@/lib/cn'
import './PhonePreview.css'

type PreviewLanguage = 'en' | 'hi'

interface PhonePreviewProps {
  titleEn: string
  titleHi: string
  bodyEn: string
  bodyHi: string
  emergency: boolean
}

// The device's own colours live in PhonePreview.css (component files use design tokens only).
const SIDE_BUTTON = 'phone-side-button absolute w-[4px]'
const ROUND_BUTTON = 'phone-glass inline-flex size-[50px] items-center justify-center rounded-full'

/** The clock on the lock screen: the real time, refreshed every few seconds. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/**
 * A phone lock screen showing the campaign as it arrives as a push notification, updated as the admin types.
 * Hindi falls back to English when no Hindi text is entered, as on the device.
 */
export function PhonePreview({ titleEn, titleHi, bodyEn, bodyHi, emergency }: PhonePreviewProps) {
  const { t } = useTranslation()
  const p = 'adminControl.campaigns.form.preview'
  const { appName, logoUrl } = useBranding()
  const now = useNow()
  const [language, setLanguage] = useState<PreviewLanguage>('en')
  const [arrival, setArrival] = useState(0)

  const hindiMissing = language === 'hi' && titleHi.trim() === '' && bodyHi.trim() === ''
  const hindi = language === 'hi' && !hindiMissing
  const title = (hindi ? titleHi || titleEn : titleEn).trim()
  const body = (hindi ? bodyHi || bodyEn : bodyEn).trim()

  const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
    .formatToParts(now)
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim()
  const date = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  const initial = Array.from(appName.trim())[0]?.toUpperCase() ?? ''

  return (
    <section aria-labelledby="campaign-preview" className="flex flex-col items-center gap-4" data-testid="campaign-preview">
      <div className="w-full text-center">
        <h2 id="campaign-preview" className="text-base font-semibold text-foreground">
          {t(`${p}.title`)}
        </h2>
        <p className="mt-1 text-xs text-muted">{t(`${p}.hint`)}</p>
      </div>

      <div className="relative w-[300px] select-none" aria-hidden>
        {/* Action button and volume on the left, side button on the right. */}
        <span className={cn(SIDE_BUTTON, 'top-[108px] -left-[3px] h-7 rounded-l-md')} />
        <span className={cn(SIDE_BUTTON, 'top-[152px] -left-[3px] h-12 rounded-l-md')} />
        <span className={cn(SIDE_BUTTON, 'top-[212px] -left-[3px] h-12 rounded-l-md')} />
        <span className={cn(SIDE_BUTTON, 'top-[172px] -right-[3px] h-[72px] rounded-r-md')} />

        {/* Titanium rim, black bezel, then the screen. */}
        <div className="phone-rim rounded-[54px] p-[3px]">
          <div className="phone-bezel rounded-[51px] p-[11px]">
            <div className="phone-screen relative h-[600px] overflow-hidden rounded-[40px]">
              <div className="phone-sheen pointer-events-none absolute inset-0" />

              {/* Status bar around the Dynamic Island. */}
              <div className="absolute inset-x-0 top-0 flex h-[50px] items-center justify-end px-7 pt-1">
                <span className="flex items-center gap-[5px]">
                  <SignalIcon />
                  <WifiIcon />
                  <BatteryIcon />
                </span>
              </div>
              <div className="absolute top-[11px] left-1/2 flex h-[32px] w-[104px] -translate-x-1/2 items-center justify-end rounded-full pr-3 phone-island">
                <span className="phone-lens size-[9px] rounded-full" />
              </div>

              {/* Lock, date and clock. */}
              <div className="absolute inset-x-0 top-[58px] flex flex-col items-center">
                <Lock size={15} strokeWidth={2.5} className="opacity-90" />
                <p className="mt-2 text-[16px] font-semibold opacity-85">{date}</p>
                <p className="-mt-0.5 text-[82px] leading-none font-semibold tracking-[-0.03em] opacity-95 phone-clock">{clock}</p>
              </div>

              {/* The notification drops in; earlier ones are stacked behind it. */}
              <div className="absolute inset-x-3 top-[262px]">
                <div key={arrival} className="relative animate-notification-in">
                  <div className="absolute inset-x-4 -bottom-[14px] h-10 rounded-[20px] phone-stack-back" />
                  <div className="absolute inset-x-2 -bottom-[7px] h-10 rounded-[21px] phone-stack-middle" />
                  <div className="phone-notification relative flex gap-[10px] rounded-[22px] px-[12px] py-[11px]">
                    {logoUrl ? (
                      <img src={logoUrl} alt="" className="mt-[2px] size-[38px] shrink-0 rounded-[10px] object-cover" />
                    ) : (
                      <span className="mt-[2px] inline-flex size-[38px] shrink-0 items-center justify-center rounded-[10px] text-[17px] font-bold phone-app-icon">
                        {initial}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      {emergency ? (
                        <p className="mb-px flex items-center gap-1 text-[11px] font-semibold tracking-wide uppercase phone-urgent">
                          <Siren size={11} strokeWidth={2.75} />
                          {t(`${p}.urgent`)}
                        </p>
                      ) : null}
                      <div className="flex items-baseline gap-2">
                        <p className={cn('min-w-0 flex-1 truncate text-[15px] leading-5 font-semibold', !title && 'phone-placeholder')}>{title || t(`${p}.placeholderTitle`)}</p>
                        <span className="phone-meta shrink-0 text-[13px]">{t(`${p}.now`)}</span>
                      </div>
                      <p className={cn('line-clamp-4 text-[15px] leading-5 break-words whitespace-pre-line', body ? 'phone-body' : 'phone-placeholder')}>
                        {body || t(`${p}.placeholderBody`)}
                      </p>
                      <p className="phone-meta mt-[2px] truncate text-[12px]">{appName}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Flashlight, camera and the home indicator. */}
              <div className="absolute inset-x-0 bottom-[38px] flex justify-between px-[38px]">
                <span className={ROUND_BUTTON}>
                  <Flashlight size={20} />
                </span>
                <span className={ROUND_BUTTON}>
                  <Camera size={20} />
                </span>
              </div>
              <span className="absolute bottom-[8px] left-1/2 h-[5px] w-[128px] -translate-x-1/2 rounded-full phone-home-indicator" />
            </div>
          </div>
        </div>
      </div>

      <div className="flex w-full max-w-[300px] flex-col gap-2">
        <div className="flex items-center gap-2">
          <SegmentedControl
            className="flex-1"
            label={t(`${p}.language`)}
            value={language}
            onChange={setLanguage}
            options={[
              { value: 'en', label: t(`${p}.english`) },
              { value: 'hi', label: t(`${p}.hindi`) },
            ]}
          />
          <button
            type="button"
            onClick={() => setArrival((value) => value + 1)}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-muted transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
            aria-label={t(`${p}.replay`)}
            title={t(`${p}.replay`)}
          >
            <RotateCcw size={16} aria-hidden />
          </button>
        </div>
        {hindiMissing ? <p className="text-center text-xs text-warning-strong">{t(`${p}.hindiFallback`)}</p> : null}
      </div>
    </section>
  )
}

function SignalIcon() {
  return (
    <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor">
      <rect x="0" y="7" width="3" height="4" rx="1" />
      <rect x="4.5" y="5" width="3" height="6" rx="1" />
      <rect x="9" y="2.5" width="3" height="8.5" rx="1" />
      <rect x="13.5" y="0" width="3" height="11" rx="1" />
    </svg>
  )
}

function WifiIcon() {
  return (
    <svg width="15" height="11" viewBox="0 0 15 11" fill="currentColor">
      <path d="M7.5 2.2c2.1 0 4 .8 5.5 2.1l1.1-1.1A9.3 9.3 0 0 0 7.5.6 9.3 9.3 0 0 0 .9 3.2L2 4.3a7.8 7.8 0 0 1 5.5-2.1Z" />
      <path d="M7.5 5.3c1.2 0 2.4.5 3.3 1.3l1.1-1.1a6.3 6.3 0 0 0-8.8 0l1.1 1.1c.9-.8 2-1.3 3.3-1.3Z" />
      <path d="M7.5 8.3c.5 0 .9.2 1.2.5L7.5 10 6.3 8.8c.3-.3.7-.5 1.2-.5Z" />
    </svg>
  )
}

function BatteryIcon() {
  return (
    <svg width="26" height="12" viewBox="0 0 26 12" fill="none">
      <rect x="0.5" y="0.5" width="22" height="11" rx="3.2" stroke="currentColor" strokeOpacity="0.45" />
      <rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor" />
      <path d="M24 4v4c.8-.3 1.3-1.1 1.3-2S24.8 4.3 24 4Z" fill="currentColor" fillOpacity="0.5" />
    </svg>
  )
}

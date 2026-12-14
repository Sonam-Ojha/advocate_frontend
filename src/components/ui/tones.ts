/** Semantic colour tones shared by Badge, IconTile and Alert. */
export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'accent'

/** Soft background + accessible (AA) foreground for each tone. */
export const softTone: Record<Tone, string> = {
  neutral: 'bg-surface-muted text-muted',
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success-strong',
  warning: 'bg-warning-soft text-warning-strong',
  danger: 'bg-danger-soft text-danger-strong',
  accent: 'bg-accent-soft text-accent-strong',
}

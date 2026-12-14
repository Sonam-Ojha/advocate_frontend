/**
 * The name the Super Admin reads for a plan: its Hindi name in the Hindi interface when the plan
 * has one, otherwise its default name (the plan form edits both).
 */
export function planName(plan: { name: string; name_hi?: string | null }, language: string | undefined): string {
  return language === 'hi' && plan.name_hi ? plan.name_hi : plan.name
}

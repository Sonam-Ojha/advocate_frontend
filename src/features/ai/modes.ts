import { DEFAULT_AI_ACTIONS, type AiAction, type AiConversationKind, type AiStatus } from './types'

/** What a new conversation is about: the three kinds plus the "explain a law section" task. */
export type NewConversationMode = 'general' | 'case' | 'document' | 'explain_law'

export const NEW_CONVERSATION_MODES: NewConversationMode[] = ['general', 'case', 'document', 'explain_law']

/** Case and document modes need the local model (false until the status is loaded). */
export function caseAiAvailable(status: AiStatus | undefined): boolean {
  return status?.case_ai_available ?? false
}

export function actionsFor(status: AiStatus | undefined, kind: AiConversationKind): AiAction[] {
  return status?.actions?.[kind] ?? DEFAULT_AI_ACTIONS[kind]
}


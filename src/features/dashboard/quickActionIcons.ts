import {
  BellPlus,
  CalendarPlus,
  FolderPlus,
  ListPlus,
  MessageSquarePlus,
  NotebookPen,
  Sparkles,
  Upload,
  UserCog,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import type { QuickActionKey } from './types'

export const quickActionIcons: Record<QuickActionKey, LucideIcon> = {
  edit_profile: UserCog,
  new_case: FolderPlus,
  add_client: UserPlus,
  schedule_hearing: CalendarPlus,
  add_task: ListPlus,
  upload_document: Upload,
  ask_legal_ai: Sparkles,
  new_message: MessageSquarePlus,
  add_case_note: NotebookPen,
  create_reminder: BellPlus,
}

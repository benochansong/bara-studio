import { create } from 'zustand'
import type { Project } from '../../../shared/project'
import type { AudioPlacementPlan } from '../../../shared/library/plan'
export const usePanel = create(() => ({
  open: false,
  draft: undefined as Project | undefined,
  plan: undefined as AudioPlacementPlan | undefined
}))
export const showSounds = (open = true) => usePanel.setState({ open })

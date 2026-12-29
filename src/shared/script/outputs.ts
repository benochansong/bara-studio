import { z } from 'zod'
const line = z.string().trim().min(1).max(500)
export const idea = z.strictObject({
  topic: line,
  title: line,
  reason: line,
  audience: line,
  points: line,
  minutes: z.number().positive().max(180),
  type: line,
  materials: line,
  keywords: line,
  check: line
})
export const outlineItem = z.strictObject({
  title: line,
  purpose: line,
  message: line,
  keywords: line,
  visual: line,
  check: line
})
export const writerFormats = {
  scriptThree: z.strictObject({ values: z.array(line).length(3) }),
  scriptFive: z.strictObject({ values: z.array(line).length(5) }),
  scriptChoices: z.strictObject({ values: z.array(line).min(1).max(30) }),
  scriptIdeas: z.strictObject({ ideas: z.array(idea).min(1).max(30) }),
  scriptPlanOne: z.strictObject({ message: line, chapters: z.array(outlineItem).length(1) }),
  scriptPlanFive: z.strictObject({ message: line, chapters: z.array(outlineItem).length(5) }),
  scriptPlan: z.strictObject({ message: line, chapters: z.array(outlineItem).min(1).max(30) }),
  scriptPassage: z.strictObject({
    narration: z.string().trim().min(1).max(5000),
    visual: line,
    search: line,
    english: line
  }),
  scriptEdit: z.strictObject({ narration: z.string().trim().min(1).max(10000) })
}
export type Passage = z.infer<typeof writerFormats.scriptPassage>
export type Plan = z.infer<typeof writerFormats.scriptPlan>

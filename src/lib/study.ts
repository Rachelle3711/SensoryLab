// Shared study types, test families and their default questions.
import { uuid } from './uuid'
export type Family = 'affective' | 'discriminative' | 'descriptive'
export type Status = 'draft' | 'live' | 'closed'
export type ServingMode = 'same' | 'balanced'

export type Scale =
  | { type: 'hedonic'; points: 9 | 7 | 5 }
  | { type: 'line'; min: number; max: number; low: string; high: string }
  | { type: 'odd' }
  | { type: 'comment' }

/** A sample or attribute while it's being edited. `key` is for React; `id` exists once saved. */
export type DraftSample = { key: string; id?: string; name: string; description: string; code?: string }
export type DraftAttribute = { key: string; id?: string; label: string; prompt: string; scale: Scale }

export const FAMILIES: { id: Family; name: string; blurb: string; methods: string[] }[] = [
  { id: 'affective', name: 'Consumer (affective)', blurb: 'Liking and acceptability from untrained consumers', methods: ['9-point hedonic', '7-point hedonic', '5-point hedonic'] },
  { id: 'discriminative', name: 'Difference (triangle test)', blurb: 'Can people tell two samples apart? They pick the odd cup out of three.', methods: ['Triangle'] },  { id: 'descriptive', name: 'Descriptive (QDA)', blurb: 'Trained panel scores attribute intensity', methods: ['QDA'] },
]

export const HEDONIC_LABELS: Record<9 | 7 | 5, string[]> = {
  9: ['Like extremely', 'Like very much', 'Like moderately', 'Like slightly', 'Neither like nor dislike', 'Dislike slightly', 'Dislike moderately', 'Dislike very much', 'Dislike extremely'],
  7: ['Like very much', 'Like moderately', 'Like slightly', 'Neither like nor dislike', 'Dislike slightly', 'Dislike moderately', 'Dislike very much'],
  5: ['Like very much', 'Like slightly', 'Neither like nor dislike', 'Dislike slightly', 'Dislike very much'],
}
export const newKey = () => uuid()

export function hedonicPoints(method: string): 9 | 7 | 5 {
  if (method.startsWith('7')) return 7
  if (method.startsWith('5')) return 5
  return 9
}

/** The question a panelist reads, written from the attribute name. */
export function autoPrompt(label: string, scale: Scale): string {
  const l = label.trim()
  if (!l) return ''
  if (scale.type === 'hedonic') {
    return /overall/i.test(l) ? 'Overall, how much do you like this sample?' : `How much do you like the ${l.toLowerCase()}?`
  }
  if (scale.type === 'line') return `How strong is the ${l.toLowerCase()}?`
  return l
}

export function scaleLabel(scale: Scale): string {
  if (scale.type === 'hedonic') return `Hedonic · ${scale.points} pt`
  if (scale.type === 'line') return `Line · ${scale.min}–${scale.max}`
  if (scale.type === 'odd') return 'Pick the odd sample'
  return 'Comment'
}

function hedonic(label: string, points: 9 | 7 | 5): DraftAttribute {
  const scale: Scale = { type: 'hedonic', points }
  return { key: newKey(), label, prompt: autoPrompt(label, scale), scale }
}

function line(label: string, low: string, high: string): DraftAttribute {
  const scale: Scale = { type: 'line', min: 0, max: 15, low, high }
  return { key: newKey(), label, prompt: autoPrompt(label, scale), scale }
}

/** Starting questions and panel settings for each test family. */
export function defaultsFor(family: Family, method: string) {
  if (family === 'discriminative') {
    return {
      attributes: [
        { key: newKey(), label: 'Which sample is different?', prompt: 'Taste the three cups from left to right. Two are the same. Which one is different?', scale: { type: 'odd' } as Scale },
        { key: newKey(), label: 'Comment', prompt: 'What made it different? (optional)', scale: { type: 'comment' } as Scale },
      ],
      target: 36,
      replicates: 1,
    }
  }
  if (family === 'descriptive') {
    return {
      attributes: [line('Crispness', 'Not crisp', 'Very crisp'), line('Hardness', 'Soft', 'Very hard'), line('Sweetness', 'None', 'Very sweet')],
      target: 10,
      replicates: 3,
    }
  }
  const p = hedonicPoints(method)
  return {
    attributes: ['Appearance', 'Colour', 'Aroma', 'Taste', 'Texture', 'Overall acceptability'].map((l) => hedonic(l, p)),
    target: 60,
    replicates: 1,
  }
}

/** A new, empty attribute that fits the family. */
export function blankAttribute(family: Family, method: string): DraftAttribute {
  if (family === 'descriptive') return line('', 'None', 'Very strong')
  return hedonic('', hedonicPoints(method))
}

/** How many sessions a study needs in all: trained panels repeat the test once per replicate. */
export const sessionsNeeded = (s: { family: string; target_panel: number; replicates: number }) =>
  s.target_panel * (s.family === 'descriptive' ? Math.max(1, s.replicates) : 1)

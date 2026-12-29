// The pictures a parent can choose for a task, drawn in components/TaskIcon.tsx.
// `tasks.emoji` stores the emoji as the key, so tasks created before the
// drawings existed get the new picture without a database change.
export const TASK_ICONS = [
  { emoji: '⭐', key: 'star', name: 'Stjärna' },
  { emoji: '🛏️', key: 'bed', name: 'Säng' },
  { emoji: '😴', key: 'sleep', name: 'Sova' },
  { emoji: '⏰', key: 'alarm', name: 'Väckarklocka' },
  { emoji: '🧹', key: 'broom', name: 'Sopborste' },
  { emoji: '🌪️', key: 'vacuum', name: 'Dammsugare' },
  { emoji: '🪀', key: 'toyBox', name: 'Leksakslåda' },
  { emoji: '🍽️', key: 'plate', name: 'Tallrik och bestick' },
  { emoji: '🧽', key: 'dishes', name: 'Disk' },
  { emoji: '🍲', key: 'pot', name: 'Gryta' },
  { emoji: '🧺', key: 'laundry', name: 'Tvättkorg' },
  { emoji: '🪴', key: 'plant', name: 'Krukväxt' },
  { emoji: '🦷', key: 'tooth', name: 'Tandborstning' },
  { emoji: '📚', key: 'books', name: 'Böcker' },
  { emoji: '📖', key: 'openBook', name: 'Öppen bok' },
  { emoji: '🎒', key: 'backpack', name: 'Ryggsäck' },
  { emoji: '🗑️', key: 'bin', name: 'Soptunna' },
  { emoji: '🚿', key: 'shower', name: 'Dusch' },
  { emoji: '👕', key: 'shirt', name: 'Tröja' },
  { emoji: '🎹', key: 'piano', name: 'Piano' },
] as const

export type TaskIconKey = (typeof TASK_ICONS)[number]['key']

export const DEFAULT_TASK_EMOJI = '⭐'

/** The drawing for a stored emoji; the star when there is none. */
export function taskIconKey(emoji: string | null): TaskIconKey {
  return TASK_ICONS.find((icon) => icon.emoji === emoji)?.key ?? 'star'
}

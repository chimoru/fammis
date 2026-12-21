// The pixel-art profile pictures (public/avatars/<key>.svg, drawn by
// scripts/generate-avatars.py). Keys must match the check constraint on
// members.avatar.

export const AVATARS = [
  { key: 'fox', name: 'Räv' },
  { key: 'panda', name: 'Panda' },
  { key: 'frog', name: 'Groda' },
  { key: 'cat', name: 'Katt' },
  { key: 'dog', name: 'Hund' },
  { key: 'bunny', name: 'Kanin' },
  { key: 'bear', name: 'Björn' },
  { key: 'lion', name: 'Lejon' },
  { key: 'owl', name: 'Uggla' },
  { key: 'penguin', name: 'Pingvin' },
  { key: 'unicorn', name: 'Enhörning' },
  { key: 'dragon', name: 'Drake' },
  { key: 'robot', name: 'Robot' },
  { key: 'ghost', name: 'Spöke' },
  { key: 'alien', name: 'Rymdis' },
  { key: 'dino', name: 'Dino' },
  { key: 'octopus', name: 'Bläckfisk' },
  { key: 'koala', name: 'Koala' },
  { key: 'bee', name: 'Bi' },
  { key: 'hedgehog', name: 'Igelkott' },
] as const

export type AvatarKey = (typeof AVATARS)[number]['key']

/** Background colours for the round avatar (also the member's colour). */
export const AVATAR_COLORS = [
  { hex: '#FF8A3D', name: 'Orange' },
  { hex: '#FFC53D', name: 'Gul' },
  { hex: '#3DBE6E', name: 'Grön' },
  { hex: '#5AB2FF', name: 'Blå' },
  { hex: '#8B5CF6', name: 'Lila' },
  { hex: '#FF8FB1', name: 'Rosa' },
  { hex: '#2BB39A', name: 'Turkos' },
  { hex: '#D9DEEA', name: 'Grå' },
] as const

export function avatarUrl(key: string): string {
  return `${import.meta.env.BASE_URL}avatars/${key}.svg`
}

export function avatarName(key: string | null): string | null {
  return AVATARS.find((a) => a.key === key)?.name ?? null
}

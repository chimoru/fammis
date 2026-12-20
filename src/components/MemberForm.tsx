import { useState, type FormEvent } from 'react'
import type { MemberFields } from '../data/members.ts'
import MemberAvatar from './MemberAvatar.tsx'
import { Button, TextField } from './ui.tsx'

const EMOJIS = ['🦊', '🐻', '🐼', '🐸', '🦁', '🐯', '🐰', '🐱', '🐶', '🦄', '🐙', '🐢', '🚀', '⚽', '🌸', '⭐']
const COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a']

// Form for a family member's name, emoji and color (used for add and edit).
export default function MemberForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial?: MemberFields
  submitLabel: string
  busy: boolean
  onSubmit: (fields: MemberFields) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial?.display_name ?? '')
  const [emoji, setEmoji] = useState<string | null>(initial?.avatar_emoji ?? null)
  const [color, setColor] = useState<string | null>(initial?.color ?? COLORS[0])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    onSubmit({ display_name: name.trim(), avatar_emoji: emoji, color })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex items-end gap-3">
        <MemberAvatar member={{ display_name: name || '?', avatar_emoji: emoji, color }} />
        <div className="flex-1">
          <TextField
            label="Namn"
            required
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Figur</legend>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setEmoji(null)}
            className={`h-10 w-10 rounded-lg text-sm ${emoji === null ? 'bg-teal-100 ring-2 ring-teal-600' : 'bg-slate-100'}`}
          >
            Aa
          </button>
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              aria-pressed={emoji === e}
              className={`h-10 w-10 rounded-lg text-xl ${emoji === e ? 'bg-teal-100 ring-2 ring-teal-600' : 'bg-slate-100'}`}
            >
              {e}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Färg</legend>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Färg ${c}`}
              aria-pressed={color === c}
              className={`h-9 w-9 rounded-full ${color === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </fieldset>

      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="flex-1">
          {busy ? 'Sparar …' : submitLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Avbryt
        </Button>
      </div>
    </form>
  )
}

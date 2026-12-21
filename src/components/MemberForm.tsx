import { useState, type FormEvent } from 'react'
import { AVATAR_COLORS, AVATARS, avatarUrl } from '../data/avatars.ts'
import type { MemberFields } from '../data/members.ts'
import MemberAvatar from './MemberAvatar.tsx'
import { Button, TextField } from './ui.tsx'

// Form for a family member's name, picture and colour (used for add and edit).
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
  const [avatar, setAvatar] = useState<string | null>(initial?.avatar ?? null)
  // An older emoji picture is kept until another picture is chosen.
  const [emoji, setEmoji] = useState<string | null>(initial?.avatar_emoji ?? null)
  const [color, setColor] = useState<string | null>(initial?.color ?? AVATAR_COLORS[0].hex)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    onSubmit({ display_name: name.trim(), avatar, avatar_emoji: avatar ? null : emoji, color })
  }

  function choose(key: string | null) {
    setAvatar(key)
    setEmoji(null)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex items-end gap-3">
        <MemberAvatar member={{ display_name: name || '?', avatar, avatar_emoji: emoji, color }} size={56} />
        <div className="flex-1">
          <TextField label="Namn" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Bild</legend>
        <div className="grid grid-cols-7 gap-1 sm:grid-cols-11">
          <button
            type="button"
            onClick={() => choose(null)}
            aria-pressed={!avatar && !emoji}
            aria-label="Ingen bild, visa första bokstaven"
            className={`flex aspect-square items-center justify-center rounded-lg text-sm ${!avatar && !emoji ? 'bg-teal-100 ring-2 ring-teal-600' : 'bg-slate-100'}`}
          >
            Aa
          </button>
          {AVATARS.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => choose(a.key)}
              aria-pressed={avatar === a.key}
              aria-label={a.name}
              title={a.name}
              className={`flex aspect-square items-center justify-center rounded-lg ${avatar === a.key ? 'bg-teal-100 ring-2 ring-teal-600' : 'bg-slate-100'}`}
            >
              <img src={avatarUrl(a.key)} alt="" className="h-4/5 w-4/5 [image-rendering:pixelated]" />
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Färg</legend>
        <div className="flex flex-wrap gap-2">
          {AVATAR_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setColor(c.hex)}
              aria-label={`Färg ${c.name}`}
              aria-pressed={color === c.hex}
              className={`h-9 w-9 rounded-full ${color === c.hex ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`}
              style={{ backgroundColor: c.hex }}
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

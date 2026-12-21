import { useState } from 'react'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import { ErrorText } from '../../components/ui.tsx'
import { AVATAR_COLORS, AVATARS, avatarName, avatarUrl } from '../../data/avatars.ts'
import { useSetMyAvatar } from '../../data/members.ts'
import type { Member } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { KID_CREAM, useKidBackground } from '../../components/kid/useKidBackground.ts'

// "Välj din bild": the child picks one of the pixel-art pictures and a colour.
// It is saved on the child's member row, so the parents see it too.
export default function KidAvatarPicker({ me, onDone }: { me: Member; onDone: () => void }) {
  const save = useSetMyAvatar()
  useKidBackground(KID_CREAM)
  const [avatar, setAvatar] = useState<string>(me.avatar ?? 'fox')
  const [color, setColor] = useState<string>(me.color ?? AVATAR_COLORS[0].hex)

  return (
    <main className="min-h-screen bg-kid-cream font-kid text-kid-ink">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 pb-10 sm:p-8">
        <header className="flex items-center gap-4">
          <button
            type="button"
            onClick={onDone}
            className="kid-press flex min-h-14 items-center gap-1 rounded-2xl border-4 border-kid-ink bg-white px-4 text-xl font-semibold"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
            Tillbaka
          </button>
          <h1 className="text-4xl font-bold">Välj din bild</h1>
        </header>

        <section className="kid-sticker flex flex-wrap items-center gap-6 rounded-[36px] bg-white p-5 sm:flex-nowrap sm:p-6">
          <MemberAvatar member={{ ...me, avatar, color }} size={150} border />
          <div className="flex flex-col gap-3">
            <span className="text-3xl font-bold">{avatarName(avatar)}</span>
            <span className="text-lg font-semibold text-kid-muted">Färg</span>
            <div className="flex flex-wrap gap-2.5">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  aria-label={c.name}
                  aria-pressed={color === c.hex}
                  className={`h-12 w-12 rounded-full border-4 border-kid-ink ${color === c.hex ? 'outline-4 outline-offset-2 outline-kid-ink' : ''}`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
          {AVATARS.map((a) => {
            const selected = a.key === avatar
            return (
              <button
                key={a.key}
                type="button"
                onClick={() => setAvatar(a.key)}
                aria-pressed={selected}
                className={`flex flex-col items-center gap-1.5 rounded-3xl border-4 px-1 pt-3 pb-2 ${
                  selected ? 'border-kid-ink bg-kid-sun-light shadow-[0_5px_0_#1F2A44]' : 'border-[#D9DEEA] bg-white'
                }`}
              >
                <span
                  className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-4 border-kid-ink sm:h-20 sm:w-20"
                  style={{ backgroundColor: selected ? color : '#EEF1F8' }}
                >
                  <img src={avatarUrl(a.key)} alt="" className="h-[85%] w-[85%] [image-rendering:pixelated]" />
                </span>
                <span className="text-base font-semibold">{a.name}</span>
              </button>
            )
          })}
        </div>

        <p className="text-center text-lg font-medium text-kid-muted">Din bild syns för hela familjen.</p>
        <ErrorText>{save.error && errorMessage(save.error)}</ErrorText>
        <button
          type="button"
          onClick={() => save.mutate({ avatar, color }, { onSuccess: onDone })}
          disabled={save.isPending}
          className="kid-press flex min-h-20 items-center justify-center gap-2 self-center rounded-[28px] border-[5px] border-kid-ink bg-kid-grass px-10 text-3xl font-bold text-white disabled:opacity-60"
        >
          {save.isPending ? 'Sparar …' : 'Spara min bild'}
        </button>
      </div>
    </main>
  )
}

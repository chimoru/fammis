import { useEffect, useRef, useState, type FormEvent } from 'react'
import { appVersion } from '../../lib/version.ts'

function newQuestion(): [number, number] {
  const factor = () => 6 + Math.floor(Math.random() * 4)
  return [factor(), factor()]
}

/**
 * Small padlock that leads to the adult login. A multiplication question comes
 * first, so a child does not end up there by accident (it is not a security lock).
 * The app version is shown next to it.
 */
export default function AdultGate({ onPass }: { onPass: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex items-center self-end text-kid-muted">
      <span className="text-xs font-medium">{appVersion}</span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="För vuxna"
        className="flex h-11 w-11 items-center justify-center opacity-60"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="5" y="11" width="14" height="10" rx="2.5" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </button>
      {open && <QuestionDialog onPass={onPass} onClose={() => setOpen(false)} />}
    </div>
  )
}

function QuestionDialog({ onPass, onClose }: { onPass: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [[a, b], setQuestion] = useState(newQuestion)
  const [answer, setAnswer] = useState('')
  const [wrong, setWrong] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (Number(answer) === a * b) {
      onPass()
      return
    }
    setWrong(true)
    setAnswer('')
    setQuestion(newQuestion())
  }

  // Placed near the top, so the on-screen keyboard does not cover it.
  return (
    <dialog
      ref={ref}
      aria-label="För vuxna"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="mx-auto mt-[12vh] mb-auto w-[calc(100%-2rem)] max-w-sm rounded-[28px] border-4 border-kid-ink bg-white font-kid text-kid-ink backdrop:bg-kid-ink/50"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
        <label htmlFor="adult-answer" className="flex flex-col items-center gap-1 text-center">
          <span className="text-lg font-medium text-kid-muted">För vuxna. Vad blir</span>
          <span className="text-4xl font-bold">
            {a} × {b}?
          </span>
        </label>
        <input
          id="adult-answer"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={3}
          required
          value={answer}
          onChange={(e) => setAnswer(e.target.value.replace(/\D/g, ''))}
          className="h-14 w-full rounded-2xl border-4 border-kid-ink text-center text-2xl font-semibold"
        />
        <p role="alert" className="min-h-6 text-center font-semibold text-kid-berry">
          {wrong && 'Fel svar. Här kommer en ny fråga.'}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="min-h-12 rounded-2xl border-4 border-kid-ink bg-white text-lg font-semibold">
            Avbryt
          </button>
          <button type="submit" className="min-h-12 rounded-2xl border-4 border-kid-ink bg-kid-grass text-lg font-semibold text-white">
            Fortsätt
          </button>
        </div>
      </form>
    </dialog>
  )
}

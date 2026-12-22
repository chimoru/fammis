import { useEffect, useRef, type ReactNode } from 'react'

// Bottom sheet with actions. Uses <dialog>, so focus stays inside and Escape
// closes it. Tapping outside the sheet closes it too.
export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    // Stop the page behind from scrolling.
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="sheet mx-auto mt-auto mb-0 w-full max-w-2xl rounded-t-[28px] bg-white text-ink"
    >
      <div className="flex flex-col gap-2 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <h2 className="mb-2 text-lg font-bold tracking-tight first-letter:uppercase">{title}</h2>
        {children}
        <button type="button" onClick={onClose} className="mt-1 min-h-12 rounded-2xl font-semibold text-muted">
          Stäng
        </button>
      </div>
    </dialog>
  )
}

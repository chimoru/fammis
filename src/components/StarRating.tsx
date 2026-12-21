// 1–5 stars. Tapping the current value again clears the rating.
export default function StarRating({
  value,
  onChange,
  disabled,
  label,
}: {
  value: number | null
  onChange: (value: number | null) => void
  disabled?: boolean
  label: string
}) {
  return (
    <div className="flex" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = value !== null && star <= value
        return (
          <button
            key={star}
            type="button"
            disabled={disabled}
            onClick={() => onChange(star === value ? null : star)}
            aria-label={`${star} av 5`}
            aria-pressed={star === value}
            className={`h-10 w-9 text-2xl leading-none transition disabled:opacity-50 ${filled ? 'text-amber-400' : 'text-slate-300'}`}
          >
            ★
          </button>
        )
      })}
    </div>
  )
}

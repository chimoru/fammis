import Icon from './Icon.tsx'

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
    <div className="-mr-1 flex" role="group" aria-label={label}>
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
            className={`flex h-11 w-8 items-center justify-center transition disabled:opacity-50 ${filled ? 'text-sun' : 'text-line-strong'}`}
          >
            <Icon name="star" size={24} filled={filled} />
          </button>
        )
      })}
    </div>
  )
}

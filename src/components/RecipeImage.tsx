// Recipe photo in portrait 4:5, or a neutral placeholder when there is none.
export default function RecipeImage({
  url,
  title,
  className = '',
}: {
  url: string | undefined
  title: string
  className?: string
}) {
  return (
    <div className={`aspect-[4/5] overflow-hidden bg-slate-200 ${className}`}>
      {url ? (
        <img src={url} alt={title} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-5xl" aria-hidden>
          🍽️
        </div>
      )}
    </div>
  )
}

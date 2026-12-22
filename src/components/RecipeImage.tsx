import Icon from './Icon.tsx'

// Recipe photo (portrait 4:5 unless another shape is given), or a neutral
// placeholder when there is none.
export default function RecipeImage({
  url,
  title,
  shape = 'aspect-[4/5]',
  className = '',
}: {
  url: string | undefined
  title: string
  shape?: string
  className?: string
}) {
  return (
    <div className={`overflow-hidden bg-sand ${shape} ${className}`}>
      {url ? (
        <img src={url} alt={title} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted">
          <Icon name="plate" size={28} />
        </div>
      )}
    </div>
  )
}

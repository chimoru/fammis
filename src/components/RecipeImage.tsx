import { useState } from 'react'
import Icon from './Icon.tsx'
import { Bone } from './Skeleton.tsx'

// Recipe photo (portrait 4:5 unless another shape is given), or a neutral
// placeholder when there is none. The photo fades in when it has been downloaded.
export default function RecipeImage({
  url,
  title,
  pending = false,
  shape = 'aspect-[4/5]',
  className = '',
}: {
  url: string | undefined
  title: string
  /** There is a photo, but its URL is still being fetched. */
  pending?: boolean
  shape?: string
  className?: string
}) {
  const [shownUrl, setShownUrl] = useState<string>()
  const waiting = url ? shownUrl !== url : pending
  return (
    <div className={`relative overflow-hidden bg-sand ${shape} ${className}`}>
      {waiting && <Bone className="absolute inset-0 rounded-none" />}
      {url ? (
        <img
          src={url}
          alt={title}
          className={`relative h-full w-full object-cover transition-opacity duration-200 motion-reduce:transition-none ${waiting ? 'opacity-0' : ''}`}
          loading="lazy"
          onLoad={() => setShownUrl(url)}
          onError={() => setShownUrl(url)}
        />
      ) : (
        !pending && (
          <div className="flex h-full w-full items-center justify-center text-muted">
            <Icon name="plate" size={28} />
          </div>
        )
      )}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { useMembers } from '../data/members.ts'
import { adultAverage, formatRating, ratingFor } from '../data/ratings.ts'
import { useRecipeImageUrls, useRecipes } from '../data/recipes.ts'
import type { RecipeListItem } from '../data/types.ts'
import Icon from './Icon.tsx'
import MemberAvatar from './MemberAvatar.tsx'
import RecipeImage from './RecipeImage.tsx'
import { Bone, Handoff, TextBone } from './Skeleton.tsx'

// Full-screen searchable list of published recipes, showing the children's
// ratings so it is easy to pick something everyone likes.
export default function RecipePicker({
  title,
  onPick,
  onClose,
}: {
  title: string
  onPick: (recipe: RecipeListItem) => void
  onClose: () => void
}) {
  const { data: recipes, isLoading } = useRecipes()
  const { data: members = [], isLoading: membersLoading } = useMembers()
  const [search, setSearch] = useState('')
  const children = members.filter((m) => m.role === 'child')

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (recipes ?? []).filter(
      (r) =>
        r.status === 'published' &&
        (!query || r.title.toLowerCase().includes(query) || r.tags.some((t) => t.includes(query))),
    )
  }, [recipes, search])
  const { data: imageUrls, isFetching: imagesLoading } = useRecipeImageUrls(visible.map((r) => r.image_path))

  // Close with Escape on a keyboard; stop the page behind from scrolling.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex w-full max-w-2xl items-center gap-2 px-5 py-3">
        <h2 className="flex-1 text-xl font-bold tracking-tight first-letter:uppercase">{title}</h2>
        <button type="button" onClick={onClose} className="min-h-11 px-2 font-semibold text-sage">
          Stäng
        </button>
      </div>
      <div className="mx-auto w-full max-w-2xl px-5 pb-3">
        <input
          type="search"
          autoFocus
          placeholder="Sök recept eller tagg"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="field w-full"
        />
      </div>
      <div className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-5 pb-4">
        <Handoff loading={isLoading || membersLoading} skeleton={<PickerSkeleton />}>
          <ul>
            {visible.length === 0 && (
              <li className="py-4 text-muted">Inga recept hittades.</li>
            )}
            {visible.map((recipe) => {
              const adults = adultAverage(recipe.recipe_ratings, members)
              return (
                <li key={recipe.id} className="mb-2.5">
                  <button
                    type="button"
                    onClick={() => onPick(recipe)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left shadow-card"
                  >
                    <RecipeImage
                      url={recipe.image_path ? imageUrls?.get(recipe.image_path) : undefined}
                      pending={!!recipe.image_path && imagesLoading}
                      title={recipe.title}
                      shape="h-14 w-14"
                      className="shrink-0 rounded-xl"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{recipe.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                        {recipe.time_minutes && (
                          <span className="flex items-center gap-1">
                            <Icon name="clock" size={15} />
                            {recipe.time_minutes} min
                          </span>
                        )}
                        {adults !== null && (
                          <span className="flex items-center gap-1" title="Vuxnas snittbetyg">
                            <Icon name="star" size={15} filled className="text-sun" />
                            {formatRating(adults)}
                          </span>
                        )}
                        {children.map((child) => {
                          const rating = ratingFor(recipe.recipe_ratings, child.id)
                          return (
                            <span key={child.id} title={`${child.display_name}s betyg`} className="flex items-center gap-1">
                              <MemberAvatar member={child} size={20} /> {rating ?? '–'}
                            </span>
                          )
                        })}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Handoff>
      </div>
    </div>
  )
}

function PickerSkeleton() {
  return Array.from({ length: 8 }, (_, i) => (
    <div key={i} className="mb-2.5 flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-card">
      <Bone className="h-14 w-14" />
      <span className="min-w-0 flex-1">
        <span className="block">
          <TextBone className={i % 2 ? 'w-32' : 'w-44'} />
        </span>
        <span className="mt-0.5 block text-sm">
          <TextBone className="w-28" />
        </span>
      </span>
    </div>
  ))
}

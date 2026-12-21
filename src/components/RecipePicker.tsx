import { useEffect, useMemo, useState } from 'react'
import { useMembers } from '../data/members.ts'
import { adultAverage, formatRating, ratingFor } from '../data/ratings.ts'
import { useRecipeImageUrls, useRecipes } from '../data/recipes.ts'
import type { RecipeListItem } from '../data/types.ts'
import MemberAvatar from './MemberAvatar.tsx'
import RecipeImage from './RecipeImage.tsx'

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
  const { data: members = [] } = useMembers()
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
  const { data: imageUrls } = useRecipeImageUrls(visible.map((r) => r.image_path))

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
      className="fixed inset-0 z-50 flex flex-col bg-slate-100 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex w-full max-w-2xl items-center gap-2 px-4 py-3">
        <h2 className="flex-1 text-lg font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-teal-700">
          Stäng
        </button>
      </div>
      <div className="mx-auto w-full max-w-2xl px-4 pb-2">
        <input
          type="search"
          autoFocus
          placeholder="Sök recept eller tagg"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-teal-600"
        />
      </div>
      <ul className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pb-4">
        {isLoading && <li className="py-4 text-slate-500">Laddar recept …</li>}
        {!isLoading && visible.length === 0 && (
          <li className="py-4 text-slate-500">Inga recept hittades.</li>
        )}
        {visible.map((recipe) => {
          const adults = adultAverage(recipe.recipe_ratings, members)
          return (
            <li key={recipe.id} className="mb-2">
              <button
                type="button"
                onClick={() => onPick(recipe)}
                className="flex w-full items-center gap-3 rounded-2xl bg-white p-2 text-left shadow-sm"
              >
                <RecipeImage
                  url={recipe.image_path ? imageUrls?.get(recipe.image_path) : undefined}
                  title={recipe.title}
                  className="w-14 shrink-0 rounded-lg"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{recipe.title}</span>
                  <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-slate-600">
                    {recipe.time_minutes && <span>⏱ {recipe.time_minutes} min</span>}
                    {adults !== null && <span>Vuxna ★ {formatRating(adults)}</span>}
                    {children.map((child) => {
                      const rating = ratingFor(recipe.recipe_ratings, child.id)
                      return (
                        <span key={child.id} title={`${child.display_name}s betyg`} className="flex items-center gap-1">
                          <MemberAvatar member={child} size={20} /> {rating ? `★ ${rating}` : '–'}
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
    </div>
  )
}

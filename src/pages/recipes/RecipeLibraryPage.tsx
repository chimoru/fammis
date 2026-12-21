import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import RecipeImage from '../../components/RecipeImage.tsx'
import { Card, ErrorText } from '../../components/ui.tsx'
import { useMembers } from '../../data/members.ts'
import { adultAverage, formatRating, ratingFor } from '../../data/ratings.ts'
import { useRecipeImageUrls, useRecipes } from '../../data/recipes.ts'
import type { Member, RecipeListItem } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'

// Sort key: "title", "adults" or a child's member id.
type SortKey = string

export default function RecipeLibraryPage() {
  const { data: recipes, isLoading, error } = useRecipes()
  const { data: members = [] } = useMembers()
  const [search, setSearch] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [sort, setSort] = useState<SortKey>('title')

  const children = members.filter((m) => m.role === 'child')
  const published = useMemo(() => recipes?.filter((r) => r.status === 'published') ?? [], [recipes])
  const drafts = recipes?.filter((r) => r.status === 'draft') ?? []
  const allTags = useMemo(() => [...new Set(published.flatMap((r) => r.tags))].sort(), [published])

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = published.filter(
      (r) =>
        (!query || r.title.toLowerCase().includes(query) || r.tags.some((t) => t.includes(query))) &&
        selectedTags.every((t) => r.tags.includes(t)),
    )
    if (sort === 'title') return filtered
    const score = (r: RecipeListItem) =>
      sort === 'adults' ? adultAverage(r.recipe_ratings, members) : ratingFor(r.recipe_ratings, sort)
    // Highest first; unrated last.
    return [...filtered].sort((a, b) => (score(b) ?? -1) - (score(a) ?? -1))
  }, [published, search, selectedTags, sort, members])

  const { data: imageUrls } = useRecipeImageUrls(visible.map((r) => r.image_path))

  function toggleTag(tag: string) {
    setSelectedTags((current) =>
      current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag],
    )
  }

  return (
    <>
      <PageHeader title="Recept">
        <Link to="/recept/importera" className="rounded-xl px-3 py-2 text-sm text-teal-700 ring-1 ring-teal-700">
          Importera
        </Link>
        <Link to="/recept/ny" className="rounded-xl bg-teal-700 px-3 py-2 text-sm font-medium text-white">
          + Nytt
        </Link>
      </PageHeader>

      {isLoading && <p className="text-slate-500">Laddar recept …</p>}
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      {drafts.length > 0 && (
        <Card className="mb-4 border-l-4 border-amber-400">
          <h2 className="mb-2 font-semibold text-slate-900">Utkast som väntar ({drafts.length})</h2>
          <ul className="divide-y divide-slate-100">
            {drafts.map((d) => (
              <li key={d.id}>
                <Link to={`/recept/${d.id}/redigera`} className="flex items-center justify-between py-2">
                  <span className="text-slate-900">{d.title}</span>
                  <span className="text-sm text-teal-700">Granska ›</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {recipes && (
        <>
          <div className="mb-3 flex flex-col gap-2">
            <input
              type="search"
              placeholder="Sök recept eller tagg"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-teal-600"
            />
            <label className="flex items-center gap-2 text-sm text-slate-600">
              Sortera:
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-2 text-base"
              >
                <option value="title">Namn (A–Ö)</option>
                <option value="adults">Vuxnas betyg</option>
                {children.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name}s betyg
                  </option>
                ))}
              </select>
            </label>
            {allTags.length > 0 && (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    aria-pressed={selectedTags.includes(tag)}
                    className={`shrink-0 rounded-full px-3 py-1 text-sm ${
                      selectedTags.includes(tag) ? 'bg-teal-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {published.length === 0 ? (
            <Card className="py-10 text-center text-slate-500">
              <div className="text-4xl" aria-hidden>
                📖
              </div>
              <p className="mt-2">Inga recept ännu. Tryck på "+ Nytt" eller "Importera".</p>
            </Card>
          ) : visible.length === 0 ? (
            <p className="py-6 text-center text-slate-500">Inga recept matchar sökningen.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {visible.map((recipe) => (
                <li key={recipe.id}>
                  <RecipeCard
                    recipe={recipe}
                    imageUrl={recipe.image_path ? imageUrls?.get(recipe.image_path) : undefined}
                    members={members}
                    childMembers={children}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

function RecipeCard({
  recipe,
  imageUrl,
  members,
  childMembers,
}: {
  recipe: RecipeListItem
  imageUrl: string | undefined
  members: Member[]
  childMembers: Member[]
}) {
  const adults = adultAverage(recipe.recipe_ratings, members)
  return (
    <Link to={`/recept/${recipe.id}`} className="block overflow-hidden rounded-2xl bg-white shadow-sm">
      <RecipeImage url={imageUrl} title={recipe.title} />
      <div className="p-2">
        <h3 className="line-clamp-2 font-semibold leading-tight text-slate-900">{recipe.title}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
          {recipe.time_minutes && <span>⏱ {recipe.time_minutes} min</span>}
          {adults !== null && <span title="Vuxnas snittbetyg">★ {formatRating(adults)}</span>}
          {childMembers.map((child) => {
            const rating = ratingFor(recipe.recipe_ratings, child.id)
            return rating === null ? null : (
              <span key={child.id} title={`${child.display_name}s betyg`} className="flex items-center gap-0.5">
                <MemberAvatar member={child} size={18} /> {rating}
              </span>
            )
          })}
        </div>
      </div>
    </Link>
  )
}

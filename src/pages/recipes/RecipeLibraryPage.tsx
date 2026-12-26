import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import Icon from '../../components/Icon.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import RecipeImage from '../../components/RecipeImage.tsx'
import { Bone, Handoff, TextBone } from '../../components/Skeleton.tsx'
import { EmptyState, ErrorText, Notice } from '../../components/ui.tsx'
import { useMembers } from '../../data/members.ts'
import { adultAverage, formatRating, ratingFor } from '../../data/ratings.ts'
import { useRecipeImageUrls, useRecipes } from '../../data/recipes.ts'
import type { Member, RecipeListItem } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'

// Sort key: "title", "adults" or a child's member id.
type SortKey = string

export default function RecipeLibraryPage() {
  const { data: recipes, isLoading: recipesLoading, error } = useRecipes()
  const { data: members = [], isLoading: membersLoading } = useMembers()
  const isLoading = recipesLoading || membersLoading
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

  const { data: imageUrls, isFetching: imagesLoading } = useRecipeImageUrls(visible.map((r) => r.image_path))

  // The filters are pinned, so they can be changed far down the page. Go back to the
  // top so the result is shown from its first recipe.
  function changeTags(tags: string[]) {
    setSelectedTags(tags)
    window.scrollTo(0, 0)
  }

  function toggleTag(tag: string) {
    changeTags(selectedTags.includes(tag) ? selectedTags.filter((t) => t !== tag) : [...selectedTags, tag])
  }

  return (
    <>
      <PageHeader
        title="Recept"
        pinned={(recipes || isLoading) && (
          <Handoff loading={isLoading} skeleton={<FiltersSkeleton />}>
            <div className="flex flex-col gap-3">
              <div className="flex gap-2">
                <label className="field flex flex-1 items-center gap-2.5 border-transparent! text-muted! focus-within:border-sage!">
                  <Icon name="search" size={20} />
                  <input
                    type="search"
                    aria-label="Sök recept eller tagg"
                    placeholder="Sök recept eller tagg"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      window.scrollTo(0, 0)
                    }}
                    className="w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
                  />
                </label>
                {/* The native menu lies invisibly on top of the icon. */}
                <span className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl focus-within:ring-2 focus-within:ring-sage ${sort === 'title' ? 'bg-white text-ink' : 'bg-sage-soft text-sage'}`}>
                  <Icon name="sliders" />
                  <select
                    aria-label="Sortera"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value)
                      window.scrollTo(0, 0)
                    }}
                    className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
                  >
                    <option value="title">Namn (A–Ö)</option>
                    <option value="adults">Vuxnas betyg</option>
                    {children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.display_name}s betyg
                      </option>
                    ))}
                  </select>
                </span>
              </div>
              {allTags.length > 0 && (
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
                  <TagChip selected={selectedTags.length === 0} onClick={() => changeTags([])}>
                    Alla
                  </TagChip>
                  {allTags.map((tag) => (
                    <TagChip key={tag} selected={selectedTags.includes(tag)} onClick={() => toggleTag(tag)}>
                      {tag}
                    </TagChip>
                  ))}
                </div>
              )}
              {sort !== 'title' && (
                <p className="text-sm text-muted">
                  Högst betyg först: {sort === 'adults' ? 'vuxna' : children.find((c) => c.id === sort)?.display_name}
                </p>
              )}
            </div>
          </Handoff>
        )}
      >
        <Link to="/recept/importera" aria-label="Importera recept" className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-ink shadow-card">
          <Icon name="download" />
        </Link>
        <Link to="/recept/ny" className="flex min-h-11 items-center gap-1.5 rounded-2xl bg-sage pr-4 pl-3 font-semibold text-white">
          <Icon name="plus" size={20} />
          Nytt
        </Link>
      </PageHeader>

      <ErrorText>{error && errorMessage(error)}</ErrorText>

      <Handoff loading={isLoading} skeleton={<CardsSkeleton />}>
        {recipes && (
          <>
            {drafts.length > 0 && (
              <Notice className="mb-4">
                <h2 className="font-semibold">{drafts.length} utkast väntar</h2>
                <ul>
                  {drafts.map((d) => (
                    <li key={d.id}>
                      <Link to={`/recept/${d.id}/redigera`} className="flex min-h-11 items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sun-ink">{d.title}</span>
                        <span className="flex shrink-0 items-center text-[15px] font-semibold">
                          Granska
                          <Icon name="chevronRight" size={18} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Notice>
            )}

            {published.length === 0 ? (
              <EmptyState icon="book">Inga recept ännu. Tryck på "Nytt" eller importera ett recept.</EmptyState>
            ) : visible.length === 0 ? (
              <p className="py-6 text-center text-muted">Inga recept matchar sökningen.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                {visible.map((recipe) => (
                  <li key={recipe.id}>
                    <RecipeCard
                      recipe={recipe}
                      imageUrl={recipe.image_path ? imageUrls?.get(recipe.image_path) : undefined}
                      imagePending={!!recipe.image_path && imagesLoading}
                      members={members}
                      childMembers={children}
                    />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Handoff>
    </>
  )
}

function FiltersSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Bone className="h-12 flex-1 rounded-2xl bg-white" />
        <Bone className="h-12 w-12 rounded-2xl bg-white" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {['w-16', 'w-24', 'w-20', 'w-28', 'w-20'].map((width, i) => (
          <Bone key={i} className={`h-11 rounded-full bg-white ${width}`} />
        ))}
      </div>
    </div>
  )
}

function CardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="overflow-hidden rounded-3xl bg-white shadow-card">
          <Bone className="aspect-square rounded-none" />
          <div className="flex flex-col gap-1.5 px-3 pt-2.5 pb-3 text-sm">
            <span className="text-base leading-tight">
              <TextBone className={i % 2 ? 'w-28' : 'w-20'} />
            </span>
            <span>
              <TextBone className="w-24" />
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

function RecipeCard({
  recipe,
  imageUrl,
  imagePending,
  members,
  childMembers,
}: {
  recipe: RecipeListItem
  imageUrl: string | undefined
  imagePending: boolean
  members: Member[]
  childMembers: Member[]
}) {
  const adults = adultAverage(recipe.recipe_ratings, members)
  const kidRatings = childMembers.flatMap((child) => {
    const rating = ratingFor(recipe.recipe_ratings, child.id)
    return rating === null ? [] : [{ child, rating }]
  })
  return (
    <Link to={`/recept/${recipe.id}`} className="block h-full overflow-hidden rounded-3xl bg-white shadow-card">
      <RecipeImage url={imageUrl} pending={imagePending} title={recipe.title} shape="aspect-square" />
      <div className="flex flex-col gap-1.5 px-3 pt-2.5 pb-3 text-sm text-muted">
        <h3 className="line-clamp-2 text-base leading-tight font-semibold break-words text-ink">{recipe.title}</h3>
        {(recipe.time_minutes || adults !== null) && (
          <div className="flex flex-wrap items-center gap-x-2.5">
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
          </div>
        )}
        {kidRatings.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {kidRatings.map(({ child, rating }) => (
              <span key={child.id} title={`${child.display_name}s betyg`} className="flex items-center gap-1">
                <MemberAvatar member={child} size={20} /> {rating}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  )
}

function TagChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-h-11 shrink-0 rounded-full px-4 text-[15px] ${selected ? 'bg-sage font-semibold text-white' : 'bg-white font-medium text-ink'}`}
    >
      {children}
    </button>
  )
}

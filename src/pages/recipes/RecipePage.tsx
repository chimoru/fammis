import { Link, useNavigate, useParams } from 'react-router'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import RecipeImage from '../../components/RecipeImage.tsx'
import StarRating from '../../components/StarRating.tsx'
import { Button, Card, ErrorText } from '../../components/ui.tsx'
import { useMe, useMembers } from '../../data/members.ts'
import { adultAverage, formatRating, ratingFor } from '../../data/ratings.ts'
import { useDeleteRecipe, useRecipe, useRecipeImageUrls, useSetRating } from '../../data/recipes.ts'
import type { RecipeIngredient, RecipeWithDetails } from '../../data/types.ts'
import { formatAmount } from '../../data/units.ts'
import { errorMessage } from '../../lib/errors.ts'

export default function RecipePage() {
  const { id } = useParams()
  const { data: recipe, isLoading, error } = useRecipe(id)
  const { data: imageUrls } = useRecipeImageUrls([recipe?.image_path ?? null])

  if (isLoading) return <p className="text-slate-500">Laddar …</p>
  if (error) return <ErrorText>{errorMessage(error)}</ErrorText>
  if (!recipe) {
    return (
      <>
        <PageHeader title="Receptet finns inte" backTo="/recept" />
        <p className="text-slate-600">Det kan ha tagits bort.</p>
      </>
    )
  }

  const imageUrl = recipe.image_path ? imageUrls?.get(recipe.image_path) : undefined

  return (
    <>
      <PageHeader title={recipe.title} backTo="/recept" />

      {recipe.status === 'draft' && (
        <Card className="mb-4 border-l-4 border-amber-400">
          <p className="mb-2 text-slate-700">Det här är ett utkast och syns inte i biblioteket.</p>
          <Link to={`/recept/${recipe.id}/redigera`} className="text-teal-700 underline">
            Granska och publicera
          </Link>
        </Card>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <RecipeImage url={imageUrl} title={recipe.title} className="rounded-2xl sm:w-64 sm:shrink-0" />
        <div className="flex flex-col gap-2 text-slate-700">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {recipe.time_minutes && <span>⏱ {recipe.time_minutes} min</span>}
            {recipe.servings && <span>🍽 {recipe.servings} portioner</span>}
          </div>
          {recipe.source_url &&
            (isWebUrl(recipe.source_url) ? (
              <a href={recipe.source_url} target="_blank" rel="noreferrer" className="break-all text-teal-700 underline">
                Källa: {sourceLabel(recipe.source_url)}
              </a>
            ) : (
              <span className="break-all">Källa: {recipe.source_url}</span>
            ))}
          {recipe.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {recipe.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-white px-2 py-0.5 text-sm ring-1 ring-slate-300">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <RatingsSection recipe={recipe} />
      <IngredientsSection ingredients={recipe.recipe_ingredients} />

      {recipe.steps.length > 0 && (
        <Card className="mt-4">
          <h2 className="mb-2 text-lg font-semibold text-slate-900">Gör så här</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-slate-800">
            {recipe.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </Card>
      )}

      <RecipeActions recipe={recipe} />
    </>
  )
}

function RatingsSection({ recipe }: { recipe: RecipeWithDetails }) {
  const { data: me } = useMe()
  const { data: members = [] } = useMembers()
  const setRating = useSetRating()
  const adults = adultAverage(recipe.recipe_ratings, members)

  return (
    <Card className="mt-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold text-slate-900">Betyg</h2>
        {adults !== null && <span className="text-sm text-slate-600">Vuxna: ★ {formatRating(adults)}</span>}
      </div>
      <ul className="flex flex-col gap-1">
        {members.map((member) => (
          <li key={member.id} className="flex items-center gap-3">
            <MemberAvatar member={member} />
            <span className="flex-1 truncate text-slate-900">{member.display_name}</span>
            <StarRating
              label={`Betyg från ${member.display_name}`}
              value={ratingFor(recipe.recipe_ratings, member.id)}
              disabled={setRating.isPending || !me}
              onChange={(rating) =>
                setRating.mutate({ recipeId: recipe.id, memberId: member.id, rating, ratedBy: me!.id })
              }
            />
          </li>
        ))}
      </ul>
      <ErrorText>{setRating.error && errorMessage(setRating.error)}</ErrorText>
    </Card>
  )
}

function IngredientsSection({ ingredients }: { ingredients: RecipeIngredient[] }) {
  if (ingredients.length === 0) return null

  // Ungrouped ingredients first, then each group in the order it first appears.
  const groups = new Map<string | null, RecipeIngredient[]>([[null, []]])
  for (const ingredient of ingredients) {
    const key = ingredient.group_name
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(ingredient)
  }

  return (
    <Card className="mt-4">
      <h2 className="mb-2 text-lg font-semibold text-slate-900">Ingredienser</h2>
      {[...groups.entries()].map(([group, items]) =>
        items.length === 0 ? null : (
          <div key={group ?? ''} className="mb-3 last:mb-0">
            {group && <h3 className="mb-1 font-medium text-slate-700">{group}</h3>}
            <ul className="flex flex-col gap-1">
              {items.map((i) => (
                <li key={i.id} className="flex gap-2 text-slate-800">
                  <span className="w-20 shrink-0 text-right font-medium tabular-nums">
                    {formatAmount(i.amount)} {i.unit}
                  </span>
                  <span>
                    {i.name}
                    {i.note && <span className="text-slate-500">, {i.note}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ),
      )}
    </Card>
  )
}

function RecipeActions({ recipe }: { recipe: RecipeWithDetails }) {
  const navigate = useNavigate()
  const deleteRecipe = useDeleteRecipe()

  function handleDelete() {
    if (!window.confirm(`Ta bort "${recipe.title}"? Det går inte att ångra.`)) return
    deleteRecipe.mutate(recipe, { onSuccess: () => navigate('/recept', { replace: true }) })
  }

  return (
    <div className="mt-6 flex flex-col gap-2">
      <ErrorText>{deleteRecipe.error && errorMessage(deleteRecipe.error)}</ErrorText>
      <Link
        to={`/recept/${recipe.id}/redigera`}
        className="flex min-h-11 items-center justify-center rounded-xl bg-white font-medium text-slate-800 ring-1 ring-slate-300"
      >
        Redigera
      </Link>
      <Button variant="danger" onClick={handleDelete} disabled={deleteRecipe.isPending}>
        {deleteRecipe.isPending ? 'Tar bort …' : 'Ta bort recept'}
      </Button>
    </div>
  )
}

// Only http(s) links are clickable (imported JSON could contain e.g. "javascript:").
function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

function sourceLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

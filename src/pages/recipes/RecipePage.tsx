import { Link, useNavigate, useParams } from 'react-router'
import Icon from '../../components/Icon.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import RecipeImage from '../../components/RecipeImage.tsx'
import { Bone, Handoff, RowsSkeleton, TextBone } from '../../components/Skeleton.tsx'
import StarRating from '../../components/StarRating.tsx'
import { Button, Card, ErrorText, Notice, SectionTitle } from '../../components/ui.tsx'
import { useMe, useMembers } from '../../data/members.ts'
import { adultAverage, formatRating, ratingFor } from '../../data/ratings.ts'
import { useDeleteRecipe, useMayHaveImage, useRecipe, useRecipeImageUrls, useSetRating } from '../../data/recipes.ts'
import type { Member, RecipeIngredient, RecipeWithDetails } from '../../data/types.ts'
import { formatAmount } from '../../data/units.ts'
import { errorMessage } from '../../lib/errors.ts'

export default function RecipePage() {
  const { id } = useParams()
  const { data: recipe, isLoading, error } = useRecipe(id)
  const { data: members = [], isLoading: membersLoading } = useMembers()
  const withImage = useMayHaveImage(id)

  return (
    <Handoff loading={isLoading || membersLoading} skeleton={<RecipeSkeleton withImage={withImage} />}>
      <RecipeContent recipe={recipe} members={members} error={error} />
    </Handoff>
  )
}

function RecipeSkeleton({ withImage }: { withImage: boolean }) {
  return (
    <>
      {withImage ? (
        <>
          <Bone className="-mx-5 -mt-[calc(1.25rem+env(safe-area-inset-top))] h-96 rounded-none sm:h-[30rem]" />
          <div className="relative -mx-5 -mt-7 rounded-t-[28px] bg-paper px-5 pt-6 sm:mt-0">
            <p className="mb-2 text-[28px] leading-tight">
              <TextBone className="w-60" />
            </p>
          </div>
        </>
      ) : (
        <PageHeader title={<TextBone className="w-48" />} backTo="/recept" />
      )}
      <p className="mb-3 text-[15px]">
        <TextBone className="w-52" />
      </p>
      <div className="mb-3 flex gap-2">
        <Bone className="h-7 w-20 rounded-full" />
        <Bone className="h-7 w-16 rounded-full" />
      </div>
      <SectionTitle>
        <TextBone className="w-32" />
      </SectionTitle>
      <RowsSkeleton rows={6} lead="h-3 w-16" twoLines={false} rowClass="gap-3.5 px-4.5 py-2.5" />
    </>
  )
}

function RecipeContent({
  recipe,
  members,
  error,
}: {
  recipe: RecipeWithDetails | null | undefined
  members: Member[]
  error: Error | null
}) {
  const { data: imageUrls, isFetching: imagesLoading } = useRecipeImageUrls([recipe?.image_path ?? null])

  if (error) return <ErrorText>{errorMessage(error)}</ErrorText>
  if (!recipe) {
    return (
      <>
        <PageHeader title="Receptet finns inte" backTo="/recept" />
        <p className="text-muted">Det kan ha tagits bort.</p>
      </>
    )
  }

  const imageUrl = recipe.image_path ? imageUrls?.get(recipe.image_path) : undefined

  const adults = adultAverage(recipe.recipe_ratings, members)
  const roundButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-ink shadow-card'
  const editLink = (
    <Link to={`/recept/${recipe.id}/redigera`} className={roundButton} aria-label="Redigera recept">
      <Icon name="pencil" />
    </Link>
  )

  return (
    <>
      {recipe.image_path ? (
        <>
          {/* The photo goes edge to edge, up under the status bar. */}
          <div className="relative -mx-5 -mt-[calc(1.25rem+env(safe-area-inset-top))]">
            <RecipeImage url={imageUrl} pending={imagesLoading} title={recipe.title} shape="h-96 sm:h-[30rem]" className="sm:rounded-b-3xl" />
            <div className="absolute inset-x-5 top-[calc(1rem+env(safe-area-inset-top))] flex justify-between">
              <Link to="/recept" className={roundButton} aria-label="Tillbaka">
                <Icon name="chevronLeft" />
              </Link>
              {editLink}
            </div>
          </div>
          <div className="relative -mx-5 -mt-7 rounded-t-[28px] bg-paper px-5 pt-6 sm:mt-0">
            <h1 className="mb-2 text-[28px] leading-tight font-bold tracking-tight break-words">{recipe.title}</h1>
          </div>
        </>
      ) : (
        <PageHeader title={recipe.title} backTo="/recept">
          {editLink}
        </PageHeader>
      )}

      <div className="mb-3 flex flex-col gap-3 text-[15px] text-muted">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {recipe.time_minutes && (
            <span className="flex items-center gap-1.5">
              <Icon name="clock" size={17} />
              {recipe.time_minutes} min
            </span>
          )}
          {recipe.servings && (
            <span className="flex items-center gap-1.5">
              <Icon name="users" size={17} />
              {recipe.servings} portioner
            </span>
          )}
          {adults !== null && (
            <span className="flex items-center gap-1.5">
              <Icon name="star" size={17} filled className="text-sun" />
              {formatRating(adults)} vuxna
            </span>
          )}
        </div>
        {recipe.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {recipe.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-sand px-3 py-1 text-sm font-medium text-ink">
                {tag}
              </span>
            ))}
          </div>
        )}
        {recipe.source_url &&
          (isWebUrl(recipe.source_url) ? (
            <a href={recipe.source_url} target="_blank" rel="noreferrer" className="font-semibold break-all text-sage">
              Källa: {sourceLabel(recipe.source_url)}
            </a>
          ) : (
            <span className="break-all">Källa: {recipe.source_url}</span>
          ))}
      </div>

      {recipe.status === 'draft' && (
        <Notice className="mb-3">
          <p>Det här är ett utkast och syns inte i biblioteket.</p>
          <Link to={`/recept/${recipe.id}/redigera`} className="flex min-h-11 items-center font-semibold">
            Granska och publicera
            <Icon name="chevronRight" size={18} />
          </Link>
        </Notice>
      )}

      <IngredientsSection ingredients={recipe.recipe_ingredients} />

      {recipe.steps.length > 0 && (
        <section className="mt-3">
          <SectionTitle>Gör så här</SectionTitle>
          <Card className="p-4.5 select-text">
            <ol className="flex flex-col gap-4">
              {recipe.steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage-soft text-[15px] font-bold text-sage">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 pt-0.5 break-words">{step}</span>
                </li>
              ))}
            </ol>
          </Card>
        </section>
      )}

      <RatingsSection recipe={recipe} members={members} />
      <RecipeActions recipe={recipe} />
    </>
  )
}

function RatingsSection({ recipe, members }: { recipe: RecipeWithDetails; members: Member[] }) {
  const { data: me } = useMe()
  const setRating = useSetRating()

  return (
    <section className="mt-3">
      <SectionTitle>Familjens betyg</SectionTitle>
      <Card className="px-4.5 py-1">
        <ul className="divide-y divide-line">
          {members.map((member) => (
            <li key={member.id} className="flex items-center gap-3 py-2">
              <MemberAvatar member={member} size={38} />
              <span className="min-w-0 flex-1 truncate font-medium">{member.display_name}</span>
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
      </Card>
      <ErrorText>{setRating.error && errorMessage(setRating.error)}</ErrorText>
    </section>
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
    <section>
      <SectionTitle>Ingredienser</SectionTitle>
      <Card className="px-4.5 py-1.5 select-text">
        {[...groups.entries()].map(([group, items]) =>
          items.length === 0 ? null : (
            <div key={group ?? ''}>
              {group && <h3 className="pt-3 pb-1 font-bold">{group}</h3>}
              <ul className="divide-y divide-line">
                {items.map((i) => (
                  <li key={i.id} className="flex gap-3.5 py-2.5">
                    <span className="w-20 shrink-0 font-semibold tabular-nums">
                      {formatAmount(i.amount)} {i.unit}
                    </span>
                    <span className="min-w-0 flex-1 break-words">
                      {i.name}
                      {i.note && <span className="text-muted">, {i.note}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
      </Card>
    </section>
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
    <div className="mt-4 flex flex-col gap-2">
      <ErrorText>{deleteRecipe.error && errorMessage(deleteRecipe.error)}</ErrorText>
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

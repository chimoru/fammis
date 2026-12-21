import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { useNavigate, useParams } from 'react-router'
import PageHeader from '../../components/PageHeader.tsx'
import RecipeImage from '../../components/RecipeImage.tsx'
import { Button, Card, ErrorText, TextField } from '../../components/ui.tsx'
import { useMe } from '../../data/members.ts'
import { useRecipe, useRecipeImageUrls, useSaveRecipe, type ImageChange } from '../../data/recipes.ts'
import type { IngredientInput, RecipeStatus, RecipeWithDetails } from '../../data/types.ts'
import { formatAmount, isKnownUnit, normalizeTags, parseAmount, UNITS } from '../../data/units.ts'
import { errorMessage } from '../../lib/errors.ts'
import { processRecipeImage } from '../../lib/recipeImage.ts'

// Form state keeps numbers as text so the user can type freely ("1,5").
interface IngredientRow {
  key: number
  amount: string
  unit: string
  name: string
  note: string
  group: string
}

interface FormState {
  title: string
  servings: string
  timeMinutes: string
  sourceUrl: string
  tags: string
  steps: string[]
  ingredients: IngredientRow[]
}

let nextKey = 1
const emptyIngredient = (): IngredientRow => ({ key: nextKey++, amount: '', unit: '', name: '', note: '', group: '' })

function toFormState(recipe: RecipeWithDetails | null): FormState {
  if (!recipe) {
    return { title: '', servings: '4', timeMinutes: '', sourceUrl: '', tags: '', steps: [''], ingredients: [emptyIngredient()] }
  }
  return {
    title: recipe.title,
    servings: recipe.servings?.toString() ?? '',
    timeMinutes: recipe.time_minutes?.toString() ?? '',
    sourceUrl: recipe.source_url ?? '',
    tags: recipe.tags.join(', '),
    steps: recipe.steps.length ? recipe.steps : [''],
    ingredients: recipe.recipe_ingredients.length
      ? recipe.recipe_ingredients.map((i) => ({
          key: nextKey++,
          amount: formatAmount(i.amount),
          unit: i.unit ?? '',
          name: i.name,
          note: i.note ?? '',
          group: i.group_name ?? '',
        }))
      : [emptyIngredient()],
  }
}

/** Route: /recept/ny (new) and /recept/:id/redigera (edit or review draft). */
export default function RecipeFormPage() {
  const { id } = useParams()
  const { data: recipe, isLoading, error } = useRecipe(id)

  if (id && isLoading) return <p className="text-slate-500">Laddar …</p>
  if (error) return <ErrorText>{errorMessage(error)}</ErrorText>
  if (id && !recipe) return <ErrorText>Receptet finns inte.</ErrorText>

  // key: reset the form when switching between recipes.
  return <RecipeForm key={id ?? 'new'} recipe={recipe ?? null} />
}

function RecipeForm({ recipe }: { recipe: RecipeWithDetails | null }) {
  const navigate = useNavigate()
  const { data: me } = useMe()
  const saveRecipe = useSaveRecipe()
  const [form, setForm] = useState<FormState>(() => toFormState(recipe))
  const [validationError, setValidationError] = useState<string | null>(null)

  const isNew = !recipe
  const isDraft = recipe?.status === 'draft'

  function update<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  function submit(status: RecipeStatus, image: ImageChange) {
    const result = validate(form)
    if (typeof result === 'string') {
      setValidationError(result)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setValidationError(null)
    saveRecipe.mutate(
      {
        householdId: me!.household_id,
        recipe: { ...result.recipe, id: recipe?.id, status },
        ingredients: result.ingredients,
        previousImagePath: recipe?.image_path ?? null,
        image,
      },
      { onSuccess: (savedId) => navigate(`/recept/${savedId}`, { replace: true }) },
    )
  }

  return (
    <>
      <PageHeader
        title={isNew ? 'Nytt recept' : isDraft ? 'Granska utkast' : 'Redigera recept'}
        backTo={recipe ? `/recept/${recipe.id}` : '/recept'}
      />
      {isDraft && (
        <Card className="mb-4 border-l-4 border-amber-400 text-slate-700">
          Kontrollera receptet och tryck på <strong>Publicera</strong> när det ser rätt ut.
        </Card>
      )}
      <ErrorText>{validationError}</ErrorText>

      <ImageAndForm
        recipe={recipe}
        form={form}
        update={update}
        setForm={setForm}
        busy={saveRecipe.isPending}
        error={saveRecipe.error ? errorMessage(saveRecipe.error) : null}
        primaryLabel={isDraft ? 'Publicera' : 'Spara'}
        onSubmit={(image) => submit('published', image)}
        onSaveDraft={isDraft ? (image) => submit('draft', image) : undefined}
      />
    </>
  )
}

function ImageAndForm({
  recipe,
  form,
  update,
  setForm,
  busy,
  error,
  primaryLabel,
  onSubmit,
  onSaveDraft,
}: {
  recipe: RecipeWithDetails | null
  form: FormState
  update: <K extends keyof FormState>(field: K, value: FormState[K]) => void
  setForm: Dispatch<SetStateAction<FormState>>
  busy: boolean
  error: string | null
  primaryLabel: string
  onSubmit: (image: ImageChange) => void
  onSaveDraft?: (image: ImageChange) => void
}) {
  const [image, setImage] = useState<ImageChange>({ kind: 'keep' })
  const [processing, setProcessing] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const { data: imageUrls } = useRecipeImageUrls([recipe?.image_path ?? null])
  const currentUrl = recipe?.image_path ? imageUrls?.get(recipe.image_path) : undefined

  // Free the object URL of the preview when it is replaced or the form closes.
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  async function handleFile(file: File | undefined) {
    if (!file) return
    setProcessing(true)
    setImageError(null)
    try {
      const blob = await processRecipeImage(file)
      setImage({ kind: 'replace', blob })
      setPreviewUrl(URL.createObjectURL(blob))
    } catch {
      setImageError('Bilden kunde inte läsas. Prova en annan bild.')
    } finally {
      setProcessing(false)
    }
  }

  function removeImage() {
    setImage({ kind: 'remove' })
    setPreviewUrl(null)
  }

  const shownUrl = image.kind === 'replace' ? (previewUrl ?? undefined) : image.kind === 'remove' ? undefined : currentUrl
  const hasImage = !!shownUrl

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    onSubmit(image)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold text-slate-900">Bild</h2>
        <RecipeImage url={shownUrl} title={form.title} className="mx-auto w-40 rounded-xl" />
        {processing && <p className="text-center text-sm text-slate-500">Förbereder bilden …</p>}
        <ErrorText>{imageError}</ErrorText>
        <div className="flex gap-2">
          <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-white px-3 font-medium text-slate-800 ring-1 ring-slate-300">
            {hasImage ? 'Byt bild' : 'Välj bild'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                handleFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {hasImage && (
            <Button type="button" variant="danger" onClick={removeImage}>
              Ta bort bild
            </Button>
          )}
        </div>
        <p className="text-xs text-slate-500">Bilden beskärs till stående format (4:5) och förminskas automatiskt.</p>
      </Card>

      <Card className="flex flex-col gap-3">
        <TextField label="Titel" required maxLength={200} value={form.title} onChange={(e) => update('title', e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Portioner" inputMode="numeric" value={form.servings} onChange={(e) => update('servings', e.target.value)} />
          <TextField label="Tid (minuter)" inputMode="numeric" value={form.timeMinutes} onChange={(e) => update('timeMinutes', e.target.value)} />
        </div>
        <TextField label="Källa (länk)" type="url" inputMode="url" value={form.sourceUrl} onChange={(e) => update('sourceUrl', e.target.value)} />
        <TextField
          label="Taggar (separera med komma)"
          placeholder="vardag, middag, kyckling"
          value={form.tags}
          onChange={(e) => update('tags', e.target.value)}
        />
      </Card>

      <IngredientsEditor rows={form.ingredients} setRows={(fn) => setForm((f) => ({ ...f, ingredients: fn(f.ingredients) }))} />
      <StepsEditor steps={form.steps} setSteps={(steps) => update('steps', steps)} />

      <ErrorText>{error}</ErrorText>
      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={busy || processing}>
          {busy ? 'Sparar …' : primaryLabel}
        </Button>
        {onSaveDraft && (
          <Button type="button" variant="secondary" disabled={busy || processing} onClick={() => onSaveDraft(image)}>
            Spara som utkast
          </Button>
        )}
      </div>
    </form>
  )
}

function IngredientsEditor({
  rows,
  setRows,
}: {
  rows: IngredientRow[]
  setRows: (fn: (rows: IngredientRow[]) => IngredientRow[]) => void
}) {
  const groups = [...new Set(rows.map((r) => r.group.trim()).filter(Boolean))]

  function change(key: number, field: keyof IngredientRow, value: string) {
    setRows((current) => current.map((r) => (r.key === key ? { ...r, [field]: value } : r)))
  }

  function move(index: number, delta: number) {
    setRows((current) => {
      const target = index + delta
      if (target < 0 || target >= current.length) return current
      const copy = [...current]
      ;[copy[index], copy[target]] = [copy[target], copy[index]]
      return copy
    })
  }

  // No width here: each field sets its own (fixed width or flex-1). Mixing w-full with
  // w-16 made the amount field take the whole row on iPhone.
  const inputClass =
    'min-h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-base outline-none focus:border-teal-600'

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold text-slate-900">Ingredienser</h2>
      <datalist id="unit-options">
        {UNITS.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <datalist id="group-options">
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>

      {rows.map((row, index) => {
        const amountInvalid = Number.isNaN(parseAmount(row.amount))
        const unknownUnit = !isKnownUnit(row.unit.trim() || null)
        return (
          <div key={row.key} className="flex flex-col gap-1 rounded-xl bg-slate-50 p-2">
            <div className="flex gap-1">
              <input
                aria-label="Mängd"
                placeholder="Mängd"
                inputMode="decimal"
                value={row.amount}
                onChange={(e) => change(row.key, 'amount', e.target.value)}
                className={`${inputClass} w-[4.5rem] shrink-0 ${amountInvalid ? 'border-red-500' : ''}`}
              />
              <input
                aria-label="Enhet"
                placeholder="Enhet"
                list="unit-options"
                autoCapitalize="none"
                value={row.unit}
                onChange={(e) => change(row.key, 'unit', e.target.value)}
                className={`${inputClass} w-20 shrink-0`}
              />
              <input
                aria-label="Vara"
                placeholder="Vara"
                value={row.name}
                onChange={(e) => change(row.key, 'name', e.target.value)}
                className={`${inputClass} w-0 flex-1`}
              />
            </div>
            <div className="flex gap-1">
              <input
                aria-label="Notering"
                placeholder="Notering"
                value={row.note}
                onChange={(e) => change(row.key, 'note', e.target.value)}
                className={`${inputClass} w-0 flex-1`}
              />
              <input
                aria-label="Grupp"
                placeholder="Grupp"
                list="group-options"
                value={row.group}
                onChange={(e) => change(row.key, 'group', e.target.value)}
                className={`${inputClass} w-28 shrink-0`}
              />
            </div>
            <div className="flex items-center gap-1 text-sm">
              {amountInvalid && <span className="text-red-700">Mängden måste vara ett tal.</span>}
              {unknownUnit && !amountInvalid && (
                <span className="text-amber-700">Okänd enhet – sparas som den är.</span>
              )}
              <span className="flex-1" />
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0} className="px-2 py-1 text-slate-500 disabled:opacity-30" aria-label="Flytta upp">
                ↑
              </button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === rows.length - 1} className="px-2 py-1 text-slate-500 disabled:opacity-30" aria-label="Flytta ner">
                ↓
              </button>
              <button
                type="button"
                onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                className="px-2 py-1 text-red-700"
              >
                Ta bort
              </button>
            </div>
          </div>
        )
      })}
      <Button type="button" variant="secondary" onClick={() => setRows((current) => [...current, emptyIngredient()])}>
        + Lägg till ingrediens
      </Button>
    </Card>
  )
}

function StepsEditor({ steps, setSteps }: { steps: string[]; setSteps: (steps: string[]) => void }) {
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold text-slate-900">Gör så här</h2>
      {steps.map((step, index) => (
        <div key={index} className="flex gap-2">
          <span className="pt-2 font-medium text-slate-500">{index + 1}.</span>
          <textarea
            aria-label={`Steg ${index + 1}`}
            rows={2}
            value={step}
            onChange={(e) => setSteps(steps.map((s, i) => (i === index ? e.target.value : s)))}
            className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-base outline-none focus:border-teal-600"
          />
          <button
            type="button"
            onClick={() => setSteps(steps.filter((_, i) => i !== index))}
            className="px-1 text-red-700"
            aria-label={`Ta bort steg ${index + 1}`}
          >
            ✕
          </button>
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={() => setSteps([...steps, ''])}>
        + Lägg till steg
      </Button>
    </Card>
  )
}

/** Converts the form to save data, or returns a Swedish error message. */
function validate(form: FormState) {
  const title = form.title.trim()
  if (!title) return 'Receptet behöver en titel.'

  const servings = parsePositiveInt(form.servings)
  if (servings === 'invalid') return 'Portioner måste vara ett heltal större än 0.'
  const timeMinutes = parsePositiveInt(form.timeMinutes)
  if (timeMinutes === 'invalid') return 'Tiden måste anges i hela minuter.'

  const ingredients: IngredientInput[] = []
  for (const row of form.ingredients) {
    const name = row.name.trim()
    if (!name && !row.amount.trim() && !row.unit.trim()) continue // empty row
    if (!name) return 'Varje ingrediens med mängd eller enhet behöver ett namn på varan.'
    const amount = parseAmount(row.amount)
    if (Number.isNaN(amount)) return `Mängden för "${name}" måste vara ett tal.`
    ingredients.push({
      amount,
      unit: row.unit.trim() || null,
      name,
      note: row.note.trim() || null,
      group_name: row.group.trim() || null,
    })
  }

  return {
    recipe: {
      title,
      servings,
      time_minutes: timeMinutes,
      source_url: form.sourceUrl.trim() || null,
      tags: normalizeTags(form.tags.split(',')),
      steps: form.steps.map((s) => s.trim()).filter(Boolean),
    },
    ingredients,
  }
}

function parsePositiveInt(text: string): number | null | 'invalid' {
  const value = text.trim()
  if (!value) return null
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : 'invalid'
}

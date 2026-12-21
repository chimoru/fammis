import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText } from '../../components/ui.tsx'
import { useMe } from '../../data/members.ts'
import { parseRecipeJson } from '../../data/recipeJson.ts'
import { useSaveRecipe } from '../../data/recipes.ts'
import { errorMessage } from '../../lib/errors.ts'

// Paste a recipe in the JSON format (PLAN.md appendix A). It is saved as a
// draft and opened in the form for review before it is published.
export default function ImportJsonPage() {
  const navigate = useNavigate()
  const { data: me } = useMe()
  const saveRecipe = useSaveRecipe()
  const [text, setText] = useState('')
  const [parseError, setParseError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseRecipeJson(text)
    if (!parsed.ok) {
      setParseError(parsed.error)
      return
    }
    setParseError(null)
    saveRecipe.mutate(
      {
        householdId: me!.household_id,
        recipe: { ...parsed.recipe, status: 'draft' },
        ingredients: parsed.ingredients,
        previousImagePath: null,
        image: { kind: 'keep' }, // image_file is ignored for pasted JSON
      },
      { onSuccess: (id) => navigate(`/recept/${id}/redigera`, { replace: true }) },
    )
  }

  return (
    <>
      <PageHeader title="Klistra in JSON" backTo="/recept" />
      <Card>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <p className="text-sm text-slate-600">
            Klistra in ett recept i JSON-format. Det sparas som utkast och öppnas så att du kan granska det
            innan det publiceras.
          </p>
          <textarea
            aria-label="Recept i JSON-format"
            rows={12}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='{ "title": "…", "ingredients": [ … ] }'
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            className="rounded-xl border border-slate-300 bg-white p-3 font-mono text-sm outline-none focus:border-teal-600"
          />
          <ErrorText>{parseError ?? (saveRecipe.error && errorMessage(saveRecipe.error))}</ErrorText>
          <Button type="submit" disabled={!text.trim() || saveRecipe.isPending}>
            {saveRecipe.isPending ? 'Sparar …' : 'Läs in som utkast'}
          </Button>
        </form>
      </Card>
    </>
  )
}

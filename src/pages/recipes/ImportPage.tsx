import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import type { IconName } from '../../components/Icon.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText, IconTile, SuccessText } from '../../components/ui.tsx'
import { useMe } from '../../data/members.ts'
import { parseRecipeJson } from '../../data/recipeJson.ts'
import { useSaveRecipe } from '../../data/recipes.ts'
import type { IngredientInput, RecipeInput } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { callFunction } from '../../lib/functions.ts'

// Recept → Importera: every way to add recipes except writing them by hand.
// Imported recipes are saved as drafts and reviewed before they are published.
export default function ImportPage() {
  return (
    <>
      <PageHeader title="Importera recept" backTo="/recept" />
      <div className="flex flex-col gap-4">
        <ImportFromUrl />
        <SaveInstagramLink />
        <ImportFromDrive />
        <ImportFromJson />
      </div>
    </>
  )
}

function Section({ icon, title, text, children }: { icon: IconName; title: string; text: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex gap-3.5">
        <IconTile name={icon} />
        <div className="min-w-0 flex-1">
          <h2 className="leading-tight font-bold">{title}</h2>
          <p className="mt-1 text-sm text-muted">{text}</p>
        </div>
      </div>
      {children}
    </Card>
  )
}

const inputClass =
  'field w-0 flex-1'

/** Saves parsed recipe data as a draft and opens it in the form. */
function useSaveDraftAndOpen() {
  const navigate = useNavigate()
  const { data: me } = useMe()
  const saveRecipe = useSaveRecipe()
  return {
    saveRecipe,
    save: (recipe: RecipeInput, ingredients: IngredientInput[]) =>
      saveRecipe.mutateAsync({
        householdId: me!.household_id,
        recipe: { ...recipe, status: 'draft' },
        ingredients,
        previousImagePath: null,
        image: { kind: 'keep' },
      }).then((id) => navigate(`/recept/${id}/redigera`, { replace: true })),
  }
}

function ImportFromUrl() {
  const { save } = useSaveDraftAndOpen()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await callFunction<{ recipe: RecipeInput; ingredients: IngredientInput[] }>('import-recipe-url', {
        url: url.trim(),
      })
      await save(result.recipe, result.ingredients)
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Section icon="link" title="Klistra in länk till en receptsida" text="T.ex. från ICA eller Arla. Receptet hämtas och öppnas som utkast. Saknar det bild läggs det i missing-images.txt på Drive, så att AI-assistenten kan skapa en.">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input type="url" inputMode="url" placeholder="https://…" aria-label="Länk till receptsida" value={url} onChange={(e) => setUrl(e.target.value)} className={inputClass} />
        <Button type="submit" disabled={!url.trim() || busy}>
          {busy ? 'Hämtar …' : 'Hämta'}
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Section>
  )
}

function SaveInstagramLink() {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      await callFunction('save-recipe-link', { url: url.trim() })
      setSaved(true)
      setUrl('')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section
      icon="camera"
      title="Klistra in länk till Instagram-recept"
      text="Länken sparas i new-instagram-links.txt på Drive. AI-assistenten gör sedan recept av länkarna."
    >
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input type="url" inputMode="url" placeholder="https://www.instagram.com/…" aria-label="Länk till Instagram-recept" value={url} onChange={(e) => setUrl(e.target.value)} className={inputClass} />
        <Button type="submit" disabled={!url.trim() || busy}>
          {busy ? 'Sparar …' : 'Spara'}
        </Button>
      </form>
      <SuccessText>{saved && 'Länken är sparad på Drive.'}</SuccessText>
      <ErrorText>{error}</ErrorText>
    </Section>
  )
}

interface DriveResult {
  imported: { file: string; title: string; recipe_id: string; image: boolean }[]
  attached: { recipe_id: string; title: string }[]
  failed: { file: string; error: string }[]
  skipped: number
  warnings: string[]
}

function ImportFromDrive() {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<DriveResult | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      setResult(await callFunction<DriveResult>('drive-import', {}))
      queryClient.invalidateQueries({ queryKey: ['recipes'] })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section
      icon="folder"
      title="Hämta nya recept från Google Drive"
      text="Läser receptfiler (.json) och bilder i mappen Fammis/Recept-inkorg och sparar dem som utkast. Nya bilder till recept som saknar bild läggs in direkt."
    >
      <Button onClick={run} disabled={busy}>
        {busy ? 'Hämtar …' : 'Hämta nya recept'}
      </Button>
      <ErrorText>{error}</ErrorText>
      {result && (
        <div className="flex flex-col gap-2 text-sm">
          {result.imported.length === 0 && result.attached.length === 0 && result.failed.length === 0 && (
            <p className="text-muted">Inga nya recept i mappen.</p>
          )}
          {result.imported.length > 0 && (
            <div>
              <p className="font-medium text-sage">
                {result.imported.length} recept importerade som utkast:
              </p>
              <ul className="list-disc pl-5">
                {result.imported.map((r) => (
                  <li key={r.recipe_id}>
                    <Link to={`/recept/${r.recipe_id}/redigera`} className="font-semibold text-sage">
                      {r.title}
                    </Link>
                    {r.image && ' (med bild)'}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.attached.length > 0 && (
            <div>
              <p className="font-medium text-sage">Ny bild till:</p>
              <ul className="list-disc pl-5">
                {result.attached.map((r) => (
                  <li key={r.recipe_id}>
                    <Link to={`/recept/${r.recipe_id}`} className="font-semibold text-sage">
                      {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.failed.length > 0 && (
            <div>
              <p className="font-medium text-danger">Flyttade till mappen Fel:</p>
              <ul className="list-disc pl-5 text-ink">
                {result.failed.map((f) => (
                  <li key={f.file}>
                    <strong>{f.file}</strong>: {f.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.warnings.map((w) => (
            <p key={w} className="text-sun-ink">
              {w}
            </p>
          ))}
        </div>
      )}
    </Section>
  )
}

function ImportFromJson() {
  const { save, saveRecipe } = useSaveDraftAndOpen()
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
    // image_file is ignored for pasted JSON (PLAN.md appendix A).
    save(parsed.recipe, parsed.ingredients).catch(() => undefined)
  }

  return (
    <Section icon="clipboard" title="Klistra in JSON" text="Ett recept i JSON-format (bilaga A i planen).">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <textarea
          aria-label="Recept i JSON-format"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='{ "title": "…", "ingredients": [ … ] }'
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          className="field py-3 font-mono"
        />
        <ErrorText>{parseError ?? (saveRecipe.error && errorMessage(saveRecipe.error))}</ErrorText>
        <Button type="submit" disabled={!text.trim() || saveRecipe.isPending}>
          {saveRecipe.isPending ? 'Sparar …' : 'Läs in som utkast'}
        </Button>
      </form>
    </Section>
  )
}

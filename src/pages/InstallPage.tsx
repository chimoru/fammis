import { useState, type ReactNode } from 'react'
import { useAuth } from '../auth/authContext.ts'
import Icon from '../components/Icon.tsx'
import PageHeader from '../components/PageHeader.tsx'
import { Card, IconTile } from '../components/ui.tsx'
import { isStandalone } from '../lib/push.ts'

type Platform = 'ios' | 'android' | 'other'

function detectPlatform(): Platform {
  const ua = navigator.userAgent
  // iPadOS reports itself as a Mac; touch support gives it away.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'other'
}

// "Installera": how to add Fammis to the home screen (PLAN.md 7.8).
// Reachable before login (from the login page) and from Settings.
export default function InstallPage() {
  const { session } = useAuth()
  const [platform] = useState(detectPlatform)
  const [installed] = useState(isStandalone)
  const [shown, setShown] = useState<Platform>(platform === 'other' ? 'ios' : platform)

  return (
    <main className={session ? '' : 'mx-auto max-w-lg p-6'}>
      <PageHeader title="Installera Fammis" backTo={session ? '/installningar' : '/'} />

      {installed ? (
        <Card className="flex flex-col items-center p-6 text-center">
          <IconTile name="check" />
          <p className="mt-2 font-medium text-ink">Fammis är redan installerad på den här enheten.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            Lägg Fammis på hemskärmen, så öppnas den som en vanlig app i helskärm och kan skicka notiser.
          </p>

          <div className="flex gap-1 rounded-2xl bg-sand p-1" role="tablist">
            {(['ios', 'android'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={shown === p}
                onClick={() => setShown(p)}
                className={`flex-1 min-h-11 rounded-xl text-[15px] ${shown === p ? 'bg-white font-semibold text-sage shadow-card' : 'font-medium text-muted'}`}
              >
                {p === 'ios' ? 'iPhone och iPad' : 'Android'}
              </button>
            ))}
          </div>

          {shown === 'ios' ? (
            <ol className="flex flex-col gap-3">
              <Step number={1} icon={<SafariIcon />} title="Öppna Fammis i Safari">
                Det måste vara Safari, inte Chrome eller en annan webbläsare. Adressen är{' '}
                <strong className="break-all">{window.location.origin + window.location.pathname}</strong>.
              </Step>
              <Step number={2} icon={<ShareIcon />} title="Tryck på Dela">
                Fyrkanten med pilen uppåt: längst ner på iPhone, uppe till höger på iPad.
              </Step>
              <Step number={3} icon={<AddToHomeIcon />} title='Välj "Lägg till på hemskärmen"'>
                Scrolla ner i listan om du inte ser det direkt.
              </Step>
              <Step number={4} icon={<Icon name="plus" size={28} />} title='Tryck på "Lägg till"'>
                Uppe till höger. Fammis-ikonen dyker upp på hemskärmen.
              </Step>
              <Step number={5} icon={<AppIcon />} title="Öppna Fammis från hemskärmen">
                Logga in där. Notiser fungerar bara i appen på hemskärmen (iOS 16.4 eller senare).
              </Step>
            </ol>
          ) : (
            <ol className="flex flex-col gap-3">
              <Step number={1} icon={<Icon name="globe" size={28} />} title="Öppna Fammis i Chrome">
                Adressen är <strong className="break-all">{window.location.origin + window.location.pathname}</strong>.
              </Step>
              <Step number={2} icon={<Icon name="more" size={28} className="rotate-90" />} title="Tryck på menyn">
                De tre prickarna uppe till höger.
              </Step>
              <Step number={3} icon={<AddToHomeIcon />} title='Välj "Installera app" eller "Lägg till på startskärmen"'>
                Bekräfta med Installera.
              </Step>
              <Step number={4} icon={<AppIcon />} title="Öppna Fammis från startskärmen">
                Logga in där.
              </Step>
            </ol>
          )}
        </div>
      )}
    </main>
  )
}

function Step({ number, icon, title, children }: { number: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 rounded-2xl bg-white p-4 shadow-card">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sage-soft text-sage" aria-hidden>
        {icon}
      </span>
      <span>
        <span className="block font-semibold text-ink">
          {number}. {title}
        </span>
        <span className="block text-sm text-muted">{children}</span>
      </span>
    </li>
  )
}

// Simple drawings of the buttons the user looks for.
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  )
}

function AddToHomeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  )
}

function SafariIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </svg>
  )
}

function AppIcon() {
  return <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="h-10 w-10 rounded-xl" />
}

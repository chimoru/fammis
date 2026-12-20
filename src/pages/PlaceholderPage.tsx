import PageHeader from '../components/PageHeader.tsx'
import { Card } from '../components/ui.tsx'

// Tabs that are built in later phases.
export default function PlaceholderPage({ title, icon }: { title: string; icon: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card className="py-10 text-center text-slate-500">
        <div className="text-4xl" aria-hidden>
          {icon}
        </div>
        <p className="mt-2">Kommer snart.</p>
      </Card>
    </>
  )
}

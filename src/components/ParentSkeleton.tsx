import { useLocation } from 'react-router'
import HomeSkeleton from './HomeSkeleton.tsx'
import PageHeader from './PageHeader.tsx'
import { ParentShell } from './ParentLayout.tsx'
import { Bone, RowsSkeleton, TextBone } from './Skeleton.tsx'

/** The parents' app while it starts, before we know who is signed in. */
export default function ParentSkeleton() {
  const isHome = useLocation().pathname === '/'
  return (
    <ParentShell pendingCount={0}>
      <span role="status" className="sr-only">
        Laddar …
      </span>
      <PageHeader title={<TextBone className="w-40" />} subtitle={isHome ? <TextBone className="w-48" /> : undefined}>
        {isHome && <Bone className="h-12 w-12 rounded-full" />}
      </PageHeader>
      {isHome ? <HomeSkeleton /> : <RowsSkeleton rows={6} lead="h-11 w-11 rounded-2xl" rowClass="gap-3.5 p-4" />}
    </ParentShell>
  )
}

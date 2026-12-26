import { useState, type ReactNode } from 'react'
import { Card } from './ui.tsx'

// Loading placeholders for the parents' screens: grey shapes where the content will be.
// The kids' screens do not use them.

/** Grey block. Give it the size of what it stands for. */
export function Bone({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`skeleton-bone block shrink-0 ${className}`} />
}

/** One line of text: takes the line height and font size from its parent. */
export function TextBone({ className = 'w-32' }: { className?: string }) {
  return <span aria-hidden className={`skeleton-bone inline-block h-[0.8em] max-w-full rounded-md align-middle ${className}`} />
}

/**
 * Shows `skeleton` while loading and then lets it fade away on top of the content.
 * Content that is already there (cached) is shown at once, without a skeleton.
 */
export function Handoff({ loading, skeleton, children }: { loading: boolean; skeleton: ReactNode; children: ReactNode }) {
  const [skeletonShown, setSkeletonShown] = useState(loading)
  if (loading && !skeletonShown) setSkeletonShown(true)

  return (
    <div className="relative flow-root">
      {!loading && children}
      {skeletonShown && (
        <div
          className={loading ? undefined : 'skeleton-out'}
          inert={!loading}
          onAnimationEnd={(event) => {
            // The grey shapes have animations of their own, which also end up here.
            if (event.target === event.currentTarget) setSkeletonShown(false)
          }}
        >
          {loading && (
            <span role="status" className="sr-only">
              Laddar …
            </span>
          )}
          {skeleton}
        </div>
      )}
    </div>
  )
}

const TITLE_WIDTHS = ['w-40', 'w-28', 'w-48', 'w-36']

/** Card with rows: a picture (`lead`, a size class) and one or two lines of text. */
export function RowsSkeleton({
  rows = 3,
  lead,
  twoLines = true,
  trailing,
  rowClass = 'gap-3 px-4 py-3',
}: {
  rows?: number
  lead?: string
  twoLines?: boolean
  trailing?: string
  rowClass?: string
}) {
  return (
    <Card className="divide-y divide-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`flex items-center ${rowClass}`}>
          {lead && <Bone className={lead} />}
          <span className="min-w-0 flex-1">
            <span className="block">
              <TextBone className={TITLE_WIDTHS[i % TITLE_WIDTHS.length]} />
            </span>
            {twoLines && (
              <span className="block text-sm">
                <TextBone className="w-24" />
              </span>
            )}
          </span>
          {trailing && <Bone className={trailing} />}
        </div>
      ))}
    </Card>
  )
}

/** Card with labelled form fields. */
export function FieldsSkeleton({ fields }: { fields: number }) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="flex flex-col gap-1.5 text-sm">
          <span>
            <TextBone className="w-20" />
          </span>
          <Bone className="h-12 rounded-2xl" />
        </div>
      ))}
    </Card>
  )
}

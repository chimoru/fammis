import { Bone, RowsSkeleton, TextBone } from './Skeleton.tsx'
import { Card, SectionTitle } from './ui.tsx'

/** The start page (pages/HomePage.tsx) below its header, while it loads. */
export default function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <section>
        <SectionTitle>
          <TextBone className="w-32" />
        </SectionTitle>
        <Card className="overflow-hidden">
          <Bone className="h-48 rounded-none sm:h-72" />
          <div className="px-4.5 pt-3.5 pb-4">
            <p className="text-xl">
              <TextBone className="w-52" />
            </p>
            <p className="mt-1 text-[15px]">
              <TextBone className="w-36" />
            </p>
          </div>
        </Card>
      </section>
      <section>
        <SectionTitle>
          <TextBone className="w-40" />
        </SectionTitle>
        <Card className="p-2">
          {['w-40', 'w-32', 'w-44', 'w-28', 'w-36', 'w-48', 'w-32'].map((width, i) => (
            <div key={i} className="flex gap-3 px-2.5 py-1.5">
              <span className="w-14 shrink-0">
                <TextBone className="w-11" />
              </span>
              <TextBone className={`self-center ${width}`} />
            </div>
          ))}
        </Card>
      </section>
      <section>
        <SectionTitle>
          <TextBone className="w-32" />
        </SectionTitle>
        <RowsSkeleton rows={2} lead="h-12 w-12 rounded-full" rowClass="gap-3.5 p-4" />
      </section>
      <section>
        <SectionTitle>
          <TextBone className="w-44" />
        </SectionTitle>
        <RowsSkeleton rows={1} lead="h-11 w-11 rounded-2xl" rowClass="gap-3.5 p-4" />
      </section>
    </div>
  )
}

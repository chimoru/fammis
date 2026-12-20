import type { Member } from '../data/types.ts'

export default function MemberAvatar({ member }: { member: Pick<Member, 'avatar_emoji' | 'color' | 'display_name'> }) {
  return (
    <span
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl font-semibold text-white"
      style={{ backgroundColor: member.color ?? '#94a3b8' }}
      aria-hidden
    >
      {member.avatar_emoji ?? member.display_name.charAt(0).toUpperCase()}
    </span>
  )
}

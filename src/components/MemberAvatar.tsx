import { avatarUrl } from '../data/avatars.ts'
import type { Member } from '../data/types.ts'

type AvatarMember = Pick<Member, 'avatar_emoji' | 'color' | 'display_name'> & { avatar?: string | null }

// Round profile picture: the pixel-art avatar if one is chosen, otherwise the
// older emoji, otherwise the first letter of the name.
export default function MemberAvatar({
  member,
  size = 44,
  border = false,
}: {
  member: AvatarMember
  /** Diameter in px. */
  size?: number
  /** Thick outline, as in the kids' screens. */
  border?: boolean
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white ${border ? 'border-[5px] border-[#1F2A44]' : ''}`}
      style={{ backgroundColor: member.color ?? '#94a3b8', width: size, height: size, fontSize: size * 0.45 }}
      aria-hidden
    >
      {member.avatar ? (
        <img src={avatarUrl(member.avatar)} alt="" className="h-[85%] w-[85%] [image-rendering:pixelated]" />
      ) : (
        (member.avatar_emoji ?? member.display_name.charAt(0).toUpperCase())
      )}
    </span>
  )
}

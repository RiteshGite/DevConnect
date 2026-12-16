import { tierIcons } from "../utils/tierIcons";

export default function MemberAvatar({ user, compact = false }) {
  const Icon = tierIcons[user.membershipType];
  return (
    <span
      className={`member-avatar relative inline-flex shrink-0 rounded-full border border-line ${compact ? "size-10" : "size-12"}`}
      data-tier={user.membershipType}
    >
      <img src={user.photoUrl} alt="profile" className="size-full rounded-full object-cover" />
      {Icon && (
        <span className="tier-seal" aria-label={user.membershipType + " member"} role="img">
          <Icon size={13} strokeWidth={2.5} />
        </span>
      )}
    </span>
  );
}

import { teams } from '../data/matches.js';

export default function TeamBadge({ code }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white ring-2 ring-white/70"
      style={{ backgroundColor: teams[code].color }}
    >
      {code}
    </span>
  );
}

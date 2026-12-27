import { useState } from 'react';

const links = [['Home', 'home'], ['Live Scores', 'live'], ['Upcoming Matches', 'upcoming'], ['Results', 'results'], ['Teams', 'teams']];

export default function Navbar({ query, onQuery }) {
  const [searching, setSearching] = useState(false);
  const toggle = () => { setSearching(!searching); onQuery(''); };

  return (
    <header className="sticky top-0 z-10 bg-[#0b1f3a] text-white shadow">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <a href="#home" className="text-xl font-extrabold">Krikbuzz<span className="text-emerald-400"> Live</span></a>
        <nav className="order-last flex w-full gap-5 overflow-x-auto whitespace-nowrap text-sm lg:order-none lg:w-auto">
          {links.map(([label, id]) => <a key={id} href={`#${id}`} className="py-1 hover:text-emerald-400">{label}</a>)}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <button onClick={toggle} aria-label="Search teams" aria-expanded={searching} className="p-1">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          </button>
          <a href="#/profile" className="rounded-lg bg-emerald-500 px-4 py-1.5 text-sm font-bold text-slate-900">Profile</a>
        </div>
        {searching && (
          <input autoFocus value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search by team" aria-label="Search by team"
            className="order-last w-full rounded-lg bg-white px-3 py-2 text-slate-900" />
        )}
      </div>
    </header>
  );
}

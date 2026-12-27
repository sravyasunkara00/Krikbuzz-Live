import { useState } from 'react';
import Navbar from '../components/Navbar.jsx';
import FeaturedMatch from '../components/FeaturedMatch.jsx';
import MatchCard from '../components/MatchCard.jsx';
import Section from '../components/Section.jsx';
import Sidebar from '../components/Sidebar.jsx';
import { teams } from '../data/matches.js';
import { Loading, ErrorState, Empty } from '../components/Status.jsx';
import { useApi } from '../hooks/useApi.js';
import { get } from '../lib/api.js';
import { toMatch } from '../lib/adapt.js';
import { filterMatches } from '../lib/filter.js';

const sections = [['live', 'Live matches', 'live'], ['upcoming', 'Upcoming matches', 'upcoming'], ['results', 'Recent results', 'result']];

async function loadDashboard(signal) {
  const matches = (await get('/matches?limit=50', signal)).map(toMatch);
  const featured = matches.find((m) => m.status === 'live');
  if (featured) {
    const balls = await get(`/matches/${featured.id}/commentary?limit=6`, signal).catch(() => []);
    featured.recent = balls.reverse().map((b) => (b.type === 'wicket' ? 'W' : String(b.runs)));
  }
  return { matches, featured };
}

export default function Dashboard() {
  const [query, setQuery] = useState('');
  const { data, error, loading, retry } = useApi(loadDashboard);
  const matches = data?.matches ?? [];
  const featured = data?.featured;

  return (
    <div id="home" className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar query={query} onQuery={setQuery} />
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          {loading && <Loading />}
          {error && <ErrorState onRetry={retry} />}
          {!query && featured && <FeaturedMatch match={featured} />}
          {sections.map(([id, title, status]) => {
            const list = matches.filter((m) => m.status === status && !(id === 'live' && !query && m.id === featured?.id));
            const shown = filterMatches(list, teams, query);
            return (
              <Section key={id} id={id} title={title}>
                {shown.length ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {shown.map((m) => <MatchCard key={m.id} match={m} />)}
                  </div>
                ) : data && <Empty>{query ? `No matches for “${query}”.` : 'No other matches here yet.'}</Empty>}
              </Section>
            );
          })}
        </div>
        <Sidebar trending={matches.filter((m) => m.status === 'live').map((m) => `${m.sides[0].name} v ${m.sides[1].name}, ${m.format}`)} />
      </main>
      <footer className="border-t border-slate-200 py-4 text-center text-sm text-slate-500">
        Sample data for design preview. These are not real scores.
      </footer>
    </div>
  );
}

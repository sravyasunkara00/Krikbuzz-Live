import TeamBadge from './TeamBadge.jsx';
import Section from './Section.jsx';
import { teams, updates } from '../data/matches.js';

const box = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';
const List = ({ items }) => (
  <ul className={`${box} divide-y divide-slate-100 text-sm`}>
    {items.map((item) => <li key={item} className="py-2">{item}</li>)}
  </ul>
);

export default function Sidebar({ trending }) {
  return (
    <aside className="space-y-6">
      <Section id="teams" title="Popular teams">
        <ul className={`${box} grid grid-cols-2 gap-3 text-sm`}>
          {['IND', 'AUS', 'ENG', 'SA', 'NZ', 'PAK'].map((code) => (
            <li key={code} className="flex items-center gap-2"><TeamBadge code={code} />{teams[code].name}</li>
          ))}
        </ul>
      </Section>
      <Section title="Trending matches"><List items={trending} /></Section>
      <Section title="Cricket updates"><List items={updates} /></Section>
    </aside>
  );
}

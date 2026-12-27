const states = {
  connecting: ['Connecting...', 'bg-amber-400'],
  live: ['Updates connected', 'bg-emerald-400'],
  reconnecting: ['Connection lost. Reconnecting...', 'bg-amber-400'],
  unavailable: ['Live updates unavailable', 'bg-red-500'],
};

export default function ConnectionStatus({ status }) {
  const [label, color] = states[status];
  return (
    <p role="status" className="mt-2 flex items-center gap-2 text-xs text-slate-300">
      <span className={`h-2 w-2 rounded-full ${color}`} /> {label}
    </p>
  );
}

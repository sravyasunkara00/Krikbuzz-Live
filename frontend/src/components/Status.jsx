export function Loading() {
  return <p role="status" className="animate-pulse py-4 text-sm text-slate-500">Loading...</p>;
}

export function ErrorState({ onRetry }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      Could not load data. Check that the backend is running.
      <button onClick={onRetry} className="ml-3 font-bold underline">Try again</button>
    </div>
  );
}

export function Empty({ children }) {
  return <p className="py-2 text-sm text-slate-500">{children}</p>;
}

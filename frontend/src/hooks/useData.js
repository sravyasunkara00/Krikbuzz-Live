import { useEffect, useState } from 'react';

// Like useApi, but keeps showing the old data while it refreshes after a live event.
export function useData(load, tick) {
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ load, data }),
      (error) => !controller.signal.aborted && setState((old) => ({ load, data: old.load === load ? old.data : undefined, error }))
    );
    return () => controller.abort();
  }, [load, tick, attempt]);

  const current = state.load === load ? state : {};
  return { data: current.data, error: current.error, retry: () => setAttempt((n) => n + 1) };
}

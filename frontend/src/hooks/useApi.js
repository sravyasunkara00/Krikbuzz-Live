import { useEffect, useState } from 'react';

// `load` must be a stable function (module level or useCallback).
export function useApi(load) {
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true });
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ data }),
      (error) => !controller.signal.aborted && setState({ error })
    );
    return () => controller.abort();
  }, [load, attempt]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

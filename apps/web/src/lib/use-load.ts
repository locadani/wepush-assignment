import { useCallback, useEffect, useState } from 'react';
import { get, toFailure, type ApiFailure } from './api.ts';

/** Loads `path` when shown, and again on `reload`; the old data stays while reloading. */
export function useLoad<T>(path: string) {
  const [loaded, setLoaded] = useState<{ path: string; data?: T; error?: ApiFailure }>({ path });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    // An answer that arrives after the path changed is ignored.
    let current = true;
    get<T>(path).then(
      (data) => current && setLoaded({ path, data }),
      (error) => current && setLoaded((old) => ({ path, data: old.path === path ? old.data : undefined, error: toFailure(error) })),
    );
    return () => {
      current = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const fresh = loaded.path === path;
  return { data: fresh ? loaded.data : undefined, error: fresh ? loaded.error : undefined, reload };
}

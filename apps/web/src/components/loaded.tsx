import type { ReactNode } from 'react';
import type { ApiFailure } from '@/lib/api.ts';
import { ErrorMessage } from './error-message.tsx';

interface Props<T> {
  data: T | undefined;
  error: ApiFailure | undefined;
  children: (data: T) => ReactNode;
}

/** The content once loaded, with the error of a failed load or reload above it. */
export function Loaded<T>({ data, error, children }: Props<T>) {
  return (
    <div className="space-y-4">
      {error && <ErrorMessage message={error.message} />}
      {data !== undefined ? children(data) : !error && <p className="text-muted-foreground">Loading…</p>}
    </div>
  );
}

import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from 'cn';

/** A white box. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Card className={cn('py-4', className)}>
      <CardContent className="space-y-3 px-4">{children}</CardContent>
    </Card>
  );
}

/** Short facts side by side. */
export function Facts({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('flex flex-wrap items-center gap-x-7 gap-y-1', className)}>{children}</div>;
}

/** A warning that does not stop the action. */
export function Notice({ children }: { children: ReactNode }) {
  return <p className="border-l-4 border-amber-500 bg-amber-100 px-3 py-2">{children}</p>;
}

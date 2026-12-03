import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';

interface Props {
  /** The ID of the input given as `children`. */
  id: string;
  label: string;
  /** The server's message for this field (decision 53). */
  error?: string;
  children: ReactNode;
}

export function FormField({ id, label, error, children }: Props) {
  return (
    <div className="grid grid-cols-[17rem_1fr] items-start gap-3">
      <Label htmlFor={id} className="pt-2.5">{label}</Label>
      <div className="space-y-1">
        {children}
        {error && <FieldError message={error} />}
      </div>
    </div>
  );
}

export function FieldError({ message }: { message: string }) {
  return <p role="alert" className="text-sm text-destructive">{message}</p>;
}

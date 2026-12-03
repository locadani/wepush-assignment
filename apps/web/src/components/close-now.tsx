import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { postEmpty, toFailure } from '@/lib/api.ts';
import { ErrorMessage } from './error-message.tsx';

/** The debugging button that moves the deadline to now, with a confirmation (decision 39). */
export function CloseNow({ path, onClosed }: { path: string; onClosed: () => void }) {
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  async function closeNow() {
    setError(undefined);
    setSending(true);
    try {
      await postEmpty(path);
      onClosed();
    } catch (failure) {
      setError(toFailure(failure).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-2">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" disabled={sending}>Close now (debugging)</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close now?</AlertDialogTitle>
            <AlertDialogDescription>This moves the deadline to now. Bidding ends immediately.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={closeNow}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {error && <ErrorMessage message={error} />}
    </div>
  );
}

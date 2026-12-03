import { Alert, AlertDescription } from '@/components/ui/alert';

/** The server's message of a failed load or action (practice 4). */
export function ErrorMessage({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription className="col-start-1 col-span-2">{message}</AlertDescription>
    </Alert>
  );
}

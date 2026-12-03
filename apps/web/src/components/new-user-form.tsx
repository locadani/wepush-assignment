import type { NewUserResponse } from '@wepush/api/contract';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { post, toFailure, type ApiFailure } from '@/lib/api.ts';
import { ErrorMessage } from './error-message.tsx';
import { Panel } from './panel.tsx';
import { Button } from './ui/button';

/** The page of a form that creates an advertiser or creator and then acts as them (decision 133). */
export function NewUserForm({ title, path, request, next, submitLabel, children }: {
  title: string;
  path: string;
  request: unknown;
  next: (response: NewUserResponse) => string;
  submitLabel: string;
  /** The fields, given the server's messages by field name and a way to drop them. */
  children: (errors: Record<string, string>, clearErrors: () => void) => ReactNode;
}) {
  const navigate = useNavigate();
  const [failure, setFailure] = useState<ApiFailure>();
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setFailure(undefined);
    try {
      navigate(next(await post<NewUserResponse>(path, request)));
    } catch (error) {
      setFailure(toFailure(error));
      setSending(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-5">
      <Link to="/" className="text-primary underline">Back to start</Link>
      <h1 className="text-xl font-semibold">{title}</h1>
      <Panel>
        <form onSubmit={submit} noValidate className="space-y-3">
          {children(failure?.fields ?? {}, () => setFailure(undefined))}
          {failure && <ErrorMessage message={failure.message} />}
          <Button type="submit" disabled={sending}>{submitLabel}</Button>
        </form>
      </Panel>
    </main>
  );
}

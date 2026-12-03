// Calls to the API of API.md with plain fetch.
import type { ErrorResponse } from '@wepush/api/contract';

/** A failed call, with the message to show and, for invalid input, the messages by field. */
export class ApiFailure extends Error {
  readonly fields: Record<string, string>;

  constructor(message: string, fields: Record<string, string> = {}) {
    super(message);
    this.fields = fields;
  }
}

const UNREACHABLE = 'The server could not be reached. Try again.';

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  try {
    // Without a body there must be no JSON content type either.
    const response = await fetch(path, {
      method,
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
    if (response.ok) return response;
    // Not JSON when something other than the API answers, such as the web server when the API is down.
    const { error } = (await response.json()) as ErrorResponse;
    throw new ApiFailure(error.message, error.fields);
  } catch (error) {
    console.error(`${method} ${path} failed`, error);
    throw error instanceof ApiFailure ? error : new ApiFailure(UNREACHABLE);
  }
}

export async function get<T>(path: string): Promise<T> {
  const response = await send('GET', path);
  try {
    return (await response.json()) as T;
  } catch (error) {
    console.error(`GET ${path} returned no JSON`, error);
    throw new ApiFailure(UNREACHABLE);
  }
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  return (await (await send('POST', path, body)).json()) as T;
}

/** For calls answered with 204. */
export async function postEmpty(path: string): Promise<void> {
  await send('POST', path);
}

export async function put(path: string, body: unknown): Promise<void> {
  await send('PUT', path, body);
}

export async function remove(path: string): Promise<void> {
  await send('DELETE', path);
}

export function toFailure(error: unknown): ApiFailure {
  if (error instanceof ApiFailure) return error;
  console.error(error);
  return new ApiFailure('Something went wrong');
}

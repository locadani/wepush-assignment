// The error responses of API.md, and the handler that logs and sends them (practice 4).
import type { FastifyError, FastifyInstance } from 'fastify';
import type { ErrorCode, ErrorResponse } from './contract.ts';

const STATUS: Record<ErrorCode, number> = {
  validation: 400,
  above_budget: 400,
  profile_not_matching: 400,
  not_found: 404,
  bidding_closed: 409,
  internal: 500,
};

/** An error the user can act on; thrown by the routes and sent as an ErrorResponse. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly fields: Record<string, string> | undefined;

  constructor(code: ErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

export const notFound = () => new ApiError('not_found', 'Not found');

function body(code: ErrorCode, message: string, fields?: Record<string, string>): ErrorResponse {
  return { error: fields ? { code, message, fields } : { code, message } };
}

export function handleErrors(app: FastifyInstance) {
  app.setErrorHandler((error: FastifyError | ApiError, request, reply) => {
    if (error instanceof ApiError) {
      request.log.info({ code: error.code, fields: error.fields }, error.message);
      return reply.status(STATUS[error.code]).send(body(error.code, error.message, error.fields));
    }
    // Errors of Fastify itself about the request, such as JSON that cannot be read.
    if (error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500) {
      request.log.info({ err: error }, 'Invalid request');
      return reply.status(400).send(body('validation', 'The request is not valid'));
    }
    request.log.error({ err: error }, 'Request failed');
    return reply.status(500).send(body('internal', 'Something went wrong'));
  });
  app.setNotFoundHandler((request, reply) => {
    request.log.info('Unknown route');
    return reply.status(404).send(body('not_found', 'Not found'));
  });
}

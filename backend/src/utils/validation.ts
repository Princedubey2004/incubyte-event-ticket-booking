import { AppError } from '../errors/AppError';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateUuid(id: unknown, label: string): string {
  if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
    throw new AppError(400, `Invalid ${label} ID format`);
  }
  return id;
}

export function assertPlainObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

import { assertPlainObject, validateUuid } from '../../utils/validation';
import { AppError } from '../../errors/AppError';

export interface BookEventInput {
  ticketCount: number;
}

export { validateUuid };

export function validateBookEventInput(body: unknown): BookEventInput {
  const data = assertPlainObject(body);
  const { ticketCount } = data;

  if (typeof ticketCount !== 'number' || !Number.isInteger(ticketCount) || ticketCount <= 0) {
    throw new AppError(400, 'ticketCount must be a positive whole number');
  }

  return { ticketCount };
}

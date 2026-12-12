import { AppError } from '../../errors/AppError';

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: Date;
  ticketPrice: number;
  totalSeats: number;
  description?: string;
}

export interface UpdateEventInput {
  name?: string;
  venue?: string;
  category?: string;
  eventDateTime?: Date;
  ticketPrice?: number;
  totalSeats?: number;
  description?: string | null;
}

export interface SearchEventsFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: number;
  maxPrice?: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertPlainObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

function asNonEmptyString(value: unknown, fieldName: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(400, `${fieldName} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(400, `${fieldName} must not exceed ${maxLength} characters`);
  }
  return trimmed;
}

function asPositivePrice(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AppError(400, `${fieldName} must be a positive number`);
  }
  const rounded = Math.round(value * 100) / 100;
  if (rounded <= 0) {
    throw new AppError(400, `${fieldName} must be greater than zero`);
  }
  return rounded;
}

function asPositiveInt(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new AppError(400, `${fieldName} must be a positive whole number`);
  }
  return value;
}

function asValidDate(value: unknown, fieldName: string): Date {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(400, `${fieldName} must be a valid ISO date-time string`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, `${fieldName} must be a valid ISO date-time string`);
  }
  return date;
}

export function validateEventId(id: unknown): string {
  if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
    throw new AppError(400, 'Invalid event ID format');
  }
  return id;
}

export function validateCreateEventInput(body: unknown): CreateEventInput {
  const data = assertPlainObject(body);

  const eventCode = asNonEmptyString(data.eventCode, 'eventCode', 50);
  const name = asNonEmptyString(data.name, 'name', 255);
  const venue = asNonEmptyString(data.venue, 'venue', 255);
  const category = asNonEmptyString(data.category, 'category', 100);
  const eventDateTime = asValidDate(data.eventDateTime, 'eventDateTime');

  if (eventDateTime <= new Date()) {
    throw new AppError(400, 'eventDateTime must be in the future');
  }

  const ticketPrice = asPositivePrice(data.ticketPrice, 'ticketPrice');
  const totalSeats = asPositiveInt(data.totalSeats, 'totalSeats');

  let description: string | undefined;
  if (data.description !== undefined && data.description !== null) {
    if (typeof data.description !== 'string') {
      throw new AppError(400, 'description must be a string');
    }
    const trimmedDesc = data.description.trim();
    if (trimmedDesc.length > 0) {
      description = trimmedDesc;
    }
  }

  return {
    eventCode,
    name,
    venue,
    category,
    eventDateTime,
    ticketPrice,
    totalSeats,
    description,
  };
}

export function validateUpdateEventInput(body: unknown): UpdateEventInput {
  const data = assertPlainObject(body);
  const update: UpdateEventInput = {};

  if (data.name !== undefined) {
    update.name = asNonEmptyString(data.name, 'name', 255);
  }
  if (data.venue !== undefined) {
    update.venue = asNonEmptyString(data.venue, 'venue', 255);
  }
  if (data.category !== undefined) {
    update.category = asNonEmptyString(data.category, 'category', 100);
  }
  if (data.eventDateTime !== undefined) {
    const dt = asValidDate(data.eventDateTime, 'eventDateTime');
    if (dt <= new Date()) {
      throw new AppError(400, 'eventDateTime must be in the future');
    }
    update.eventDateTime = dt;
  }
  if (data.ticketPrice !== undefined) {
    update.ticketPrice = asPositivePrice(data.ticketPrice, 'ticketPrice');
  }
  if (data.totalSeats !== undefined) {
    update.totalSeats = asPositiveInt(data.totalSeats, 'totalSeats');
  }
  if (data.description !== undefined) {
    if (data.description === null) {
      update.description = null;
    } else if (typeof data.description === 'string') {
      update.description = data.description.trim() || null;
    } else {
      throw new AppError(400, 'description must be a string or null');
    }
  }

  if (Object.keys(update).length === 0) {
    throw new AppError(400, 'At least one updatable field is required');
  }

  return update;
}

function asOptionalQueryString(value: unknown, fieldName: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new AppError(400, `${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asOptionalQueryNumber(value: unknown, fieldName: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(400, `${fieldName} must be a valid number`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError(400, `${fieldName} must be a non-negative number`);
  }
  return parsed;
}

export function validateSearchEventsQuery(query: Record<string, unknown>): SearchEventsFilters {
  const name = asOptionalQueryString(query.name, 'name');
  const venue = asOptionalQueryString(query.venue, 'venue');
  const category = asOptionalQueryString(query.category, 'category');

  const startDate =
    query.startDate !== undefined ? asValidDate(query.startDate, 'startDate') : undefined;
  const endDate = query.endDate !== undefined ? asValidDate(query.endDate, 'endDate') : undefined;

  if (startDate && endDate && startDate > endDate) {
    throw new AppError(400, 'startDate must be before or equal to endDate');
  }

  const minPrice = asOptionalQueryNumber(query.minPrice, 'minPrice');
  const maxPrice = asOptionalQueryNumber(query.maxPrice, 'maxPrice');

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new AppError(400, 'minPrice must be less than or equal to maxPrice');
  }

  return {
    name,
    venue,
    category,
    startDate,
    endDate,
    minPrice,
    maxPrice,
  };
}

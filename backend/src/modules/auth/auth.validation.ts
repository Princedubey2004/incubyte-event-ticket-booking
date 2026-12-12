import { AppError } from '../../errors/AppError';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

const MAX_NAME_LENGTH = 255;
const MAX_EMAIL_LENGTH = 255;
const MAX_PASSWORD_UTF8_BYTES = 72;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_POLICY_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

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

function asValidEmail(value: unknown): string {
  const email = asNonEmptyString(value, 'email', MAX_EMAIL_LENGTH).toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'Invalid email format');
  }
  return email;
}

function asNonEmptyPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new AppError(400, 'password is required');
  }
  if (Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_UTF8_BYTES) {
    throw new AppError(400, `password must not exceed ${MAX_PASSWORD_UTF8_BYTES} bytes`);
  }
  return value;
}

export function validateRegisterInput(body: unknown): RegisterInput {
  const data = assertPlainObject(body);
  const name = asNonEmptyString(data.name, 'name', MAX_NAME_LENGTH);
  const email = asValidEmail(data.email);
  const password = asNonEmptyPassword(data.password);

  if (!PASSWORD_POLICY_REGEX.test(password)) {
    throw new AppError(
      400,
      'Password must be at least 8 characters long and include at least one letter and one number'
    );
  }

  return { name, email, password };
}

export function validateLoginInput(body: unknown): LoginInput {
  const data = assertPlainObject(body);
  const email = asValidEmail(data.email);
  const password = asNonEmptyPassword(data.password);

  return { email, password };
}

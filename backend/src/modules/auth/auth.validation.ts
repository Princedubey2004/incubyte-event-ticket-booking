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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_POLICY_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

function asNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(400, `${fieldName} is required`);
  }
  return value.trim();
}

export function validateRegisterInput(body: unknown): RegisterInput {
  const data = (body ?? {}) as Record<string, unknown>;
  const name = asNonEmptyString(data.name, 'name');
  const email = asNonEmptyString(data.email, 'email').toLowerCase();

  if (!EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'Invalid email format');
  }

  if (typeof data.password !== 'string' || data.password.length === 0) {
    throw new AppError(400, 'password is required');
  }

  if (!PASSWORD_POLICY_REGEX.test(data.password)) {
    throw new AppError(
      400,
      'Password must be at least 8 characters long and include at least one letter and one number'
    );
  }

  return { name, email, password: data.password };
}

export function validateLoginInput(body: unknown): LoginInput {
  const data = (body ?? {}) as Record<string, unknown>;
  const email = asNonEmptyString(data.email, 'email').toLowerCase();

  if (!EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'Invalid email format');
  }

  if (typeof data.password !== 'string' || data.password.length === 0) {
    throw new AppError(400, 'password is required');
  }

  return { email, password: data.password };
}

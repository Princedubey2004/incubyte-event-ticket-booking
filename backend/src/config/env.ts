export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return secret;
}

export function getJwtExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN || '1d';
}

export function getCorsOrigins(): string[] {
  const raw = process.env.CORS_ORIGIN?.trim();
  const isProduction = process.env.NODE_ENV === 'production';

  if (!raw) {
    if (isProduction) {
      throw new Error('CORS_ORIGIN environment variable must be configured in production');
    }
    return ['http://localhost:5173'];
  }

  const origins = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (origins.includes('*')) {
    throw new Error('Wildcard (*) is not permitted in CORS_ORIGIN');
  }

  if (isProduction && origins.length === 0) {
    throw new Error('CORS_ORIGIN environment variable must be configured in production');
  }

  return origins;
}

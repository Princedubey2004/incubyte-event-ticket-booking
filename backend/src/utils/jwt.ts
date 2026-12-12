import { Role } from '@prisma/client';
import jwt, { SignOptions } from 'jsonwebtoken';
import { getJwtExpiresIn, getJwtSecret } from '../config/env';
import { AppError } from '../errors/AppError';

export interface TokenPayload {
  userId: string;
  email: string;
  role: Role;
}

export function signAccessToken(payload: TokenPayload): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: getJwtExpiresIn() as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, getJwtSecret(), options);
}

export function verifyAccessToken(token: string): TokenPayload {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    }) as Partial<TokenPayload>;
    if (!decoded.userId || !decoded.email || !decoded.role) {
      throw new AppError(401, 'Invalid authentication token');
    }
    return {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(401, 'Invalid or expired authentication token');
  }
}

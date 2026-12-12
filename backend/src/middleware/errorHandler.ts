import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

interface BodyParserSyntaxError extends SyntaxError {
  status?: number;
  type?: string;
}

function isMalformedJsonError(err: unknown): boolean {
  if (!(err instanceof SyntaxError)) {
    return false;
  }
  const parserErr = err as BodyParserSyntaxError;
  return parserErr.type === 'entity.parse.failed' || parserErr.status === 400;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (isMalformedJsonError(err)) {
    res.status(400).json({ error: 'Invalid JSON payload' });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    res.status(409).json({ error: 'Resource already exists' });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
    res.status(409).json({ error: 'Operation violates referential integrity' });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2028') {
    res.status(503).json({ error: 'Transaction timed out, please retry' });
    return;
  }

  res.status(500).json({ error: 'Internal server error' });
}

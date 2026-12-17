import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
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
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  const errObj = err as { name?: string; code?: number; message?: string };

  if (errObj?.name === 'CastError') {
    res.status(400).json({ error: 'Invalid identifier format' });
    return;
  }

  if (errObj?.code === 11000) {
    res.status(409).json({ error: 'Duplicate record already exists' });
    return;
  }

  if (errObj?.name === 'MulterError') {
    res.status(400).json({ error: errObj.message || 'File upload error' });
    return;
  }

  console.error('[API Error]', err);
  const message =
    env.isProduction
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : 'Internal server error';
  res.status(500).json({ error: message });
}

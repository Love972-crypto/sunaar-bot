import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { config } from '../config.js';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code = 'APP_ERROR'
  ) {
    super(message);
  }
}

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, 'Route not found', 'NOT_FOUND'));
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = req.requestId ?? 'unavailable';
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Invalid request', code: 'VALIDATION_ERROR', request_id: requestId, issues: error.issues });
    return;
  }

  const appError = error instanceof AppError ? error : new AppError(500, 'Internal server error');
  const payload: Record<string, unknown> = {
    error: appError.message,
    code: appError.code,
    request_id: requestId
  };

  if (appError.statusCode >= 500) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'http_request_failed',
        request_id: requestId,
        status: appError.statusCode,
        method: req.method,
        path: req.path,
        error: safeError(error)
      })
    );
  }

  if (config.NODE_ENV !== 'production' && !(error instanceof AppError)) {
    payload.detail = error instanceof Error ? error.stack : String(error);
  }

  res.status(appError.statusCode).json(payload);
}

function safeError(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ').slice(0, 500);
}

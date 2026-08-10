import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

const safeRequestId = /^[A-Za-z0-9._:-]{1,128}$/;

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const provided = req.header('x-request-id')?.trim();
  req.requestId = provided && safeRequestId.test(provided) ? provided : crypto.randomUUID();
  res.setHeader('x-request-id', req.requestId);
  next();
}

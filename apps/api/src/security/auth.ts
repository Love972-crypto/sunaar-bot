import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db.js';
import { AppError } from '../utils/errors.js';
import type { AuthUser, UserRole } from '../types.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8)
});

export const SESSION_COOKIE_NAME = 'sunaar_session';
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function login(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);
  const result = await query<{
    id: string;
    email: string;
    password_hash: string;
    full_name: string;
    role: UserRole;
    access_rank: number;
  }>(
    `SELECT u.id, u.email, u.password_hash, u.full_name, r.name AS role, r.access_rank
     FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.email = $1 AND u.is_active = true`,
    [input.email.toLowerCase()]
  );

  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
    throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
  }

  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, accessRank: user.access_rank, fullName: user.full_name },
    config.JWT_SECRET,
    { expiresIn: '12h' }
  );

  res.cookie(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  res.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      accessRank: user.access_rank
    }
  });
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, sessionCookieRemovalOptions());
  res.status(204).send();
}

export function session(req: Request, res: Response) {
  res.json({ user: req.user });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('authorization');
  const bearerToken = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  const token = bearerToken ?? readCookie(req.header('cookie'), SESSION_COOKIE_NAME);
  if (!token) throw new AppError(401, 'Authentication required', 'AUTH_REQUIRED');

  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload;
  } catch {
    throw new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN');
  }

  const userId = String(payload.sub ?? '');
  if (!userId) throw new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN');

  query<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    access_rank: number;
  }>(
    `SELECT u.id, u.email, u.full_name, r.name AS role, r.access_rank
     FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.id = $1 AND u.is_active = true`,
    [userId]
  )
    .then((result) => {
      const user = result.rows[0];
      if (!user) throw new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN');
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        accessRank: user.access_rank,
        fullName: user.full_name
      };
      next();
    })
    .catch(next);
}

export function requireRoleRank(minRank: number) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || req.user.accessRank < minRank) {
      throw new AppError(403, 'Insufficient permission', 'FORBIDDEN');
    }
    next();
  };
}

function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api',
    maxAge: SESSION_DURATION_MS
  };
}

function sessionCookieRemovalOptions(): CookieOptions {
  const { maxAge: _maxAge, ...options } = sessionCookieOptions();
  return options;
}

function readCookie(header: string | undefined, name: string) {
  if (!header) return undefined;
  for (const entry of header.split(';')) {
    const separator = entry.indexOf('=');
    if (separator < 0 || entry.slice(0, separator).trim() !== name) continue;
    const value = entry.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

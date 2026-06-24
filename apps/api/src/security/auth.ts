import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db.js';
import { AppError } from '../utils/errors.js';
import type { AuthUser, UserRole } from '../types.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8)
});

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

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      accessRank: user.access_rank
    }
  });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) throw new AppError(401, 'Authentication required', 'AUTH_REQUIRED');

  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload;
    req.user = {
      id: String(payload.sub),
      email: String(payload.email),
      role: payload.role as UserRole,
      accessRank: Number(payload.accessRank),
      fullName: String(payload.fullName)
    };
    next();
  } catch {
    throw new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN');
  }
}

export function requireRoleRank(minRank: number) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || req.user.accessRank < minRank) {
      throw new AppError(403, 'Insufficient permission', 'FORBIDDEN');
    }
    next();
  };
}

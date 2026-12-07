import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, UserRole } from '../models/User';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    phone: string;
    name: string;
    role: UserRole;
    cityId?: string;
  };
}

export function generateTokens(payload: {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  cityId?: string;
}) {
  const accessToken = jwt.sign(payload, env.jwtSecret, { expiresIn: '2h' });
  const refreshToken = jwt.sign({ id: payload.id }, env.jwtRefreshSecret, { expiresIn: '30d' });
  return { accessToken, refreshToken };
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = header.slice(7);
    const decoded = jwt.verify(token, env.jwtSecret) as { id: string };
    const user = await User.findById(decoded.id).lean();

    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Account inactive or not found' });
      return;
    }

    req.user = {
      id: String(user._id),
      phone: user.phone,
      name: user.name,
      role: user.role,
      cityId: user.cityId ? String(user.cityId) : undefined,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}`,
      });
      return;
    }
    next();
  };
}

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
    assignedGridIds?: string[];
  };
}

export interface AccessTokenPayload {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  cityId?: string;
  tokenVersion?: number;
  tokenType?: 'access' | 'refresh';
}

export function generateTokens(payload: {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  cityId?: string;
  tokenVersion?: number;
}) {
  const tokenVersion = payload.tokenVersion ?? 0;
  const accessToken = jwt.sign(
    { ...payload, tokenVersion, tokenType: 'access' },
    env.jwtSecret,
    { expiresIn: '2h' }
  );
  const refreshToken = jwt.sign(
    { id: payload.id, tokenVersion, tokenType: 'refresh' },
    env.jwtRefreshSecret,
    { expiresIn: '30d' }
  );
  return { accessToken, refreshToken };
}

export async function verifyAccessTokenAndLoadUser(token: string) {
  const decoded = jwt.verify(token, env.jwtSecret) as AccessTokenPayload;
  if (decoded.tokenType && decoded.tokenType !== 'access') {
    throw new Error('Invalid token type');
  }
  const user = await User.findById(decoded.id).lean();
  if (!user || !user.isActive) {
    throw new Error('Account inactive or not found');
  }
  if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
    throw new Error('Token revoked');
  }
  return {
    id: String(user._id),
    phone: user.phone,
    name: user.name,
    role: user.role,
    cityId: user.cityId ? String(user.cityId) : undefined,
    assignedGridIds: user.assignedGridIds || [],
  };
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
    req.user = await verifyAccessTokenAndLoadUser(token);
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

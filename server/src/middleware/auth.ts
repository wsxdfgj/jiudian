import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole, type User } from '@prisma/client';
import { prisma } from '../db';

type JwtPayload = {
  sub: string;
  role: UserRole;
  hotelId?: string | null;
};

export type AuthRequest = Request & {
  user?: Pick<User, 'id' | 'email' | 'name' | 'role' | 'hotelId'>;
};

const jwtSecret = () => process.env.JWT_SECRET ?? 'replace-this-with-a-long-random-secret';

export const signAdminToken = (user: Pick<User, 'id' | 'role' | 'hotelId'>) => jwt.sign(
  { role: user.role, hotelId: user.hotelId } satisfies Omit<JwtPayload, 'sub'>,
  jwtSecret(),
  { subject: user.id, expiresIn: '8h' },
);

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: { message: '请先登录后台' } });
      return;
    }

    const payload = jwt.verify(token, jwtSecret()) as JwtPayload;
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, role: true, hotelId: true },
    });

    if (!user) {
      res.status(401).json({ error: { message: '账号不存在或已失效' } });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: { message: '登录状态已失效，请重新登录' } });
  }
};

export const requireRoles = (...roles: UserRole[]) => (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    res.status(401).json({ error: { message: '请先登录后台' } });
    return;
  }

  if (!roles.includes(req.user.role)) {
    res.status(403).json({ error: { message: '当前账号没有操作权限' } });
    return;
  }

  next();
};

export const canAccessHotel = (user: NonNullable<AuthRequest['user']>, hotelId: string) => user.role === UserRole.SUPER_ADMIN || user.hotelId === hotelId;

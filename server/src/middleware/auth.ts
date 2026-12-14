import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'

export type UserRole = 'TENANT'|'LANDLORD'|'LAND_SELLER'|'PROPERTY_SELLER'|'REAL_ESTATE_AGENT'|'REAL_ESTATE_AGENCY'|'ADMIN'

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret) throw new Error('JWT_SECRET is not configured')
  return secret
}

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; role: UserRole }
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ error: 'AUTH_REQUIRED' })
  try {
    const payload = jwt.verify(token, getJwtSecret()) as {
      userId: string
      role: UserRole
    }
    req.auth = payload
    next()
  } catch (error) {
    if (error instanceof Error && error.message === 'JWT_SECRET is not configured') {
      return res.status(500).json({ error: 'AUTH_NOT_CONFIGURED' })
    }
    res.status(401).json({ error: 'INVALID_TOKEN' })
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'FORBIDDEN' })
    }
    next()
  }
}

import { createHash } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { customers, customerSessions } from '../db/schema.ts';

export interface AuthRequest extends Request {
  customer?: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  try {
    const now = new Date();
    const sessionRows = await db
      .select({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
      })
      .from(customerSessions)
      .innerJoin(customers, eq(customerSessions.customerId, customers.id))
      .where(and(eq(customerSessions.hash, sha256Hex(token)), gt(customerSessions.expiresAt, now)))
      .limit(1);

    if (sessionRows[0]) {
      req.customer = sessionRows[0];
      next();
      return;
    }
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  } catch (error) {
    console.error('Customer session lookup failed:', error);
    res.status(500).json({ error: 'Authentication check failed.' });
  }
};

import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, eq, gt } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { customers, customerSessions, users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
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

export async function upsertFirebaseCustomer(decoded: DecodedIdToken) {
  const uid = decoded.uid;
  const email = (decoded.email || `${uid}@firebase.local`).trim().toLowerCase();
  const displayName = (decoded.name || email.split('@')[0] || 'Khách hàng DOP Mart').trim();

  try {
    const existingCustomer = await db
      .select({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
      })
      .from(customers)
      .where(eq(customers.email, email))
      .limit(1);

    let customer = existingCustomer[0];
    if (!customer) {
      const inserted = await db
        .insert(customers)
        .values({
          id: `fb-${randomUUID()}`,
          name: displayName,
          email,
          phone: decoded.phone_number ?? null,
          passwordHash: null,
        })
        .onConflictDoUpdate({
          target: customers.email,
          set: { name: displayName },
        })
        .returning({
          id: customers.id,
          name: customers.name,
          email: customers.email,
          phone: customers.phone,
        });
      customer = inserted[0];
    }

    await db
      .insert(users)
      .values({ uid, email, customerId: customer.id })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, customerId: customer.id },
      });

    return customer;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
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

  // First try DOP Mart CustomerSession token (scrypt email/password logins from dml.sql)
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
  } catch (error) {
    console.error('Customer session lookup failed:', error);
    res.status(500).json({ error: 'Authentication check failed.' });
    return;
  }

  // Otherwise verify Firebase ID token cryptographically via Firebase Admin
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.customer = await upsertFirebaseCustomer(decoded);
    next();
  } catch (error) {
    console.error('Error verifying token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

import type { DeliveryFields } from './checkoutValidation';

export interface CheckoutAttempt {
  key: string; fingerprint: string; expectedTotal?: number; reviewToken?: string;
  prepaid?: { usePrepaid: boolean; expectedPrepaidAmount: number; expectedAmountDue: number };
}
export function checkoutFingerprint(delivery: DeliveryFields, code: string, cartSignature: string) {
  return JSON.stringify([delivery.name.trim(),delivery.phone.trim(),delivery.street.trim(),code,cartSignature]);
}
/** Retry an uncertain transaction with its original idempotency key, never new details. */
export function canRetryCheckout(
  attempt: CheckoutAttempt | null,
  fingerprint: string,
  quote?: { total: number; reviewToken: string; amountDue?: number; prepaid?: { applied: number } },
) {
  if (!attempt) return true;
  if (attempt.fingerprint !== fingerprint) return false;
  if (!quote) return true;
  if (attempt.expectedTotal !== undefined && attempt.expectedTotal !== quote.total) return false;
  if (attempt.reviewToken !== undefined && attempt.reviewToken !== quote.reviewToken) return false;
  return !attempt.prepaid || (
    attempt.prepaid.expectedPrepaidAmount === quote.prepaid?.applied &&
    attempt.prepaid.expectedAmountDue === quote.amountDue
  );
}

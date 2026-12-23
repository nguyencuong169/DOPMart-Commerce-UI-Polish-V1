import type { DeliveryFields } from './checkoutValidation';

export interface CheckoutAttempt {
  key: string; fingerprint: string; expectedTotal?: number; reviewToken?: string;
  prepaid?: { usePrepaid: boolean; expectedPrepaidAmount: number; expectedAmountDue: number };
}
export function checkoutFingerprint(delivery: DeliveryFields, code: string, cartSignature: string) {
  return JSON.stringify([delivery.name.trim(),delivery.phone.trim(),delivery.street.trim(),code,cartSignature]);
}
/** Retry an uncertain transaction with its original idempotency key, never new details. */
export function canRetryCheckout(attempt: CheckoutAttempt|null, fingerprint: string) {
  return !attempt || attempt.fingerprint===fingerprint;
}

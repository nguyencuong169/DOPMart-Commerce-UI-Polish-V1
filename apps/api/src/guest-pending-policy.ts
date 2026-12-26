/** Guest contact is not verified; an attacker can rotate capability keys and
 * spoof phone/name. Limit the unaccepted workload globally in PostgreSQL
 * rather than locking legitimate coworkers behind a shared IP. Staff-accepted
 * orders stay actionable and are never auto-cancelled by this policy. */
function limit(value:string|undefined,fallback:number,max:number) {
  if(value===undefined||!/^\d+$/.test(value))return fallback;
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>=1&&n<=max?n:fallback;
}
export function guestPendingPolicy(env:Record<string,string|undefined>=process.env) {
  return {
    orders:limit(env.GUEST_MAX_PENDING_ORDERS,40,10000),
    units:limit(env.GUEST_MAX_PENDING_BASE_UNITS,1000,10000000),
    orderUnits:limit(env.GUEST_MAX_ORDER_BASE_UNITS,600,1000000),
  };
}
export function guestPendingAllowed(policy:ReturnType<typeof guestPendingPolicy>,pendingOrders:number,pendingUnits:bigint,nextUnits:number) {
  return Number.isSafeInteger(nextUnits)&&nextUnits>0&&nextUnits<=policy.orderUnits&&pendingOrders<policy.orders&&
    pendingUnits+BigInt(nextUnits)<=BigInt(policy.units);
}

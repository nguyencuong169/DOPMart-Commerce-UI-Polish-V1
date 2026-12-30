type GroupLifecycle = { status: string; order?: { status: string } | null };

/** An ordered group stays active while being fulfilled; archiving never deletes its order. */
export function isGroupFinished(group: GroupLifecycle): boolean {
  return !['OPEN', 'LOCKED', 'ORDERED'].includes(group.status)
    || (group.status === 'ORDERED' && ['completed', 'cancelled'].includes(group.order?.status ?? ''));
}

export function groupBrowseLabel(group: GroupLifecycle & {
  isMember?: boolean; isOwner?: boolean; expiresAt: string;
  members?: { readyAt?: string | null }[];
}, now = Date.now()): string {
  if (!group.isMember) return '';
  if (group.status === 'LOCKED') return group.isOwner ? 'Tiếp tục nhận hàng' : 'Chờ trưởng nhóm';
  if (group.status !== 'OPEN' || !(Date.parse(group.expiresAt) > now) || !group.members?.length) return '';
  return `${group.members.filter(member => member.readyAt).length}/${group.members.length} đã chốt`;
}

export function groupDeliveryPhone(value: string): boolean {
  return /^\+?[0-9\s.-]{8,16}$/.test(value.trim()) && value.replace(/\D/g, '').length >= 8;
}

// Accept the V43 URL, the old storefront URL, or a bare invitation code.
// Parse only the code; never navigate to a pasted origin.
export function parseGroupInvite(raw:string){
 const value=raw.trim()
 const code=value.match(/(?:#tham-gia|\/group-order)\/([A-Za-z0-9_-]{1,200})(?:[?#/]|$)/)?.[1]??value
 return /^[A-Za-z0-9_-]{1,200}$/.test(code)?code:null
}

export const groupCartEntryHash = '#cart-group-order';
export const groupCartEntry = '/cart' + groupCartEntryHash;
export const groupStageEntry = '/group-orders';

export type CreatedGroup = { inviteCode: string; skippedCartLineCount?: number };

export function validCreatedGroup(value: unknown): value is CreatedGroup {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const group = value as Partial<CreatedGroup>;
  return typeof group.inviteCode === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(group.inviteCode) &&
    (group.skippedCartLineCount === undefined || (Number.isSafeInteger(group.skippedCartLineCount) && group.skippedCartLineCount >= 0));
}

export function groupCreateNotice(group: CreatedGroup) {
  const count = group.skippedCartLineCount;
  // A recovered create returns the existing room, not the original copy count.
  // Unknown is not zero: don't infer a historic count from either mutable cart.
  if (count === undefined) return 'Đã xác nhận nhóm. Kiểm tra món trong nhóm; món không khả dụng có thể còn ở giỏ cá nhân.';
  return count > 0 ? `Đã tạo nhóm. ${count} dòng không khả dụng vẫn ở giỏ cá nhân.` : '';
}

/** Pages with browse add actions; cart, checkout and order history are separate. */
export function isGroupShoppingPage(name: unknown, accountTab: unknown): boolean {
  return ['storefront', 'catalog', 'pdp', 'deals'].includes(String(name))
    || (name === 'account' && ['overview', 'wishlist'].includes(String(accountTab ?? 'overview')));
}

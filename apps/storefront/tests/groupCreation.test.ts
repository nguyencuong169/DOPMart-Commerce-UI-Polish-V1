import { beforeEach, describe, expect, it, vi } from 'vitest';
const customer = vi.hoisted(() => ({
  checkoutOwner: { value: '' },
  connected: { value: true },
  sessionRevision: vi.fn(() => 1),
  refreshProfile: vi.fn(async () => true),
  request: vi.fn(),
}));
vi.mock('../src/services/customer', () => customer);
import { createGroupWithRecovery, pendingGroupCreate } from '../src/utils/groupCreation';

const original = { name: 'QA original room', durationMinutes: 60 };
const next = { name: 'QA new room', durationMinutes: 15 };

describe('shared storefront group creation recovery', () => {
  beforeEach(() => {
    customer.checkoutOwner.value = '';
    customer.connected.value = true;
    customer.sessionRevision.mockReturnValue(1);
    customer.request.mockReset();
    customer.refreshProfile.mockReset();
    customer.refreshProfile.mockResolvedValue(true);
  });
  it('preserves exact operation across failed request, rejects wrong owner and clears only on confirmation', async () => {
    const owner = 'test-owner-1';
    customer.checkoutOwner.value = owner;
    customer.request.mockRejectedValueOnce(Error('Lost response'));
    await expect(createGroupWithRecovery(original)).rejects.toThrow('Lost response');
    const first = customer.request.mock.calls[0][2];
    expect(first).toMatchObject(original);
    expect(first.key).toMatch(/^[0-9a-f-]{36}$/i);
    expect(pendingGroupCreate(owner)).toEqual(first);
    customer.checkoutOwner.value = 'test-owner-2';
    customer.request.mockResolvedValueOnce({ inviteCode: 'different-owner' });
    await createGroupWithRecovery(next);
    expect(customer.request.mock.calls[1][2]).not.toEqual(first);
    expect(pendingGroupCreate(owner)).toEqual(first);
    customer.checkoutOwner.value = owner;
    customer.request.mockResolvedValueOnce({ inviteCode: 'same-room' });
    await expect(createGroupWithRecovery(next)).resolves.toEqual({ inviteCode: 'same-room' });
    expect(customer.request.mock.calls[2]).toEqual(['/commerce/group-orders', 'POST', first]);
    expect(pendingGroupCreate(owner)).toBeNull();
    customer.request.mockResolvedValueOnce({ inviteCode: 'new-room' });
    await createGroupWithRecovery(next);
    expect(customer.request.mock.calls[3][2].key).not.toBe(first.key);
    expect(customer.request.mock.calls.every(call => call[0] === '/commerce/group-orders')).toBe(true);
  });
  it('retains the old intent when a late successful response arrives in a newer session', async () => {
    const owner = 'test-owner-stale-response';
    customer.checkoutOwner.value = owner;
    let resolve!: (value: unknown) => void;
    customer.request.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    const attempt = createGroupWithRecovery(original);
    const first = pendingGroupCreate(owner);
    customer.sessionRevision.mockReturnValue(2);
    resolve({ inviteCode: 'stale-room' });
    await expect(attempt).rejects.toThrow('Customer session changed');
    expect(pendingGroupCreate(owner)).toEqual(first);
    customer.request.mockResolvedValueOnce({ inviteCode: 'stale-room' });
    await createGroupWithRecovery(next);
    expect(customer.request.mock.calls[1][2]).toEqual(first);
    expect(pendingGroupCreate(owner)).toBeNull();
  });
  it('does not post as a different user if recovering the profile changed the session', async () => {
    customer.refreshProfile.mockImplementationOnce(async () => {
      customer.checkoutOwner.value = 'new-owner';
      customer.sessionRevision.mockReturnValue(2);
      return true;
    });
    await expect(createGroupWithRecovery(original)).rejects.toThrow('Customer identity unavailable');
    expect(customer.request).not.toHaveBeenCalled();
  });
  it('does not create until a verified customer identity is available', async () => {
    customer.refreshProfile.mockResolvedValueOnce(false);
    await expect(createGroupWithRecovery(original)).rejects.toThrow('Customer identity unavailable');
    expect(customer.request).not.toHaveBeenCalled();
  });
});

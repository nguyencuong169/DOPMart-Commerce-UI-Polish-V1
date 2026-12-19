import { describe, expect, it, vi } from 'vitest';
import { submitQuickStockReceipt, type QuickStockAttempt, type QuickStockReceipt } from '../src/utils/quickStockReceipt';

const draft = {
  reference: 'PN-NHANH-TEST',
  supplierName: 'Kho',
  notes: '',
  items: [{ productId: 'A', quantity: 4, unitCost: 2500, unitName: 'lon' }] as QuickStockAttempt['draft']['items'],
};
const saved = { id: 'receipt-1', reference: draft.reference, status: 'DRAFT' };
const confirmed = { ...saved, status: 'CONFIRMED' };
const transport = () => ({
  create: vi.fn(async (_: QuickStockAttempt['draft']): Promise<QuickStockReceipt> => saved),
  find: vi.fn(async (_: string): Promise<QuickStockReceipt | undefined> => undefined),
  read: vi.fn(async (_: string): Promise<QuickStockReceipt> => saved),
  confirm: vi.fn(async (_: string): Promise<QuickStockReceipt> => confirmed),
});

function run(attempt: QuickStockAttempt, api: ReturnType<typeof transport>, remember: (id: string) => void = vi.fn()) {
  return submitQuickStockReceipt(attempt, api, remember, () => false, vi.fn());
}

describe('quick stock receipt retries', () => {
  it('recovers a newly confirmed receipt immediately after losing the confirmation response', async () => {
    const api = transport();
    api.confirm.mockRejectedValueOnce(new Error('Connection lost'));
    api.read.mockResolvedValueOnce(confirmed);
    const remember: (id: string) => void = vi.fn();

    await expect(run({ draft }, api, remember)).resolves.toBeUndefined();
    expect(remember).toHaveBeenCalledWith(saved.id);
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.confirm).toHaveBeenCalledOnce();
    expect(api.read).toHaveBeenCalledWith(saved.id);
  });

  it('reads the original receipt on retry when both the confirmation and status responses were lost', async () => {
    const api = transport();
    api.confirm.mockRejectedValueOnce(new Error('Connection lost'));
    api.read.mockRejectedValueOnce(new Error('Still offline')).mockResolvedValueOnce(confirmed);
    let attempt: QuickStockAttempt = { draft };
    await expect(run(attempt, api, id => { attempt = { ...attempt, id }; })).rejects.toThrow('Connection lost');

    await expect(run(attempt, api)).resolves.toBeUndefined();
    expect(api.create).toHaveBeenCalledOnce();
    expect(api.confirm).toHaveBeenCalledOnce();
    expect(api.read.mock.calls).toEqual([[saved.id], [saved.id]]);
  });

  it('retries confirmation on the same draft after the server reports that it is still pending', async () => {
    const api = transport();
    api.confirm.mockRejectedValueOnce(new Error('Stock changed'));
    let attempt: QuickStockAttempt = { draft };

    await expect(run(attempt, api, id => { attempt = { ...attempt, id }; })).rejects.toThrow('Stock changed');
    await expect(run(attempt, api)).resolves.toBeUndefined();
    expect(api.create).toHaveBeenCalledOnce();
    expect(api.confirm.mock.calls).toEqual([[saved.id], [saved.id]]);
  });

  it('uses the same reference and recovers the draft even when its original response was lost', async () => {
    const api = transport();
    api.create.mockRejectedValueOnce(new Error('Connection lost')).mockRejectedValueOnce(new Error('Reference already exists'));
    api.find.mockRejectedValueOnce(new Error('Still offline')).mockResolvedValueOnce(saved);
    const remember: (id: string) => void = vi.fn();

    await expect(run({ draft }, api)).rejects.toThrow('Connection lost');
    await expect(run({ draft }, api, remember)).resolves.toBeUndefined();
    expect(api.create.mock.calls).toEqual([[draft], [draft]]);
    expect(api.find.mock.calls).toEqual([[draft.reference], [draft.reference]]);
    expect(remember).toHaveBeenCalledWith(saved.id);
    expect(api.confirm).toHaveBeenCalledOnce();
  });

  it('never confirms a receipt whose ID or reference does not match the saved attempt', async () => {
    const api = transport();
    api.read.mockResolvedValueOnce({ ...saved, reference: 'OTHER' });

    await expect(run({ draft, id: saved.id }, api)).rejects.toThrow('Không thể đối chiếu mã phiếu nhập');
    expect(api.confirm).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('only unlocks an unsaved draft after a definite initial rejection and no matching server record', async () => {
    const api = transport();
    const rejected = new Error('Product missing or inactive');
    api.create.mockRejectedValueOnce(rejected);
    const discard = vi.fn();

    await expect(submitQuickStockReceipt({ draft }, api, vi.fn(), cause => cause === rejected, discard)).rejects.toBe(rejected);
    expect(discard).toHaveBeenCalledOnce();
    expect(api.confirm).not.toHaveBeenCalled();
  });
});

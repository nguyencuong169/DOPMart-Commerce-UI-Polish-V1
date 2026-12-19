export interface QuickStockDraft {
  reference: string;
  supplierName: string;
  notes: string;
  items: [{ productId: string; quantity: number; unitCost: number; unitName: string }];
}

export interface QuickStockAttempt {
  draft: QuickStockDraft;
  id?: string;
}

export interface QuickStockReceipt {
  id: string;
  reference: string;
  status: string;
}

interface ReceiptTransport {
  create(draft: QuickStockDraft): Promise<QuickStockReceipt>;
  find(reference: string): Promise<QuickStockReceipt | undefined>;
  read(id: string): Promise<QuickStockReceipt>;
  confirm(id: string): Promise<QuickStockReceipt>;
}

export async function submitQuickStockReceipt(
  attempt: QuickStockAttempt,
  api: ReceiptTransport,
  rememberId: (id: string) => void,
  isRejectedDraft: (cause: unknown) => boolean,
  discardRejectedDraft: () => void,
): Promise<void> {
  let receipt: QuickStockReceipt;
  const reference = attempt.draft.reference;
  const verify = (row: QuickStockReceipt, expectedId?: string) => {
    if (!row?.id || row.reference !== reference || (expectedId && row.id !== expectedId)) {
      throw new Error('Không thể đối chiếu mã phiếu nhập.');
    }
    return row;
  };
  if (attempt.id) {
    // The previous confirm can have committed even if its response was lost.
    receipt = verify(await api.read(attempt.id), attempt.id);
  } else {
    try {
      receipt = verify(await api.create(attempt.draft));
    } catch (cause) {
      // The server enforces unique references. Do not replace the reference
      // when the draft POST may already have succeeded.
      let saved: QuickStockReceipt | undefined;
      try { saved = await api.find(reference); } catch { throw cause; }
      if (!saved) {
        if (isRejectedDraft(cause)) discardRejectedDraft();
        throw cause;
      }
      receipt = verify(saved);
    }
    rememberId(receipt.id);
  }
  if (receipt.status === 'CONFIRMED') return;
  if (receipt.status !== 'DRAFT') {
    throw new Error('Phiếu nhập không còn ở trạng thái nháp.');
  }
  try {
    const result = verify(await api.confirm(receipt.id), receipt.id);
    if (result.status !== 'CONFIRMED') throw new Error('Chưa xác nhận được phiếu nhập.');
  } catch (cause) {
    // Reconcile immediately if a confirmation returned an error. A future
    // retry always reads and confirms the very same draft ID.
    let saved: QuickStockReceipt;
    try { saved = verify(await api.read(receipt.id), receipt.id); } catch { throw cause; }
    if (saved.status !== 'CONFIRMED') throw cause;
  }
}

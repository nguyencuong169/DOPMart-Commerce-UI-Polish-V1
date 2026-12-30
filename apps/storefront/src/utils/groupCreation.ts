import * as customer from '../services/customer';
import { createId } from './createId';
import { createGroupWithRecovery as recover, type GroupDraft } from './groupCreationIntent';

export { pendingGroupCreate } from './groupCreationIntent';

export async function createGroupWithRecovery<T>(draft: GroupDraft, stillCurrent: () => boolean = () => true, validateResponse?: (value: unknown) => boolean): Promise<T> {
  const session = customer.sessionRevision();
  if (!customer.checkoutOwner.value) await customer.refreshProfile();
  const owner = customer.checkoutOwner.value;
  const current = () => stillCurrent() && session === customer.sessionRevision() && customer.connected.value && owner === customer.checkoutOwner.value;
  return recover<T>(draft, {
    owner, current, createKey: createId, validateResponse,
    submit: pending => customer.request<T>('/commerce/group-orders', 'POST', pending),
  });
}

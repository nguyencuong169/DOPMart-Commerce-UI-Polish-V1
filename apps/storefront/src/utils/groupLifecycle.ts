type GroupLifecycle = { status: string; order?: { status: string } | null };

/** An ordered group stays active while being fulfilled; archiving never deletes its order. */
export function isGroupFinished(group: GroupLifecycle): boolean {
  return !['OPEN', 'LOCKED', 'ORDERED'].includes(group.status)
    || (group.status === 'ORDERED' && ['completed', 'cancelled'].includes(group.order?.status ?? ''));
}

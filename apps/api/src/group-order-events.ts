import { Subject } from "rxjs";
export type GroupInvalidation = { groupId: string };
const events = new Subject<GroupInvalidation>();
export const groupInvalidations = events.asObservable();
export function invalidateGroup(groupId: string) {
  events.next({ groupId });
}

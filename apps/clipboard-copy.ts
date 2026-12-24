/** Copy text on HTTPS/localhost or an internal HTTP deployment.
 * Return true only when the browser reports success. The caller keeps a
 * selectable field available if both clipboard routes fail. */
export async function copyText(value: string, origin?: HTMLElement | null): Promise<boolean> {
  if (!value) return false;
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(value); return true; }
    catch { /* permissions vary even on a secure origin */ }
  }
  const active = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const field = document.createElement('textarea');
  field.value = value;
  field.readOnly = true;
  field.tabIndex = -1;
  field.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none;';
  (active?.closest('dialog,[role="dialog"]') ?? document.body).append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, value.length);
    return document.execCommand('copy');
  } catch { return false; }
  finally {
    field.remove();
    if (active?.isConnected) active.focus({ preventScroll: true });
  }
}

// A competing write temporarily prevents activation. Keep focus and the resting
// presentation on peers. Actual unavailability and the initiating action still
// use native disabled. Capture also covers keyboard and scripted button clicks.
function stopActivation(event: MouseEvent) {
  event.preventDefault();
  event.stopImmediatePropagation();
}

export function actionLock(blocked: boolean, disabled = false) {
  if (__STOREFRONT_DESIGN__ !== 'v1' || disabled || !blocked) {
    return { disabled: disabled || blocked };
  }
  return {
    disabled: false,
    'aria-disabled': true,
    'data-action-lock': '',
    onClickCapture: stopActivation,
  };
}

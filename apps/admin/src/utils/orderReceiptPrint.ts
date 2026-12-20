// These styles are installed only for an active receipt or promotion slip, never for the worklist.
const printLayout = `
#order-receipt-print-root {
  box-sizing: border-box;
  position: fixed;
  inset: 0 auto auto 0;
  width: 74mm;
  visibility: hidden;
  pointer-events: none;
  font: 10pt/1.35 Arial, "Liberation Sans", sans-serif;
  color: #000;
  background: #fff;
  text-align: start;
  overflow-wrap: anywhere;
}
#order-receipt-print-root * {
  box-sizing: border-box;
  color: #000 !important;
  background: transparent !important;
  box-shadow: none !important;
}
#order-receipt-print-root .r80-store-head,
#order-receipt-print-root .r80-title,
#order-receipt-print-root .r80-foot-note { text-align: center; }
#order-receipt-print-root .r80-store-head { border-bottom: 0.25mm dashed #333; padding-bottom: 2mm; }
#order-receipt-print-root .r80-logo-badge,
#order-receipt-print-root .r80-title,
#order-receipt-print-root .r80-grand-total { font-size: 11pt; font-weight: 700; }
#order-receipt-print-root .r80-logo-badge { letter-spacing: 0.04em; }
#order-receipt-print-root .r80-title { margin: 2mm 0; }
#order-receipt-print-root .r80-status-stamp,
#order-receipt-print-root .r80-meta-row,
#order-receipt-print-root .r80-item,
#order-receipt-print-root .r80-grand-total { display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; }
#order-receipt-print-root .r80-meta-row > *,
#order-receipt-print-root .r80-item > *,
#order-receipt-print-root .r80-grand-total > * { min-width: 0; }
#order-receipt-print-root .r80-item > :last-child,
#order-receipt-print-root .r80-grand-total > :last-child { flex-shrink: 0; text-align: right; }
#order-receipt-print-root .r80-meta-row > :last-child { text-align: right; }
#order-receipt-print-root .r80-status-stamp { border: 0.25mm solid #333; padding: 1.5mm; font-weight: 700; }
#order-receipt-print-root .r80-meta-grid { padding: 1.5mm 0; border-bottom: 0.25mm dashed #333; }
#order-receipt-print-root .r80-meta-row { padding: 0.35mm 0; }
#order-receipt-print-root .r80-item { padding: 1mm 0; border-bottom: 0.25mm dotted #999; }
#order-receipt-print-root .r80-grand-total { border-block: 0.3mm solid #333; margin: 2mm 0; padding: 1.5mm 0; }
#order-receipt-print-root .r80-foot-note > span { display: block; }
#order-receipt-print-root .r80-foot-note > span + span { margin-top: 1mm; }
#order-receipt-print-root .r80-channel,
#order-receipt-print-root .r80-foot-status { color: #000; font-size: 9pt; font-weight: 700; }
@media print {
  html, body.order-receipt-printing {
    height: auto !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow: visible !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
  }
  body.order-receipt-printing > :not(#order-receipt-print-root) { display: none !important; }
  body.order-receipt-printing > #order-receipt-print-root {
    position: static;
    display: block;
    margin: 0 auto;
  }
  #order-receipt-print-root, #order-receipt-print-root * { visibility: visible !important; }
  #order-receipt-print-root .r80-meta-row,
  #order-receipt-print-root .r80-item,
  #order-receipt-print-root .r80-status-stamp,
  #order-receipt-print-root .r80-grand-total,
  #order-receipt-print-root .r80-foot-note { break-inside: avoid; }
}
`;

// Promotion slips share the 80 mm renderer, but use a single reading column for
// product names and benefits. Compact metadata alone can sit side by side.
const promotionPrintLayout = `
.promo-print-paper { font: 10pt/1.35 Arial, "Liberation Sans", sans-serif; }
.promo-print-paper .promo-print-head { text-align: center; padding-bottom: 2.5mm; border-bottom: 0.2mm dashed #333; }
.promo-print-paper .promo-print-head strong { display: block; font-size: 11pt; margin-bottom: 0.8mm; }
.promo-print-paper .promo-print-identity { padding: 3mm 0; }
.promo-print-paper .promo-print-title { font-size: 9pt; font-weight: 700; letter-spacing: .04em; }
.promo-print-paper .promo-print-code { font-size: 14pt; font-weight: 700; margin: 1mm 0; }
.promo-print-paper .promo-print-status { display: block; margin-top: 1mm; font-size: 9pt; }
.promo-print-paper .promo-print-benefit { border-block: 0.45mm solid #111; padding: 2.5mm 0; }
.promo-print-paper .promo-print-value { display: block; font-size: 21pt; line-height: 1.15; margin: 0.9mm 0 1.2mm; }
.promo-print-paper .promo-print-details { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2.1mm 4mm; margin: 0; padding: 3mm 0; }
.promo-print-paper .promo-print-details dt, .promo-print-paper .promo-print-small { font-size: 9pt; line-height: 1.35; }
.promo-print-paper .promo-print-details dd { margin: 0.5mm 0 0; font-weight: 700; }
.promo-print-paper .promo-print-items { border-top: 0.2mm dashed #333; padding-top: 2.5mm; }
.promo-print-paper .promo-print-item { padding: 1.7mm 0; border-bottom: 0.2mm dotted #333; }
.promo-print-paper .promo-print-item-name { display: block; font-size: 10.5pt; text-wrap: pretty; }
.promo-print-paper .promo-print-item-price { display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; padding-block: 0.7mm; }
.promo-print-paper .promo-print-item-price strong { flex-shrink: 0; white-space: nowrap; }
.promo-print-paper .promo-print-foot { padding-top: 2.5mm; text-align: center; font-size: 9pt; }
.promo-print-paper .promo-print-foot strong { display: block; margin-top: 1mm; }
@media print {
  .promo-print-paper .promo-print-head, .promo-print-paper .promo-print-identity,
  .promo-print-paper .promo-print-benefit, .promo-print-paper .promo-print-details > div,
  .promo-print-paper .promo-print-item, .promo-print-paper .promo-print-foot { break-inside: avoid; }
  .promo-print-paper .promo-print-items > .promo-print-title { break-after: avoid; }
}
`;

const marginMm = 3;
const maxPageHeightMm = 275;
let releaseActivePrint: (() => void) | undefined;

export function printReceiptPaper(source: HTMLElement) {
  releaseActivePrint?.();
  const doc = source.ownerDocument;
  const view = doc.defaultView;
  if (!view?.print) throw Error('Print is unavailable');
  const root = doc.createElement('div');
  root.id = 'order-receipt-print-root';
  root.setAttribute('aria-hidden', 'true');
  root.inert = true;
  const paper = source.cloneNode(true) as HTMLElement;
  // Copy only rendered, already escaped data. The print artifact does not inherit
  // the CSS or layout context of the desktop drawer or mobile bottom sheet.
  paper.classList.remove('receipt-80mm');
  paper.querySelectorAll('[data-receipt-screen-only]').forEach(element => element.remove());
  for (const element of [paper, ...Array.from(paper.querySelectorAll('*'))]) {
    for (const attr of Array.from(element.attributes)) {
      if (attr.name.startsWith('data-v-')) element.removeAttribute(attr.name);
    }
    element.removeAttribute('style');
  }
  root.append(paper);
  const style = doc.createElement('style');
  const pageStyle = doc.createElement('style');
  style.textContent = printLayout + (paper.classList.contains('promo-print-paper') ? promotionPrintLayout : '');
  doc.head.append(style, pageStyle);
  doc.body.append(root);
  doc.body.classList.add('order-receipt-printing');

  const release = () => {
    root.remove();
    style.remove();
    pageStyle.remove();
    doc.body.classList.remove('order-receipt-printing');
    view.removeEventListener('afterprint', release);
    if (releaseActivePrint === release) releaseActivePrint = undefined;
  };
  releaseActivePrint = release;
  view.addEventListener('afterprint', release);
  const paperHeight = root.getBoundingClientRect().height * 25.4 / 96;
  // A second CSS length is necessary; "80mm auto" is invalid @page syntax.
  // Size short receipts to their contents and allow actual page breaks for long orders.
  const pageHeight = Math.min(maxPageHeightMm, Math.max(80, Math.ceil(paperHeight + marginMm * 2 + 2)));
  pageStyle.textContent = `@page { size: 80mm ${pageHeight}mm; margin: ${marginMm}mm; }`;

  try {
    view.print();
  } catch (error) {
    release();
    throw error;
  }
}

// Keep the existing Orders entry point unchanged.
export { printReceiptPaper as printOrderReceiptPaper };

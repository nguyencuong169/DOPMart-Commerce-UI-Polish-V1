// These styles are installed only for an active receipt, never for the worklist.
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

const marginMm = 3;
const maxPageHeightMm = 275;
let releaseActivePrint: (() => void) | undefined;

export function printOrderReceiptPaper(source: HTMLElement) {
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
  style.textContent = printLayout;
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

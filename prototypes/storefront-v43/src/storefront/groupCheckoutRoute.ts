export type GroupCheckoutStep = 'receiving' | 'payment'

export function groupCheckoutPath(code: string, step: GroupCheckoutStep): string {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(code)) throw new Error('Invalid room')
  return 'dat-nhom/' + code + '/' + (step === 'receiving' ? 'nhan-hang' : 'thanh-toan')
}

export function readGroupCheckoutPath(hash: string): {code:string; step:GroupCheckoutStep} | null {
  const match = hash.match(/^#?\/?dat-nhom\/([A-Za-z0-9_-]{1,200})\/(nhan-hang|thanh-toan)$/)
  return match ? {code:match[1]!, step:match[2]==='nhan-hang'?'receiving':'payment'} : null
}

/** The one next step a reader can take on a post: reach the poster directly, or ask in the comments. */
export interface ContactAction { label: string; /** Missing when the step is a comment on the post. */ href?: string }

/** Short verbs per chuyên mục, used when the contact line holds no phone number or email. */
const ASK: Readonly<Record<string, string>> = {
  'Cần bán': 'Hỏi mua', 'Cần mua': 'Có món này', 'Trao đổi': 'Đổi đồ', 'Tặng đồ': 'Hỏi nhận',
  'Tìm đồ thất lạc': 'Hỏi thêm', 'Âm nhạc': 'Tham gia', 'Ăn uống': 'Tham gia',
};
const PHONE = /(?<!\d)(?:\+?84|0)(?:[\s.-]?\d){9}(?!\d)/;
const EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{2,24}){1,3}/;

/** Vietnamese mobile number in local form ("+84 912 345 678" → "0912345678"), or null. */
export function contactPhone(contact: string): string | null {
  const found = PHONE.exec(contact)?.[0].replace(/\D/g, '');
  return found ? found.replace(/^84/, '0') : null;
}

export function contactAction(type: string, contact: string): ContactAction | null {
  const phone = contactPhone(contact);
  // Links are built from the matched digits only, never from the poster's raw text.
  if (phone) return /zalo/i.test(contact) ? { label: 'Nhắn Zalo', href: `https://zalo.me/${phone}` } : { label: 'Gọi điện', href: `tel:${phone}` };
  const email = EMAIL.exec(contact)?.[0];
  if (email) return { label: 'Gửi email', href: `mailto:${email}` };
  return ASK[type] ? { label: ASK[type]! } : null;
}

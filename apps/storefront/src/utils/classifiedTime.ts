/** Time wording for a Rao vặt post, shared by V1, V3 and V43 so a post reads the same on every version. */
const MINUTE = 60_000, HOUR = 3_600_000, DAY = 86_400_000;

interface Lifespan { ended?: boolean | undefined; expired?: boolean | undefined }

export function classifiedState(post: Lifespan): 'active' | 'ended' | 'expired' {
  return post.ended ? 'ended' : post.expired ? 'expired' : 'active';
}

/** "Còn 3 ngày", "Còn 5 giờ", "Còn dưới 1 giờ" or a closed state. */
export function classifiedRemaining(post: Lifespan & { until: number }, now = Date.now()): string {
  const state = classifiedState(post);
  if (state === 'ended') return 'Đã kết thúc';
  if (state === 'expired') return 'Đã hết hạn';
  const left = post.until - now;
  if (left <= 0) return 'Đã hết hạn';
  if (left > DAY) return `Còn ${Math.ceil(left / DAY)} ngày`;
  const hours = Math.floor(left / HOUR);
  return hours >= 1 ? `Còn ${hours} giờ` : 'Còn dưới 1 giờ';
}

/** Feed-style age: "Vừa xong", "5 phút trước", "2 giờ trước", "Hôm qua", "3 ngày trước". */
export function classifiedAgo(created: number, now = Date.now()): string {
  const minutes = Math.floor((now - created) / MINUTE);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Hôm qua' : `${days} ngày trước`;
}

/** Compact name for tight rows ("Khách hàng kiểm thử 01" → "thử 01", "Nguyễn Văn An" → "An"); callers keep the full name in a title. */
export function classifiedShortName(full: string): string {
  const name = full.trim();
  if (['Đồng nghiệp', 'Người mua', 'Khách hàng'].includes(name)) return name;
  const words = name.split(/\s+/), last = words[words.length - 1] ?? full;
  return /^\d+$/.test(last) && words.length > 1 ? `${words[words.length - 2]} ${last}` : last;
}

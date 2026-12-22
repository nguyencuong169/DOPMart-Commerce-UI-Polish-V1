export function focusClassifiedItem(id: string) {
  const item = document.getElementById(id);
  if (!item) return false;
  item.focus({ preventScroll: true });
  item.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  return true;
}

export const unavailableClassified = 'Tin này không còn hiển thị hoặc bạn đã ẩn tin.';
export const missingClassifiedComment = 'Bình luận này không còn hiển thị. Bạn vẫn có thể xem nội dung tin.';

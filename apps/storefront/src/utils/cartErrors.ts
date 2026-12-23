/** Customer-facing copy for a failed cart request (never the raw "API 409"). */
export function cartErrorMessage(error:unknown){
  const status=Number(String((error as Error)?.message??'').match(/^API (\d{3})$/)?.[1]);
  const reason=(error as {customerMessage?:unknown})?.customerMessage;
  if(status===409&&typeof reason==='string'&&reason)return reason;
  if(status===409)return 'Giỏ hàng vừa thay đổi hoặc không đủ hàng. Hãy thử lại.';
  if(status===404)return 'Sản phẩm này không còn bán.';
  if(status===401)return 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.';
  if(error instanceof TypeError)return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  return 'Chưa cập nhật được giỏ hàng. Hãy thử lại.';
}

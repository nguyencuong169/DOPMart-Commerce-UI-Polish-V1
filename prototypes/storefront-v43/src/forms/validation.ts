export interface FormValues {
 [name: string]: string
}

export type FormErrors = Record<string, string>
type Rule = (value: string, values: FormValues) => string | undefined

export interface FormFieldSpec {
 name: string
 label: string
 type?: 'text' | 'tel' | 'datetime-local' | 'email' | 'password' | 'textarea' | 'select'
 autocomplete?: string
 placeholder?: string
 help?: string
 hideLabel?: boolean
 options?: readonly string[]
 optionLabels?: Readonly<Record<string,string>>
 required?: boolean
 requiredMessage?: string
 maxLength?: number
 rules?: readonly Rule[]
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const passwordLength = (value: string) => value.length < 8 ? 'Nhập ít nhất 8 ký tự.' : undefined
const email: FormFieldSpec = {
 name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'username', maxLength: 254,
 placeholder: 'ten@example.com',
 rules: [value => emailPattern.test(value) ? undefined : 'Nhập địa chỉ email hợp lệ.'],
}
const loginPassword: FormFieldSpec = {
 name: 'password', label: 'Mật khẩu', type: 'password', required: true,
 autocomplete: 'current-password', maxLength: 128,
}

export const loginFields: readonly FormFieldSpec[] = [email, loginPassword]

export const registerFields: readonly FormFieldSpec[] = [
 { name: 'name', label: 'Họ và tên', required: true, autocomplete: 'name', maxLength: 50 },
 email,
 { ...loginPassword, autocomplete: 'new-password', help: 'Từ 8 đến 128 ký tự.', rules: [passwordLength] },
 { ...loginPassword, name: 'confirm', label: 'Xác nhận mật khẩu', autocomplete: 'new-password',
   requiredMessage: 'Vui lòng nhập lại mật khẩu.',
   rules: [(value, values) => value === values.password ? undefined : 'Mật khẩu xác nhận chưa khớp.'] },
]

export const phoneField: FormFieldSpec = {
 name:'phone',label:'Điện thoại',autocomplete:'tel',required:true,maxLength:30,
 rules:[value=>/^[+0-9() .-]{8,30}$/.test(value)&&value.replace(/\D/g,'').length>=8?undefined:'Nhập số điện thoại hợp lệ.'],
}
export function checkoutFields(team = false, live = false): readonly FormFieldSpec[] {
 return [
  { name: 'name', label: team ? 'Người nhận cả đơn' : 'Người nhận', required: true, maxLength: 50, placeholder: 'Linh',
    requiredMessage: 'Vui lòng nhập tên người nhận.' },
  ...(live ? [phoneField] : []),
  { name: 'office', label: 'Điểm nhận tại văn phòng', required: true, maxLength: 100, placeholder: 'Quầy lễ tân, tầng 5' },
  { name: 'note', label: 'Ghi chú (không bắt buộc)', type: 'textarea', maxLength: 140, placeholder: 'Gọi mình khi đến' },
 ]
}

export function validateForm(fields: readonly FormFieldSpec[], input: FormValues) {
 const values = Object.fromEntries(fields.map(field => {
  const value = input[field.name] ?? ''
  return [field.name, field.type === 'password' ? value : value.trim()]
 }))
 const errors: FormErrors = {}
 for (const field of fields) {
  const value = values[field.name]
  if (field.required && (!value || !value.trim())) {
   const action = field.type === 'select' ? 'chọn' : 'nhập'
   errors[field.name] = field.requiredMessage ?? `Vui lòng ${action} ${field.label.toLocaleLowerCase('vi')}.`
  } else if (field.maxLength && value.length > field.maxLength) {
   errors[field.name] = 'Nhập tối đa ' + field.maxLength + ' ký tự.'
  } else if (field.options && value && !field.options.includes(value)) {
   errors[field.name] = 'Chọn một mục trong danh sách.'
  } else if (value) {
   const error = field.rules?.map(rule => rule(value, values)).find(Boolean)
   if (error) errors[field.name] = error
  }
 }
 return { values, errors }
}

const duplicateName = (used: readonly string[]): Rule => value =>
 used.some(name => name.trim().normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ')
  === value.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' '))
  ? 'Tên này đã được dùng. Hãy chọn tên khác.' : undefined

export function teamNameField(used: readonly string[]): FormFieldSpec {
 return { name: 'name', label: 'Tên nhóm', placeholder: 'Dự án Sao Mai', maxLength: 36,
  required: true, rules: [duplicateName(used)] }
}
export function memberField(used: readonly string[], label = 'Tên thành viên', placeholder = 'Nhập tên'): FormFieldSpec {
 return { name: 'member', label, placeholder, maxLength: 26, required: true, rules: [duplicateName(used)] }
}
export function voucherField(codes: readonly string[]): FormFieldSpec {
 return { name: 'code', label: 'Nhập mã khác', placeholder: 'Mã giảm giá', maxLength: 20, required: true,
  requiredMessage: 'Vui lòng nhập mã giảm giá.',
  rules: [value => codes.includes(value.toUpperCase()) ? undefined : 'Mã voucher không hợp lệ.'] }
}
export const adTypes = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'] as const
/** One extra line per chuyên mục (price, or place and time). Chia sẻ has none. `required` ones the API refuses to save without. */
export const adDetail: Readonly<Record<string, { label: string; required: boolean } | undefined>> = {
 'Cần bán': { label: 'Giá bán', required: true }, 'Cần mua': { label: 'Ngân sách', required: false },
 'Trao đổi': { label: 'Muốn đổi lấy', required: true }, 'Tặng đồ': { label: 'Nhận ở đâu', required: false },
 'Tìm đồ thất lạc': { label: 'Mất hoặc nhặt ở đâu', required: true }, 'Âm nhạc': { label: 'Thời gian và địa điểm', required: false },
 'Ăn uống': { label: 'Giờ chốt và địa điểm', required: false },
}
export const reportReasons = ['Thông tin không chính xác', 'Tin trùng lặp', 'Nội dung không phù hợp'] as const
export const adFields: readonly FormFieldSpec[] = [
 { name: 'type', label: 'Loại tin', type: 'select', options: adTypes, required: true },
 { name: 'title', label: 'Tiêu đề', maxLength: 70, required: true, placeholder: 'Bạn muốn rao, chia sẻ hay rủ rê gì?' },
 { name: 'detail', label: 'Giá hoặc địa điểm (tùy loại tin)', maxLength: 80, placeholder: 'Cần bán: giá · Trao đổi: muốn đổi lấy · Thất lạc: mất ở đâu · Âm nhạc, Ăn uống: giờ và nơi',
   help: 'Bắt buộc với Cần bán, Trao đổi và Tìm đồ thất lạc. Chia sẻ không cần.' },
 { name: 'body', label: 'Nội dung', type: 'textarea', maxLength: 500, required: true, placeholder: 'Mô tả ngắn, tình trạng và giá nếu có' },
 { name: 'contact', label: 'Liên hệ trong công ty', requiredMessage: 'Vui lòng nhập thông tin liên hệ.', maxLength: 85, required: true, placeholder: 'Trang · Phòng Kế toán, tầng 3' },
]

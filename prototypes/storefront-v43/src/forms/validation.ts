import { CLASSIFIED_DETAIL, CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, draftErrors, type DraftField } from '../../../../apps/storefront/src/utils/classifiedRules.ts'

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
 /** When set it replaces the generic required, length and rules checks for this field (used for the shared post rules). */
 validate?: Rule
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
  if (field.validate) {
   const error = field.validate(value, values)
   if (error) errors[field.name] = error
  } else if (field.required && (!value || !value.trim())) {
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
// Post rules and messages come from the module V1 and V3 use too, so all three versions accept and refuse the same posts.
export const adTypes = CLASSIFIED_TYPES
export const adDetail = CLASSIFIED_DETAIL
export const reportReasons = CLASSIFIED_REPORT_REASONS
const adRule = (name: DraftField): Rule => (_value, values) => draftErrors({
 type: values.type ?? '', title: values.title ?? '', body: values.body ?? '', contact: values.contact ?? '', detail: values.detail ?? '',
})[name]
export const adFields: readonly FormFieldSpec[] = [
 { name: 'type', label: 'Loại tin', type: 'select', options: adTypes, required: true, validate: adRule('type') },
 { name: 'title', label: 'Tiêu đề', maxLength: CLASSIFIED_LIMITS.title, required: true, placeholder: 'Bạn muốn rao, chia sẻ hay rủ rê gì?', validate: adRule('title') },
 { name: 'detail', label: 'Giá hoặc địa điểm (tùy loại tin)', maxLength: CLASSIFIED_LIMITS.detail, validate: adRule('detail'),
   placeholder: 'Cần bán: giá · Trao đổi: muốn đổi lấy · Thất lạc: mất ở đâu · Âm nhạc, Ăn uống: giờ và nơi',
   help: 'Bắt buộc với Cần bán, Trao đổi và Tìm đồ thất lạc. Chia sẻ không cần.' },
 { name: 'body', label: 'Nội dung', type: 'textarea', maxLength: CLASSIFIED_LIMITS.body, required: true, placeholder: 'Mô tả ngắn, tình trạng và giá nếu có', validate: adRule('body') },
 { name: 'contact', label: 'Liên hệ trong công ty', maxLength: CLASSIFIED_LIMITS.contact, placeholder: 'Trang · Phòng Kế toán, tầng 3', validate: adRule('contact'),
   help: 'Bắt buộc với tin mua bán, tặng, trao đổi và tìm đồ. Tin chia sẻ, âm nhạc, ăn uống có thể để trống.' },
]

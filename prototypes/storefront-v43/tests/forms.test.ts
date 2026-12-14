import assert from 'node:assert/strict'
import test from 'node:test'
import { adFields, checkoutFields, loginFields, memberField, registerFields, teamNameField, validateForm, voucherField } from '../src/forms/validation.ts'
import { contentViewForSlug, isContentView } from '../src/storefront/routes.ts'

test('login rejects incomplete input and preserves the exact password', () => {
 const bad = validateForm(loginFields, { email: 'wrong-address', password: '  ' })
 assert.deepEqual(Object.keys(bad.errors), ['email', 'password'])
 const good = validateForm(loginFields, { email: '  demo@example.com ', password: ' pass phrase ' })
 assert.deepEqual(good.errors, {})
 assert.deepEqual(good.values, { email: 'demo@example.com', password: ' pass phrase ' })
})

test('register requires password length and exact confirmation', () => {
 const input = { name: ' Demo ', email: 'demo@example.com', password: 'Demo', confirm: 'Other' }
 assert.deepEqual(Object.keys(validateForm(registerFields, input).errors), ['password', 'confirm'])
 const good = validateForm(registerFields, { ...input, password: 'Demo Pass', confirm: 'Demo Pass' })
 assert.deepEqual(good.errors, {})
 assert.equal(good.values.name, 'Demo')
})

test('checkout validates recipient and office while allowing blank notes', () => {
 const fields = checkoutFields(true)
 const bad = validateForm(fields, { name: '  ', office: 'V'.repeat(101) })
 assert.deepEqual(Object.keys(bad.errors), ['name', 'office'])
 const good = validateForm(fields, { name: '  Linh  ', office: ' Lễ tân, tầng 5 ' })
 assert.deepEqual(good.errors, {})
 assert.deepEqual(good.values, { name: 'Linh', office: 'Lễ tân, tầng 5', note: '' })
})

test('content links resolve to typed routes without colliding with product hashes', () => {
 assert.equal(contentViewForSlug('gioi-thieu'), 'about')
 assert.equal(contentViewForSlug('dang-nhap'), 'login')
 assert.equal(contentViewForSlug('dang-ky'), 'register')
 assert.equal(contentViewForSlug('mon-8'), undefined)
 assert.equal(isContentView('toString'), false)
})

test('voucher code validation accepts case-insensitive codes and rejects unknown or empty codes', () => {
 const fields = [voucherField(['DOP10', 'TEAM20'])]
 assert.deepEqual(validateForm(fields, { code: ' dop10 ' }).errors, {})
 assert.equal(validateForm(fields, { code: 'invalid' }).errors.code, 'Mã voucher không hợp lệ.')
 assert.ok(validateForm(fields, { code: '   ' }).errors.code)
})

test('group forms reject duplicate names across case, Unicode normalization, and spacing', () => {
 const fields = [teamNameField(['Nhóm Sao Mai']), memberField(['Lê An'])]
 assert.deepEqual(Object.keys(validateForm(fields, {
  name: ' nhóm  sao mai ',
  member: ' LÊ  AN ',
 }).errors), ['name', 'member'])
 assert.deepEqual(validateForm(fields, { name: 'Nhóm mới', member: 'Lê Anh' }).errors, {})
})

test('classified form preserves valid post text and rejects unknown categories and blank fields', () => {
 const bad = validateForm(adFields, { type: 'Sai loại', title: 'Tin thử', body: '  ', contact: '   ' })
 assert.deepEqual(Object.keys(bad.errors), ['type', 'body', 'contact'])
 const good = validateForm(adFields, {
  type: 'Trao đổi', title: '  Tin thử ', body: 'Mô tả\nDòng thứ hai', contact: 'Tầng 3',
 })
 assert.deepEqual(good.errors, {})
 assert.equal(good.values.body, 'Mô tả\nDòng thứ hai')
})

test('empty fields explain the correct action without repeating button or input labels', () => {
 assert.equal(validateForm([voucherField(['DOP10'])], { code: '  ' }).errors.code, 'Vui lòng nhập mã giảm giá.')
 assert.equal(validateForm(registerFields, {}).errors.confirm, 'Vui lòng nhập lại mật khẩu.')
 assert.equal(validateForm(adFields, {}).errors.type, 'Vui lòng chọn loại tin.')
 assert.equal(validateForm([teamNameField([])], {}).errors.name, 'Vui lòng nhập tên nhóm.')
 assert.equal(validateForm(checkoutFields(), {}).errors.name, 'Vui lòng nhập tên người nhận.')
})

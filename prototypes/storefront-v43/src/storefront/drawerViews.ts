import { h, type VNodeChild } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import BaseButton from '../components/common/BaseButton.vue'
import IconButton from '../components/common/IconButton.vue'
import EmptyState from '../components/common/EmptyState.vue'
import ValidatedForm from '../templates/ValidatedForm.vue'
import type { FormFieldSpec, FormValues } from '../forms/validation'

export const glyph = (name: string) => h(AppIcon, { name })
export const action = (name: string, label: string, variant: 'main' | 'light' = 'main', attrs = {}) =>
 h(BaseButton, { action: name, variant, ...attrs }, () => label)
export const iconAction = (name: string, label: string, icon: string, attrs = {}) =>
 h(IconButton, { action: name, label, icon, ...attrs })
export const submitAction = (form: string, label: string, disabled = false) =>
 h(BaseButton, { type: 'submit', form, disabled }, () => label)
export const smallAction = (name: string, label: string, className: string, attrs = {}, icon?: string) =>
 h('button', { type: 'button', 'data-act': name, class: className, ...attrs }, icon ? [glyph(icon), label] : label)
export const stack = (children: VNodeChild[]) => h('div', { class: 'stack' }, children)
export const emptyState = (icon: string, title: string, description: string, children: VNodeChild[] = []) =>
 h(EmptyState, { icon, title, description }, () => children)
export const message = (text: string, style = '') =>
 h('div', { class: ['message', style], role: 'status' }, text)
export const line = (className = 'line-mark') => h('span', { class: className, 'aria-hidden': 'true' })
export const pair = (label: string, value: string, className = 'summary-line') =>
 h('div', { class: className }, [h('span', label), h('b', value)])
export function validated(id: string, fields: readonly FormFieldSpec[], onValid: (values: FormValues) => void,
 options: { initialValues?: FormValues; compact?: boolean; fieldIds?: Record<string, string> } = {}, children: VNodeChild[] = []) {
 return h(ValidatedForm, { id, fields, onValid, ...options }, () => children)
}

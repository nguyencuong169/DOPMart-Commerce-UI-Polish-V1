import { describe, expect, it, vi } from 'vitest';
import { useFieldValidation } from '../src/composables/useFieldValidation';
import { authFieldError } from '../src/utils/authValidation';

describe('shared field validation',()=>{
 it('does not validate pristine input; blur, correction, submit and API errors follow a single state',async()=>{
  const values={email:'',name:''};
  const focus=vi.fn(),scrollIntoView=vi.fn();
  const form=useFieldValidation(['name','email'] as const,field=>values[field].trim()?'':'Required',()=>({focus,scrollIntoView} as unknown as HTMLElement));
  form.change('email');expect(form.errors.email).toBe('');
  expect(form.blur('email')).toBe(false);expect(form.errors.email).toBe('Required');
  values.email='a@b.test';form.change('email');expect(form.errors.email).toBe('');
  form.setServerError('email','Duplicate');form.blur('email');expect(form.errors.email).toBe('Duplicate');
  expect(await form.validateAll(['name','email'])).toBe(false);expect(focus).toHaveBeenCalledTimes(1);
  values.name='QA';form.change('name');expect(await form.validateAll(['name','email'])).toBe(false);
  values.email='new@b.test';form.change('email');expect(await form.validateAll(['name','email'])).toBe(true);
  form.reset();expect(form.errors).toEqual({name:'',email:''});
 });
 it('auth rules preserve the API limits and whitespace contract',()=>{
  expect(authFieldError('name',' ',true)).toContain('họ và tên');
  expect(authFieldError('contact','bad',true)).toContain('định dạng');
  expect(authFieldError('contact',' QA@EXAMPLE.TEST ',true)).toBe('');
  expect(authFieldError('password','abcdefghijk ',true)).toContain('còn thiếu 1');
  expect(authFieldError('password','abcdefghijkl',true)).toBe('');
  expect(authFieldError('password','x'.repeat(129),true)).toContain('128');
  expect(authFieldError('password','123456',false)).toBe('');
 });
});

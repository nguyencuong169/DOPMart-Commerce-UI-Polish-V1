import { BadRequestException } from '@nestjs/common';

type Fields = Record<string, string | null>;
/** An optional full baseline is accepted only for the exact editable fields.
 * Changes are derived from this baseline, not from a stale full-form overwrite. */
export function reviewedCustomerEdit<T extends Fields>(
  raw: unknown, desired: T, lengths: Record<keyof T, number>, nullable: readonly (keyof T)[] = [],
): { expected: T; changed: (keyof T)[] } {
  if(!raw || typeof raw!=='object' || Array.isArray(raw)) throw new BadRequestException('Invalid edit review');
  const input=raw as Record<string,unknown>, keys=Object.keys(desired) as (keyof T)[];
  if(Object.keys(input).length!==keys.length||keys.some(key=>!Object.prototype.hasOwnProperty.call(input,key)))
    throw new BadRequestException('Invalid edit review');
  const expected={} as T;
  for(const key of keys){
    const value=input[String(key)];
    if(nullable.includes(key)&&(value===null||value===''))expected[key]=null as T[keyof T];
    else if(typeof value==='string'&&value.length<=lengths[key])expected[key]=value as T[keyof T];
    else throw new BadRequestException('Invalid edit review');
  }
  return {expected,changed:keys.filter(key=>desired[key]!==expected[key])};
}

export type NutritionLabel = {
  basis: string;
  source: string;
  verifiedOn: string;
  energyKcal: string | null;
  sugarG: string | null;
  caffeineMg: string | null;
  ingredients: string | null;
  allergens: string | null;
};

function optionalText(input: unknown, max: number): string | null {
  if (input === null || input === undefined) return null;
  if (typeof input !== 'string' || input.length > max) throw Error('Nhãn có nội dung không hợp lệ hoặc quá dài.');
  return input.trim() || null;
}

// Store the declared label value, including explicit zero and limits such as <0,1.
function amount(input: unknown): string | null {
  const value = optionalText(input, 16);
  if (!value) return null;
  const normalized = value.replace(/\s/g, '').replace(',', '.');
  if (!/^<?\d{1,6}(?:\.\d{1,4})?$/.test(normalized))
    throw Error('Năng lượng, đường và caffeine phải là số không âm hoặc giới hạn dạng <0,1.');
  return normalized;
}

function vietnamDate(now: Date): string {
  const d=new Intl.DateTimeFormat('en',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get=(part: string)=>d.find(v=>v.type===part)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** A complete replacement for the label, not a partial merge. Null explicitly withdraws it. */
export function parseNutritionLabel(input: unknown, now = new Date()): NutritionLabel | null {
  if (input === null) return null;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Nhãn dinh dưỡng không hợp lệ.');
  const x=input as Record<string, unknown>;
  const basis=optionalText(x.basis,100), source=optionalText(x.source,240), verifiedOn=optionalText(x.verifiedOn,10);
  const utc=verifiedOn&&/^\d{4}-\d{2}-\d{2}$/.test(verifiedOn)?new Date(verifiedOn+'T00:00:00Z'):null;
  if(!basis||!source||!verifiedOn||!utc||!Number.isFinite(+utc)||utc.toISOString().slice(0,10)!==verifiedOn||verifiedOn<'1900-01-01'||verifiedOn>vietnamDate(now))
    throw Error('Cần khẩu phần, nguồn nhãn và ngày đối chiếu hợp lệ, không ở tương lai.');
  const fields={
    energyKcal:amount(x.energyKcal), sugarG:amount(x.sugarG), caffeineMg:amount(x.caffeineMg),
    ingredients:optionalText(x.ingredients,1600), allergens:optionalText(x.allergens,600),
  };
  if (!Object.values(fields).some(value=>value!==null)) throw Error('Nhập ít nhất một mục có trên nhãn; để trống mục chưa xác minh.');
  return {basis,source,verifiedOn,...fields};
}

/** Never expose staff evidence references or malformed direct DB data to customers. */
export function publicNutritionLabel(input: unknown): Omit<NutritionLabel,'source'> | null {
  try {
    const label=parseNutritionLabel(input);
    if(!label)return null;
    const {source:_source,...publicLabel}=label;
    return publicLabel;
  } catch { return null; }
}

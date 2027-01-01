export function assertDemoTarget(value: string | undefined, confirmLocalReset?: string) {
  if (!value) throw new Error('DATABASE_URL is required in apps/api/.env');
  let target: URL;
  let name: string;
  try {
    target = new URL(value);
    name = decodeURIComponent(target.pathname.slice(1));
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL connection URL.');
  }
  if (!['postgresql:', 'postgres:'].includes(target.protocol) ||
      !['localhost','127.0.0.1','[::1]'].includes(target.hostname))
    throw new Error('db:setup requires PostgreSQL on localhost or 127.0.0.1.');
  if ([...target.searchParams].some(([key, val]) => key !== 'schema' || val !== 'public'))
    throw new Error('db:setup accepts only ?schema=public after the database name.');
  if (confirmLocalReset && (confirmLocalReset !== 'dopmart' || name !== 'dopmart'))
    throw new Error('DOPMART_CONFIRM_LOCAL_RESET must match the explicit local target dopmart. Check DATABASE_URL or remove the confirmation.');
  if (name === 'dopmart') {
    if (confirmLocalReset !== name)
      throw new Error('Local dopmart is protected. Only if it contains test data, set DOPMART_CONFIRM_LOCAL_RESET=dopmart to erase its public schema.');
    return name;
  }
  if (name.length > 63 || (name !== "dopmart-local" && !/^dopmart_(?:test|demo|qa)(?:_[a-z0-9]+)*$/.test(name)))
    throw new Error('Use a local demo database name such as dopmart_demo.');
  return name;
}

/** A populated generic QA database is never a target for the experience campaign. */
export function assertExperienceTarget(value: string | undefined) {
  const name = assertDemoTarget(value);
  if (name !== 'dopmart-local' && !/^dopmart_(test|demo|qa)_experience$/.test(name))
    throw new Error('Chọn DB riêng dopmart_test_experience hoặc dopmart_demo_experience; không ghi đè DB đang dùng.');
  return name;
}

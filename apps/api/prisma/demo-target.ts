export function assertDemoTarget(value: string | undefined) {
  if (!value) throw new Error('DATABASE_URL is required in apps/api/.env');
  const target = new URL(value);
  const name = decodeURIComponent(target.pathname.slice(1));
  if (!['postgresql:', 'postgres:'].includes(target.protocol) ||
      !['localhost','127.0.0.1','[::1]'].includes(target.hostname) ||
      name.length > 63 || !/^dopmart_(?:test|demo|qa)(?:_[a-z0-9]+)*$/.test(name) ||
      [...target.searchParams].some(([key, val]) => key !== 'schema' || val !== 'public'))
    throw new Error('db:setup only resets a local demo DB, e.g. dopmart_demo (public schema). It never resets dopmart.');
  return name;
}

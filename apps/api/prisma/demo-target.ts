export function assertDemoTarget(value: string | undefined) {
  if (!value) throw new Error('DATABASE_URL is required in apps/api/.env');
  const target = new URL(value);
  const name = decodeURIComponent(target.pathname.slice(1));
  if (!['postgresql:', 'postgres:'].includes(target.protocol) ||
      !['localhost','127.0.0.1','[::1]'].includes(target.hostname) ||
      !/^[a-z0-9]+(?:_[a-z0-9]+)*_(?:test|demo|qa)(?:_[a-z0-9]+)*$/i.test(name) ||
      (target.searchParams.has('schema') && target.searchParams.get('schema') !== 'public') ||
      ['host','port','dbname','options'].some(key => target.searchParams.has(key)))
    throw new Error('db:setup requires an empty loopback PostgreSQL DB named e.g. dopmart_demo, using public schema.');
  return name;
}

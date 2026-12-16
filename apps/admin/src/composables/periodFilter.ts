export type PeriodKey = 'today' | 'week' | 'month';

const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;

export function isPeriodKey(value: unknown): value is PeriodKey {
  return value === 'today' || value === 'week' || value === 'month';
}

export function vietnamDayKey(date: Date) {
  return new Date(+date + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

export function vietnamPeriod(period: PeriodKey, now = new Date()) {
  const today = vietnamDayKey(now);
  const midnight = +new Date(today + 'T00:00:00+07:00');
  const chartStart = midnight - 6 * DAY_MS;
  const to = new Date(midnight + DAY_MS).toISOString();
  const from = new Date(
    period === 'today' ? midnight : period === 'week' ? chartStart : today.slice(0, 7) + '-01T00:00:00+07:00',
  ).toISOString();
  return {
    from, to, chartFrom: new Date(chartStart).toISOString(), chartTo: to,
    chartDays: Array.from({ length: 7 }, (_, i) => vietnamDayKey(new Date(chartStart + i * DAY_MS))),
  };
}

export function inPeriod(value: string | undefined, period: PeriodKey, now = new Date()) {
  const date = new Date(value ?? '');
  if (!Number.isFinite(+date) || date > now) return false;
  const { from, to } = vietnamPeriod(period, now);
  return date >= new Date(from) && date < new Date(to);
}

export function latestRequest() {
  let generation = 0;
  return () => {
    const mine = ++generation;
    return () => mine === generation;
  };
}

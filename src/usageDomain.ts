// Date strings are civil days in the source's calendar. Once a timestamp has been
// assigned to a day, adding a day must work equally for 23-, 24- and 25-hour days.
const usageSampleYear = () => demo();

namespace Usage {
  export type Period = 'today' | 'week' | 'month' | 'year' | 'custom';
  export interface Range {
    start: string;
    end: string;
  }

  const dayMs = 86400000;
  function isDay(day: unknown): day is string {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
    const time = Date.parse(day);
    return Number.isFinite(time) && new Date(time).toISOString().startsWith(day);
  }

  export function today(timeZone: string, now = new Date()): string {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = fmt.formatToParts(now);
    const field = (type: string) => parts.find((part) => part.type === type)!.value;
    return field('year') + '-' + field('month') + '-' + field('day');
  }

  export function shift(day: string, offset: number): string {
    return new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0, 10);
  }

  function length({ start, end }: Range): number {
    if (!isDay(start) || !isDay(end) || end < start) throw new RangeError('Invalid calendar range');
    return (Date.parse(end) - Date.parse(start)) / dayMs + 1;
  }

  export function range(period: Period, anchor: string, custom?: Range): Range {
    if (period === 'custom' && custom) {
      length(custom);
      return { ...custom };
    }
    if (!isDay(anchor)) throw new RangeError('Invalid calendar day');
    const start =
      period === 'year'
        ? anchor.slice(0, 4) + '-01-01'
        : period === 'month'
          ? anchor.slice(0, 7) + '-01'
          : period === 'week'
            ? shift(anchor, -6)
            : anchor;
    return { start, end: anchor };
  }

  // A comparison always spans exactly as many civil days as the selection.
  export function prior(selected: Range): Range {
    return { start: shift(selected.start, -length(selected)), end: shift(selected.start, -1) };
  }

  function sum(a: number, b: number) {
    const total = a + b;
    if (!Number.isSafeInteger(total)) throw new RangeError('Token count exceeds the safe integer range');
    return total;
  }

  function count(summaries: UsageSummary[], selected: Range) {
    const expected = length(selected);
    let total = 0,
      active = 0,
      reliable = true;
    let peak: UsageDay | null = null;
    let mix: TokenMix | null = [0, 0, 0];
    const days: UsageDay[] = [];
    const zones = new Set<string>();
    for (const summary of summaries) {
      for (const day of summary.days) {
        if (day.date < selected.start || day.date > selected.end) continue;
        if (summary.skipped || summary.uncertain) reliable = false;
        zones.add(summary.timeZone);
        days.push(day);
        if (!day.tokens) continue;
        active++;
        total = sum(total, day.tokens);
        if (!peak || day.tokens > peak.tokens || (day.tokens === peak.tokens && day.date < peak.date))
          peak = day;
        if (!day.mix) mix = null;
        else if (mix) for (let i = 0; i < 3; i++) mix[i] += day.mix[i];
      }
    }
    days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return {
      total,
      active,
      reported: days.length,
      expected,
      average: active ? total / active : 0,
      peak,
      mix: active ? mix : null,
      days,
      reliable: reliable && days.length === expected && zones.size === 1,
      zone: zones.values().next().value,
    };
  }

  export function metrics(summaries: UsageSummary[], selected: Range) {
    const { reliable, zone, ...current } = count(summaries, selected);
    const before = count(summaries, prior(selected));
    const previous = reliable && before.reliable && before.zone === zone ? before.total : null;
    const change = previous ? 100 * ((current.total - previous) / previous) : null;
    return { ...current, previous, change };
  }

  const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
  function only(value: unknown, fields: string[]): value is Record<string, unknown> {
    return (
      !!value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((key) => fields.includes(key))
    );
  }

  // Apply the same constraints at the IndexedDB boundary and before private
  // export. Never pass through arbitrary fields from an older or damaged record.
  export function valid(value: unknown): value is UsageSummary {
    if (
      !only(value, [
        'version',
        'year',
        'timeZone',
        'generatedAt',
        'days',
        'source',
        'coverage',
        'uncertain',
        'skipped',
      ])
    )
      return false;
    const { year, timeZone, generatedAt, days, source, coverage, skipped, uncertain } = value;
    if (
      value.version !== 1 ||
      !natural(year) ||
      year < 2026 ||
      year > 2099 ||
      typeof timeZone !== 'string' ||
      !/^[a-zA-Z][a-zA-Z0-9_+/-]{0,79}$/.test(timeZone) ||
      typeof generatedAt !== 'string' ||
      generatedAt.length !== 24 ||
      (source !== 'device' && source !== 'report' && source !== 'transfer') ||
      (coverage !== 'partial' && coverage !== 'unknown' && coverage !== 'complete') ||
      (skipped !== undefined && !natural(skipped)) ||
      (uncertain !== undefined && typeof uncertain !== 'boolean') ||
      !Array.isArray(days) ||
      !days.length ||
      days.length > 366
    )
      return false;
    let cutoff: string;
    try {
      const asOf = new Date(generatedAt);
      if (asOf.toISOString() !== generatedAt) return false;
      cutoff = today(timeZone, asOf);
    } catch {
      return false;
    }
    let total = 0,
      last = '';
    for (const entry of days) {
      if (!only(entry, ['date', 'tokens', 'mix'])) return false;
      const { date, tokens, mix } = entry;
      if (!isDay(date) || !date.startsWith(year + '-') || date <= last || date > cutoff || !natural(tokens))
        return false;
      last = date;
      total += tokens;
      if (!Number.isSafeInteger(total)) return false;
      if (
        mix != null &&
        (!Array.isArray(mix) ||
          mix.length !== 3 ||
          !mix.every(natural) ||
          mix[0] + mix[1] + mix[2] !== tokens)
      )
        return false;
    }
    // Only accept a claim of complete coverage for a contiguous year to date.
    const end = cutoff < year + '-12-31' ? cutoff : year + '-12-31';
    return coverage !== 'complete' || days.length === length({ start: year + '-01-01', end });
  }

  // A custom window spans at most 366 days. Check only adjacent years,
  // so two large counts too far apart to be added together stay usable.
  export function validHistory(history: UsageSummary[], now = new Date(Date.now())): boolean {
    if (!Array.isArray(history) || history.length > 2099 - 2026 + 1) return false;
    const byYear = new Map<number, UsageSummary>();
    const instant = now.toISOString();
    for (const summary of history) {
      // valid() already bounds each row to the generation day in its source
      // zone. A future generation timestamp must never bypass that bound.
      if (!valid(summary) || summary.generatedAt > instant || byYear.has(summary.year)) return false;
      byYear.set(summary.year, summary);
    }
    for (const { year, days } of history) {
      const older = byYear.get(year - 1)?.days;
      if (!older) continue;
      let total = older.reduce((n, d) => n + d.tokens, 0);
      if (Number.isSafeInteger(days.reduce((n, d) => n + d.tokens, total))) continue;
      let first = 0;
      for (const day of days) {
        const expired = Date.parse(day.date) - 366 * dayMs;
        while (first < older.length && Date.parse(older[first].date) <= expired)
          total -= older[first++].tokens;
        total += day.tokens;
        if (!Number.isSafeInteger(total)) return false;
      }
    }
    return true;
  }

  export function needsConfirmation(old: UsageSummary | undefined, next: UsageSummary): boolean {
    if (!old || old.year !== next.year) return false;
    if (
      old.source !== next.source ||
      old.timeZone !== next.timeZone ||
      old.generatedAt > next.generatedAt ||
      (old.coverage === 'complete' && next.coverage !== 'complete') ||
      (!old.uncertain && next.uncertain) ||
      (next.skipped ?? 0) > (old.skipped ?? 0)
    )
      return true;
    const byDate = new Map(next.days.map((day) => [day.date, day]));
    return old.days.some((day) => {
      const incoming = byDate.get(day.date);
      return !incoming || incoming.tokens < day.tokens || (!!day.mix && !incoming.mix);
    });
  }

  export function exportJSON(summary: UsageSummary): string {
    if (!valid(summary)) throw new Error('Invalid usage summary');
    const { year, timeZone, generatedAt, coverage, days } = summary;
    return JSON.stringify({
      kind: 'keykin.usage',
      version: 1,
      year,
      timeZone,
      generatedAt,
      coverage: summary.uncertain || summary.skipped ? 'partial' : coverage,
      dailyUsageBuckets: days.map(({ date, tokens }) => ({ startDate: date, tokens })),
    });
  }

  // Split each fictional month deterministically. Preserve the Studio's exact
  // monthly totals and positive day counts. Never apply this to a real import.
  export function demo(): UsageSummary {
    const sample = usageSampleYear();
    const days: UsageDay[] = [];
    const roll = random(2721);
    sample.months.forEach((month, i) => {
      if (!month) return;
      const weights = Array.from({ length: month.days }, (_, d) => {
        const weekend = [0, 6].includes(new Date(Date.UTC(2026, i, d + 1)).getUTCDay());
        return (0.08 + roll()) * (weekend ? 0.56 : 1);
      });
      const threshold = [...weights].sort((a, b) => b - a)[month.active - 1];
      const active = weights.map((w) => (w >= threshold ? w : 0));
      const sumWeights = active.reduce((a, b) => a + b, 0);
      let cumulative = 0,
        used = 0;
      active.forEach((weight, d) => {
        cumulative += weight;
        const tokens = Math.round((month.total * cumulative) / sumWeights) - used;
        used += tokens;
        const input = Math.round(tokens * (0.24 + roll() * 0.28));
        const cached = Math.round(tokens * (0.18 + roll() * 0.24));
        days.push({ date: date(i + 1, d + 1), tokens, mix: [input, cached, tokens - input - cached] });
      });
    });
    return {
      version: 1,
      year: 2026,
      timeZone: 'UTC',
      source: 'report',
      generatedAt: sample.end + 'T23:59:59.000Z',
      coverage: 'complete',
      days,
    };
  }
}

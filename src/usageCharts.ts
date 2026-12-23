// Charts consume calendar aggregates. No event, file or response identifiers enter the DOM.
namespace UsageCharts {
  type Series = ReturnType<typeof Usage.metrics>;
  type Column = { start: string; end: string; total: number | null };
  const label = (day: string) => short(Number(day.slice(5, 7)) - 1) + ' ' + Number(day.slice(8));
  export function span(range: Usage.Range) {
    if (range.start === range.end) return fullDate(range.end);
    return (
      (range.start.slice(0, 4) === range.end.slice(0, 4) ? label(range.start) : fullDate(range.start)) +
      ' – ' +
      fullDate(range.end)
    );
  }
  function piece(text: string) {
    const el = document.createElement('span');
    el.textContent = text;
    return el;
  }
  function point(c: Column) {
    return span(c) + ' · ' + (c.total == null ? 'No record' : num(c.total) + ' tokens');
  }
  function columns(m: Series, r: Usage.Range) {
    const result: Column[] = [];
    const entries = new Map(m.days.map((d) => [d.date, d.tokens]));
    for (let d = r.start; d <= r.end;) {
      let end = d;
      if (m.expected > 84) end = d.slice(0, 8) + countDays(+d.slice(5, 7), +d.slice(0, 4));
      else if (m.expected > 35) end = Usage.shift(d, 6);
      if (end > r.end) end = r.end;
      let total: number | null = null;
      for (let key = d; key <= end; key = Usage.shift(key, 1)) {
        const n = entries.get(key);
        if (n !== undefined) total = (total ?? 0) + n;
      }
      result.push({ start: d, end, total });
      d = Usage.shift(end, 1);
    }
    return result;
  }
  // A single tab stop per chart. Arrow keys and touch provide the same readout as hover.
  function wire(root: HTMLElement, index: number, skip: number) {
    const keys = Array.from(root.querySelectorAll<HTMLButtonElement>('button:enabled'));
    if (!keys.length) return;
    keys[index].tabIndex = 0;
    root.onkeydown = (e) => {
      const i = keys.indexOf(e.target as HTMLButtonElement);
      const delta = (
        {
          ArrowLeft: -skip,
          ArrowRight: skip,
          ArrowUp: -1,
          ArrowDown: 1,
          Home: -i,
          End: keys.length - i - 1,
        } as Record<string, number>
      )[e.key];
      if (delta == null || i === -1) return;
      e.preventDefault();
      const target = keys[Math.max(0, Math.min(keys.length - 1, i + delta))];
      keys[index].tabIndex = -1;
      index = keys.indexOf(target);
      target.tabIndex = 0;
      target.focus();
    };
  }
  export function plot(m: Series, r: Usage.Range) {
    const data = columns(m, r);
    const bars = $('usageBars'),
      ticks = $('usageTicks'),
      axes = $('usageAxes');
    bars.replaceChildren();
    ticks.replaceChildren();
    axes.replaceChildren();
    const peak = Math.max(...data.map((d) => d.total ?? 0));
    const unit = 10 ** Math.floor(Math.log10(Math.max(1, peak / 4)));
    const step = Math.max(1, Math.ceil(peak / 4 / unit) * unit);
    for (let i = 4; i >= 0; i--) axes.append(piece(brief(i * step)));
    const best = data.findIndex((d) => d.total === peak);
    const initial = best < 0 ? 0 : best;
    const heading = m.expected > 84 ? 'Monthly' : m.expected > 35 ? 'Weekly' : 'Daily';
    say('usageChartTitle', heading + ' tokens');
    say('usageRange', span(r));
    $('usageNone').hidden = m.reported !== 0;
    const highlight = (i: number) => {
      bars.querySelector('[data-highlight]')?.removeAttribute('data-highlight');
      bars.children[i].setAttribute('data-highlight', '');
      say('usagePoint', (i === best && peak ? 'Peak · ' : '') + point(data[i]));
    };
    const tickStep = Math.max(1, Math.ceil(data.length / 8));
    data.forEach((d, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.ariaLabel = point(d);
      if (d.total == null) b.className = 'absent';
      else if (!d.total) b.className = 'zero';
      b.style.setProperty('--height', String(((d.total ?? 0) / (4 * step)) * 100) + '%');
      b.append(document.createElement('i'));
      b.onfocus = b.onpointerenter = b.onclick = () => highlight(i);
      bars.append(b);
      const day = Number(d.start.slice(-2));
      const text =
        heading === 'Monthly'
          ? short(Number(d.start.slice(5, 7)) - 1)
          : heading === 'Weekly'
            ? label(d.start)
            : String(day);
      ticks.append(piece(i % tickStep === 0 || data.length <= 12 ? text : ''));
    });
    highlight(initial);
    wire(bars, initial, 1);
  }
  export function details(m: Series, r: Usage.Range) {
    const change =
      m.change === null
        ? ''
        : (m.change >= 0 ? '↑ ' : '↓ ') +
          Math.abs(m.change).toLocaleString('en-US', { maximumFractionDigits: 1 }) +
          '%';
    say(
      'usageDelta',
      change ? change + ' vs prior period' : m.reported + ' of ' + m.expected + ' days reported',
    );
    say('usageSpan', span(r));
    const stats = $('usageNumbers');
    stats.replaceChildren();
    for (const [title, value] of [
      ['Total tokens', m.reported ? num(m.total) : '—'],
      ['Active days', m.reported ? num(m.active) : '—'],
      ['Avg. per active day', m.active ? num(Math.round(m.average)) : '—'],
      ['Peak day', m.peak ? label(m.peak.date) : '—'],
    ]) {
      const stat = piece(title),
        n = document.createElement('b');
      n.textContent = value;
      stat.append(n);
      stats.append(stat);
    }
    say(
      'usageCompare',
      m.reported +
        ' of ' +
        m.expected +
        ' days reported. ' +
        (m.previous === null
          ? 'A comparison needs two equally long periods with reliable daily records.'
          : num(m.previous) + ' tokens in the prior period (' + span(Usage.prior(r)) + ').'),
    );
    const mix = $('usageMix');
    mix.replaceChildren();
    mix.hidden = !m.mix;
    if (m.mix) {
      const line = document.createElement('div');
      mix.append(line);
      m.mix.forEach((n, i) => {
        const fraction = (n / m.total) * 100;
        const key = piece(['Uncached input', 'Cached input', 'Output'][i] + ' · ' + num(n));
        const part = piece('');
        part.style.width = fraction + '%';
        line.append(part);
        mix.append(key);
      });
    }
    const rows = $('usageRows');
    rows.replaceChildren();
    const fill = () => {
      if (!$('usageTable').open || rows.childElementCount) return;
      const values = new Map(m.days.map((d) => [d.date, d.tokens]));
      for (let d = r.end; d >= r.start; d = Usage.shift(d, -1)) {
        const row = rows.insertRow();
        row.insertCell().textContent = fullDate(d);
        row.insertCell().textContent = values.has(d) ? num(values.get(d)!) : 'No record';
      }
    };
    $('usageTable').ontoggle = fill;
    fill();
  }

  export function calendar(summary: UsageSummary, through: string, select: (day: string) => void) {
    const map = $('usageMap');
    map.replaceChildren();
    const start = summary.year + '-01-01',
      end = summary.year + '-12-31';
    const offset = (new Date(start).getUTCDay() + 6) % 7;
    const days = new Map(summary.days.map((d) => [d.date, d.tokens]));
    const top = Math.max(1, ...days.values());
    const active = summary.days.filter((d) => d.tokens > 0).length;
    say('usageHistoryHeading', 'Activity in ' + summary.year);
    say('usageActive', active + ' active day' + (active === 1 ? '' : 's'));
    const weeks = Math.ceil((offset + (Date.parse(end) - Date.parse(start)) / 86400000 + 1) / 7);
    map.style.setProperty('--weeks', String(weeks));
    const place = (el: HTMLElement, x: number, y: number) => {
      el.style.gridColumn = String(x);
      el.style.gridRow = String(y);
      map.append(el);
    };
    for (const [i, day] of ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].entries())
      if (day) place(piece(day), 1, i + 2);
    const fragment = new Map<string, HTMLButtonElement>();
    for (let i = offset, day = start; day <= end; i++, day = Usage.shift(day, 1)) {
      const x = 2 + Math.floor(i / 7);
      if (day.endsWith('-01')) place(piece(short(+day.slice(5, 7) - 1)), x, 1);
      const n = days.get(day);
      const block = document.createElement('button');
      block.type = 'button';
      block.tabIndex = -1;
      block.disabled = day > through;
      block.dataset.shade = block.disabled
        ? 'future'
        : n === undefined
          ? 'unknown'
          : String(n === 0 ? 0 : Math.min(4, Math.ceil(Math.sqrt(n / top) * 4)));
      block.ariaLabel = block.disabled
        ? fullDate(day) + ' · Future'
        : point({ start: day, end: day, total: n ?? null });
      const inspect = () => say('usageMapHint', block.ariaLabel!);
      block.onpointerenter = block.onfocus = inspect;
      block.onclick = () => {
        inspect();
        select(day);
      };
      place(block, x, (i % 7) + 2);
      if (!block.disabled) fragment.set(day, block);
    }
    const last = summary.days.at(-1)!;
    const focus = fragment.get(last.date);
    const idx = focus ? Array.from(fragment.keys()).indexOf(last.date) : 0;
    wire(map, idx, 7);
    say('usageMapHint', 'Select a day to explore its tokens.');

    const scroll = $('usageMapScroll');
    scroll.scrollLeft = focus ? focus.offsetLeft - scroll.clientWidth * 0.75 : 0;
  }
}

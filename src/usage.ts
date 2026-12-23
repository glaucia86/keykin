// Usage is an independent view. Only "My recap" hands a UTC snapshot to the Studio.
const usageDesk = (() => {
  const entryHash = location.hash;
  const canResume = !entryHash && !location.search;
  let deferHistory =
    new URLSearchParams(entryHash.slice(1)).has('kin') || new URLSearchParams(location.search).has('kin');
  const demoData = Usage.demo();
  const history = new Map<number, UsageSummary>();
  type Input = { summary: UsageSummary; recap?: UsageData; handle: FileSystemDirectoryHandle | null };
  let active: Input | undefined, pending: Input | undefined;
  let saved = false,
    saving = false,
    version = 0;
  let storageError = false;
  let ready: Promise<void>;
  let year = 2026,
    month = 12,
    level = 0;
  let period: Usage.Period = 'month',
    custom: Usage.Range | undefined;
  let motion = 0;
  const desk = () => $('usageDesk');
  const sample = () => !history.size;
  const current = () => history.get(year) ?? demoData;
  const source = (data: UsageSummary) =>
    data.source === 'device'
      ? 'Local estimate'
      : data.source === 'transfer'
        ? 'Private summary'
        : 'Daily report';
  const owner = () => (sample() ? crew[0] : (latestEdition()?.kin ?? crew[0]));
  const today = (data: UsageSummary) =>
    data === demoData ? '2026-12-31' : Usage.today(data.timeZone, new Date(Date.now()));
  const reportDate = (data: UsageSummary) => Usage.today(data.timeZone, new Date(data.generatedAt));
  const series = () => (sample() ? [demoData] : Array.from(history.values()));
  function notice(message = '') {
    say('usageNotice', message);
    $('usageNotice').hidden = !message;
  }
  function dateKey() {
    const last = date(month, countDays(month, year), year);
    return last < today(current()) ? last : today(current());
  }
  function selectMonth(day: string) {
    year = Number(day.slice(0, 4));
    month = Number(day.slice(5, 7));
    period = 'month';
    custom = undefined;
    $('usageDates').hidden = true;
    $('usageCustom').setAttribute('aria-expanded', 'false');
    level = 0;
  }

  function fillPicker() {
    const menu = $('usageMonth');
    menu.replaceChildren();
    const choices = series().sort((a, b) => a.year - b.year);
    for (const data of choices) {
      const cutoff = today(data);
      for (let m = 1; m <= 12; m++) {
        const start = date(m, 1, data.year);
        if (start > cutoff) break;
        menu.add(new Option(dateNames[m - 1] + ' ' + data.year, start));
      }
    }
    menu.value = date(month, 1, year);
    say('usageDate', menu.selectedOptions[0]?.text ?? String(year));
    $('usagePrev').disabled = menu.selectedIndex <= 0;
    $('usageNext').disabled = menu.selectedIndex >= menu.options.length - 1;
    const last = choices.at(-1)!;
    for (const input of [$('usageFrom'), $('usageTo')]) {
      input.min = choices[0].year + '-01-01';
      input.max = today(last) < last.year + '-12-31' ? today(last) : last.year + '-12-31';
    }
  }

  // The existing stage sleeps while a modal is open. Only explicit actions animate this canvas.
  function pose(move = 0, hello = false) {
    cancelAnimationFrame(motion);
    const toy = $('usageToy');
    if (!desk().open || document.hidden || !graphicsReady()) {
      toy.hidden = true;
      return;
    }
    const ctx = canvasContext(toy);
    const start = performance.now(),
      duration = move ? moveDuration(month, move) : 1.84;
    const render = (now: number) => {
      if (!desk().open || document.hidden || document.querySelector('dialog[open]:not(#usageDesk)')) return;
      const t = reduceMotion.matches ? 0.42 : (now - start) / 1000;
      const playing = !!(move || hello) && t < duration;
      const options: KinViewOptions = playing
        ? move
          ? sampleMove(month, move, t)
          : { t, act: 'hello', actAge: t, live: true }
        : { t: 1.2, yaw: -0.15, pitch: 0.04, launch: true };
      try {
        const image = kinView(owner(), { ...options, w: toy.width, h: toy.height });
        ctx.clearRect(0, 0, toy.width, toy.height);
        ctx.drawImage(image, 0, 0);
        toy.hidden = false;
        if (playing && !reduceMotion.matches) motion = requestAnimationFrame(render);
      } catch {
        toy.hidden = true;
      }
    };
    render(start);
  }

  function moves() {
    const stats = Usage.metrics([current()], Usage.range('month', dateKey()));
    const unlocked = sample()
      ? moveMilestones.filter((n) => stats.active >= n).length
      : unlockedMoves(year, month);
    if (!level || level > unlocked) level = unlocked;
    const name = owner().name;
    say('usageName', name);
    $('usagePet').ariaLabel = 'Say hello to ' + name;
    say('usageMoveMonth', dateNames[month - 1] + ' moves');
    say('usageMoveCount', unlocked + ' / 5');
    say(
      'usageEarn',
      unlocked === 5
        ? 'All five moves unlocked'
        : moveMilestones[unlocked] + ' active days unlock ' + moveTitle(month, unlocked + 1),
    );
    const keys = $('usageMoves');
    keys.replaceChildren();
    moveMilestones.forEach((n, i) => {
      const key = document.createElement('button');
      const title = moveTitle(month, i + 1);
      key.disabled = i >= unlocked;
      key.title = title + ' · ' + n + ' active ' + (n === 1 ? 'day' : 'days');
      key.ariaLabel = key.title;
      key.setAttribute('aria-pressed', String(level === i + 1));
      if (key.disabled) key.append($('usageSettings').querySelector('svg')!.cloneNode(true));
      else key.textContent = zero(i + 1);
      key.onclick = () => {
        level = i + 1;
        moves();
        ($('usageMoves').children[i] as HTMLElement).focus({ preventScroll: true });
        pose(level);
      };
      keys.append(key);
    });
    $('usageDance').disabled = !level || noGpu;
    $('usageDance').querySelector('span')!.textContent = noGpu
      ? '3D unavailable'
      : level
        ? moveTitle(month, level)
        : 'No moves yet';
    $('usageAR').hidden = sample() || !level || noGpu || location.protocol === 'file:';
    $('usageShelf').hidden = sample();
  }

  function redrawPlot() {
    const anchor = dateKey(),
      data = current();
    const all = series();
    const currentMonth = anchor === today(data);
    const ranges = Array.from($('usagePeriods').querySelectorAll('button'));
    const labels = [
      currentMonth ? 'Today' : dayText(anchor),
      'Last 7 days',
      currentMonth ? 'This month' : dateNames[month - 1],
      currentMonth ? 'This year' : year + ' to date',
    ];
    for (const [i, b] of ranges.entries()) {
      const p = b.dataset.period as Usage.Period;
      b.setAttribute('aria-pressed', String(p === period));
      const r = Usage.range(p, anchor);
      const m = Usage.metrics(all, r);
      const total = m.reported ? num(m.total) + ' tokens' : 'No record';
      b.querySelector('span')!.textContent = labels[i];
      b.querySelector('b')!.textContent = m.reported ? brief(m.total) : '—';
      b.ariaLabel = labels[i] + ', ' + total;
      b.title = total + ' · ' + UsageCharts.span(r);
    }
    const selected = Usage.range(period, anchor, custom);
    const stats = Usage.metrics(all, selected);
    $('usageCustom').classList.toggle('selected', period === 'custom');
    if ($('usageDates').hidden) {
      $('usageFrom').value = selected.start;
      $('usageTo').value = selected.end;
    }
    UsageCharts.plot(stats, selected);
    UsageCharts.details(stats, selected);
    say(
      'usageInsight',
      stats.peak ? owner().name + ' spotted your peak on ' + fullDate(stats.peak.date) + '.' : '',
    );
  }
  function showRange(range: Usage.Range) {
    if (history.has(+range.end.slice(0, 4)) && range.end.slice(0, 7) !== dateKey().slice(0, 7)) {
      selectMonth(range.end);
      paint();
    }
    custom = range;
    period = 'custom';
    $('usageDates').hidden = true;
    $('usageCustom').setAttribute('aria-expanded', 'false');
    redrawPlot();
  }
  function paint() {
    const data = current();
    const demo = sample();
    if (demo) {
      say('usageReason', '');
      say('usageFileInfo', '');
      say('usageFeedback', '');
    }
    const scan = active?.summary === data && active.handle;
    $('usageImport').hidden = !!scan;
    $('usageRefresh').hidden = !scan;
    const last = data.days.at(-1)!.date;
    say('usageBadge', demo ? 'Sample data' : source(data));
    say(
      'usageStatus',
      demo
        ? 'Fictional activity · Sample year 2026'
        : source(data) + ' · ' + data.timeZone + ' · ' + (saved ? 'Saved on this device' : 'This tab only'),
    );
    say(
      'usageSource',
      demo
        ? 'Import your Codex data to see your own activity.'
        : 'Summary from ' +
            fullDate(reportDate(data)) +
            ' · Last reported ' +
            fullDate(last) +
            (data.skipped ? ' · ' + num(data.skipped) + ' skipped files' : '') +
            (data.uncertain ? ' · Some records are uncertain' : ''),
    );
    notice(
      !demo && (data.uncertain || data.skipped)
        ? 'Some records could not be verified. Totals may be incomplete.'
        : !demo && last < today(data)
          ? 'Last reported ' + fullDate(last) + '. Missing days have no recorded total.'
          : '',
    );
    fillPicker();
    redrawPlot();
    UsageCharts.calendar(data, today(data), (day) => {
      showRange({ start: day, end: day });
      $('usageChartTitle').scrollIntoView({ block: 'center' });
    });
    pose();
    moves();
  }

  function show() {
    for (const data of history.values()) register(data);
    if (!desk().open) {
      openDialog(desk());
      desk().scrollTop = 0;
    }
    paint();
  }
  function register(summary: UsageSummary) {
    const counts = new Array<number>(12).fill(0);
    for (const day of summary.days) if (day.tokens) counts[Number(day.date.slice(5, 7)) - 1]++;
    counts.forEach((n, i) => {
      if (n) earnMoves(summary.year, i + 1, n);
    });
  }
  function ask(title: string, message: string, confirm: string) {
    const q = $('usageConfirm');
    q.returnValue = '';
    say('usageQuestion', title);
    say('usageReason', message);
    say('usageYes', confirm);
    openDialog(q);
    return new Promise<boolean>((resolve) => {
      q.addEventListener('close', () => resolve(q.returnValue === 'yes'), { once: true });
    });
  }
  function fromRecap(summary: UsageSummary, recap: UsageData, handle: FileSystemDirectoryHandle | null) {
    // Ordinary Studio imports remain tab-only until the owner opens My usage.
    pending = { summary, recap, handle };
  }
  function clearRecap() {
    pending = undefined;
    if (active?.recap === D) {
      if (!saved) history.delete(active.summary.year);
      active = undefined;
      if (!history.has(year)) {
        selectMonth(series().at(-1)!.days.at(-1)!.date);
        paint();
      }
    }
  }
  async function accept(
    summary: UsageSummary,
    recap?: UsageData,
    handle: FileSystemDirectoryHandle | null = null,
  ) {
    const request = version;
    await ready;
    if (request !== version || saving) return;
    const updated = new Map(history);
    updated.set(summary.year, summary);
    if (!Usage.validHistory([...updated.values()])) {
      show();
      notice('This summary could not be verified. Nothing changed.');
      return;
    }
    const old = history.get(summary.year);
    const risky = Usage.needsConfirmation(old, summary);
    if (old && risky) {
      const replace = await ask(
        'Replace ' + summary.year + '?',
        'The new summary may cover fewer days, contain lower counts, or come from another source. It has ' +
          summary.days.length +
          ' daily records. Your current summary has ' +
          old.days.length +
          '. Earned moves stay in your collection.',
        'Replace year',
      );
      if (!replace || request !== version) return;
    }
    if (saved) {
      saving = true;
      try {
        await UsageStore.save([summary], risky);
      } catch {
        show();
        notice('Could not save the update. Your last summary is still available.');
        return;
      } finally {
        saving = false;
      }
    }
    if (request !== version) return;
    history.set(summary.year, summary);
    active = { summary, recap, handle };
    pending = undefined;
    selectMonth(summary.days.at(-1)!.date);
    show();
  }

  async function open() {
    if (deferHistory) {
      deferHistory = false;
      ready = ready.then(() => load(true));
    }
    await ready;
    if (pending) {
      const input = pending;
      pending = undefined;
      await accept(input.summary, input.recap, input.handle);
      if (desk().open) return;
    }
    if (!history.has(year)) selectMonth(series().at(-1)!.days.at(-1)!.date);
    show();
  }
  function manage() {
    const data = current();
    $('usagePrivate').hidden = sample() && !storageError;
    $('usageSave').checked = saved;
    $('usageSave').disabled = saving || sample();
    $('usageExport').disabled = sample();
    say(
      'usageAbout',
      sample()
        ? 'Explore the sample or import your own activity.'
        : 'Session logs stay on this device. Daily totals are estimates. A summary can omit activity on other devices or in the cloud.',
    );
    say('usageFeedback', storageError ? 'Saved usage could not be restored. Check browser storage.' : '');
    say(
      'usageFileInfo',
      'Private, unencrypted JSON for ' +
        data.year +
        '. Includes dates, totals, time zone, coverage and generation time. Open on your phone via Import data.',
    );
    openDialog($('usagePrivacy'));
  }
  async function setSaving(on: boolean, eraseAll = false) {
    if (saving) return;
    const toggle = $('usageSave');
    if (!on) toggle.checked = saved;
    if (
      !on &&
      !(await ask(
        eraseAll ? 'Erase all usage?' : 'Stop saving usage?',
        eraseAll
          ? 'Delete all years of usage from this browser. Your separate recap, moves and exported files will remain.'
          : 'Delete saved totals for every year. This tab keeps its copy until closed.',
        'Delete',
      ))
    )
      return;
    saving = true;
    toggle.disabled = true;
    const request = ++version;
    try {
      if (on) await UsageStore.save(series());
      else if (saved || storageError) await UsageStore.erase();
      if (request !== version) return;
      saved = on;
      storageError = false;
      if (eraseAll) {
        history.clear();
        active = pending = undefined;
        selectMonth(demoData.days.at(-1)!.date);
        $('usagePrivacy').close();
      }
      paint();
      say('usageFeedback', on ? 'Usage saved on this device.' : 'Saved usage deleted.');
      if (eraseAll) notice('Usage erased. You are viewing sample data.');
    } catch {
      say('usageFeedback', 'Storage unavailable. Check browser permissions and available space.');
    } finally {
      saving = false;
      toggle.checked = saved;
      toggle.disabled = sample();
    }
  }
  async function load(initial = false) {
    // A private, unsaved tab must never inherit another tab's consent.
    if (!initial && !saved) {
      if (history.size && desk().open)
        notice('Saved usage changed in another tab. This copy stays private to this tab.');
      return;
    }
    const request = ++version;
    try {
      const items = await UsageStore.load();
      if (request !== version || pageLife.signal.aborted) return;

      history.clear();
      active = undefined;
      if (!initial) pending = undefined;
      saved = items.length > 0;
      for (const data of items) history.set(data.year, data);
      const last = items.at(-1) ?? demoData;
      selectMonth(last.days.at(-1)!.date);
      if (!initial) {
        if ($('setup').classList.contains('usageImport')) {
          $('setup').close();
          endRead();
        }
        $('usageConfirm').close();
        $('usagePrivacy').close();
        if (desk().open || !items.length) paint();
      }
    } catch {
      storageError = true;
    }
  }
  function leave() {
    desk().close();
    if (location.hash === '#usage')
      try {
        window.history.replaceState(null, '', location.pathname + location.search);
      } catch {}
  }
  function goRecap() {
    const data = current();
    leave();
    if (sample()) {
      if (D.kind !== 'demo') replaceData(demo());
      else {
        showDesk();
        sync();
      }
      return;
    }
    if (active?.summary === data && active.recap && active.recap !== D) {
      presentRecap(active.recap, active.handle);
    } else if (!active?.recap || active.summary !== data) {
      // A transfer preserves local calendar dates, and cannot reconstruct UTC instants.
      openSetup();
      $('importYear').value = String(data.year);
      $('importYear').dispatchEvent(new Event('change'));
      say(
        'importError',
        'A daily summary cannot recover session times. Choose your sessions or paste UTC totals for a ' +
          data.year +
          ' recap.',
      );
    } else {
      showDesk();
      sync();
    }
  }
  function setup(identity: Promise<void>) {
    const { signal } = pageLife;
    // A visitor can play with a public Kin without opening the owner's usage database.
    ready = deferHistory
      ? identity
      : identity.then(async () => {
          await load(true);
          if (
            !signal.aborted &&
            !document.querySelector('dialog[open]') &&
            !pocketVisitor() &&
            (entryHash === '#usage' || (canResume && landing() && saved))
          )
            show();
        });
    function pocketVisitor() {
      return pocket() && D.kind === 'pocket' && !D.editionId;
    }
    signal.addEventListener(
      'abort',
      UsageStore.watch(() => void load()),
      { once: true },
    );
    window.addEventListener(
      'hashchange',
      () => {
        if (location.hash === '#usage' && !document.querySelector('dialog[open]')) void open();
      },
      { signal },
    );
    document.querySelectorAll<HTMLButtonElement>('[data-open-usage]').forEach(
      (button) =>
        (button.onclick = () => {
          button.closest('dialog')?.close();
          void open();
        }),
    );
    desk().onclose = () => {
      cancelAnimationFrame(motion);
      changed = true;
    };
    desk().addEventListener('cancel', (e) => {
      e.preventDefault();
      leave();
    });
    $('usageHome').onclick = () => {
      leave();
      showHome();
    };
    $('usageKin').onclick = () => {
      leave();
      if (isSample) replaceData({ kind: 'pocket', pocket: owner() });
      else {
        showDesk();
        sync();
      }
    };
    $('usageRecap').onclick = goRecap;
    $('usageTop').onclick = () => (desk().scrollTop = 0);
    $('usageSettings').onclick = $('usageManage').onclick = manage;
    $('usageNo').onclick = () => $('usageConfirm').close();
    $('usageYes').onclick = () => $('usageConfirm').close('yes');
    $('usageSave').onchange = () => void setSaving($('usageSave').checked);
    $('usageErase').onclick = () => void setSaving(false, true);
    $('usageExport').onclick = () => {
      if (sample()) return;
      const data = current();
      download(
        new Blob([Usage.exportJSON(data)], { type: 'application/json' }),
        'keykin-usage-' + data.year + '.json',
      );
    };
    $('usageImport').onclick = $('usageChange').onclick = () => {
      $('usagePrivacy').close();
      usageImportMode(true);
      openSetup();
    };
    $('usageRefresh').onclick = () => {
      if (active?.handle) void refreshUsage(active.handle, active.summary.year);
    };
    $('usageShelf').onclick = () => openCollection(year, month);
    $('usagePet').onclick = () => pose(0, true);
    $('usageDance').onclick = () => pose(level);
    $('usageAR').onclick = () => playMoveInAR(owner(), year, month, level);
    $('usageMonth').onchange = () => {
      selectMonth($('usageMonth').value);
      paint();
    };
    function step(n: number) {
      $('usageMonth').selectedIndex += n;
      $('usageMonth').dispatchEvent(new Event('change'));
    }
    $('usagePrev').onclick = () => step(-1);
    $('usageNext').onclick = () => step(1);
    for (const button of $('usagePeriods').querySelectorAll<HTMLButtonElement>('button')) {
      button.onclick = () => {
        period = button.dataset.period as Usage.Period;
        $('usageDates').hidden = true;
        $('usageCustom').setAttribute('aria-expanded', 'false');
        redrawPlot();
      };
    }
    $('usageCustom').onclick = () => {
      const form = $('usageDates');
      form.hidden = !form.hidden;
      $('usageCustom').setAttribute('aria-expanded', String(!form.hidden));
      if (!form.hidden) $('usageFrom').focus();
    };
    $('usageDates').onsubmit = (e) => {
      e.preventDefault();
      const from = $('usageFrom'),
        to = $('usageTo');
      if (from.value > to.value || Usage.shift(from.value, 365) < to.value) {
        to.setCustomValidity('Choose up to 366 days, with the end on or after the start.');
        to.reportValidity();
        return;
      }
      showRange({ start: from.value, end: to.value });
    };
    $('usageDates').oninput = () => $('usageTo').setCustomValidity('');
    document.addEventListener(
      'visibilitychange',
      () => {
        if (desk().open && !document.hidden && !$('usagePrivacy').open) paint();
      },
      { signal },
    );
    signal.addEventListener('abort', () => cancelAnimationFrame(motion), { once: true });
  }
  function collectionChanged() {
    pending = undefined;
    if (active) active = { summary: active.summary, handle: null };
    if (desk().open) paint();
  }
  return { setup, accept, fromRecap, clearRecap, collectionChanged, leave };
})();

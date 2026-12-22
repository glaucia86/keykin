interface TwinContext {
  first: Kin;
  src: Snapshot | { pocket: Kin };
  personal: boolean;
  period: Pick<Snapshot, 'start' | 'cutoff' | 'range'>;
}
let fetchingDuo: AbortController | null = null;
let liveReport: PublicActivity | null = null;
let twinContext: TwinContext | null = null;
function publicPeriod(year = 2026) {
  const cutoff = new Date(Math.max(Date.UTC(year, 0, 1), Math.min(Date.now(), Date.UTC(year, 11, 31))))
    .toISOString()
    .slice(0, 10);
  return { start: year + '-01-01', cutoff, range: 'Jan 1 – ' + fullDate(cutoff) };
}
function openTwin() {
  if (!graphicsReady()) return;
  say('duoTitle', 'Meet your teammate.');
  const personal = !isSample && !pocket(),
    active = personal || pocket();
  const src = active ? s : { pocket: kin() };
  twinContext = {
    first: active ? traits(s, light) : kin(),
    src,
    personal,
    period: active ? s : publicPeriod(),
  };
  const { period, first } = twinContext;
  say(
    'duoDescription',
    (active ? 'Pair ' + first.name : 'Try a duo with ' + first.name + ', a sample Keykin') +
      ' and a character shaped by your public GitHub activity. ' +
      period.range +
      '.',
  );
  $('reveal').hidden = true;
  $('duoDescription').hidden = false;
  $('lookup').hidden = false;
  $('includeLogin').checked = false;
  $('includeActivity').checked = true;
  $('login').value = gh?.handle || '';
  say('duoStatus', '');
  $('testDuo').disabled = false;
  $('countPublic').disabled = false;
  if (!$('twins').open) openDialog($('twins'));
  $('twins').scrollTop = 0;
  if (gh?.activity) {
    $('includeLogin').checked = gh.identity;
    showDuo(gh.activity);
  }
}
function drawPublic() {
  if (!liveReport || !twinContext) return;
  const { first, src, period } = twinContext;
  const twin = gitTwin({ ...src, gh: { activity: liveReport } });
  if (!twin) return;
  say('duoTitle', first.name + ' + ' + twin.name);
  drawTwinPortrait(
    $('duoPoster'),
    first,
    twin,
    liveReport,
    liveReport.sample ? 'Sample data / 2026' : period.range,
    $('includeLogin').checked,
    $('includeActivity').checked,
  );
  const counts: [string, number | null][] = [
    ['PRs merged', liveReport.prs],
    ['PRs opened', liveReport.opened],
    ['Issues opened', liveReport.issues],
    ['PRs reviewed', liveReport.reviews],
  ];
  const summary = counts.map(([k, n]) => k + ' ' + (n === null ? 'unavailable' : num(n))).join('. ');
  $('duoPoster').ariaLabel =
    first.name + ' and ' + twin.name + '. ' + ($('includeActivity').checked ? summary : 'Counts hidden.');
  say(
    'numbersReadout',
    $('includeActivity').checked
      ? 'Reviews count others’ PRs opened in this period and reviewed at any time.'
      : 'Activity counts are hidden in the portrait.',
  );
  $('watchDuo').hidden = !!liveReport.sample || !$('includeActivity').checked;
}
function showDuo(data: PublicActivity) {
  if (!twinContext) return;
  liveReport = data;
  $('reveal').hidden = false;
  $('lookup').hidden = true;
  $('duoDescription').hidden = true;
  $('twins').scrollTop = 0;
  const partial = Object.values(data).includes(null);
  say(
    'duoStatus',
    (partial ? 'Some counts were unavailable. ' : '') +
      (twinContext.personal
        ? 'The film will include your public merges.'
        : 'This film uses the character only, without Codex totals.'),
  );
  $('handleSetting').hidden = !!data.sample;
  if (data.sample) say('duoStatus', 'Sample data. These GitHub counts are fictional.');
  say('detach', data.sample ? 'Try a GitHub username' : 'Remove GitHub data');
  drawPublic();
}
function setupTwins() {
  $('testDuo').onclick = () => {
    if (!fetchingDuo) showDuo({ handle: '', sample: true, prs: 87, opened: 112, issues: 29, reviews: 53 });
  };
  $('duoOpen').onclick = openTwin;
  $('lookup').onsubmit = async (e) => {
    e.preventDefault();
    if (fetchingDuo || !twinContext) return;
    const task = (fetchingDuo = new AbortController()),
      { period } = twinContext;
    $('testDuo').disabled = true;
    $('countPublic').disabled = true;
    $('login').disabled = true;
    say('duoStatus', 'Looking up public activity…');
    try {
      const data = await githubActivity(
        $('login').value,
        period.start,
        period.cutoff,
        AbortSignal.any([task.signal, dialogSignal($('twins'))]),
        githubFetch,
      );
      if (fetchingDuo === task && $('twins').open) showDuo(data);
    } catch (err) {
      if (fetchingDuo === task)
        say('duoStatus', err instanceof Error ? err.message : 'GitHub search is unavailable.');
    } finally {
      if (fetchingDuo === task) {
        $('login').disabled = false;
        $('testDuo').disabled = false;
        $('countPublic').disabled = false;
        fetchingDuo = null;
      }
    }
  };
  $('includeLogin').onchange = $('includeActivity').onchange = drawPublic;
  $('takeDuo').onclick = () =>
    $('duoPoster').toBlob((blob) => {
      if (blob) download(blob, 'keykin-github-duo.png');
    }, 'image/png');
  $('detach').onclick = () => {
    if (liveReport?.sample) {
      liveReport = null;
      $('reveal').hidden = true;
      $('lookup').hidden = false;
      $('duoDescription').hidden = false;
      say('duoStatus', '');
      say('duoTitle', 'Meet your teammate.');
      $('login').focus();
      return;
    }
    clearCredits();
    $('user').value = $('friend').value = '';
    $('twins').close();
    sync();
  };
  $('watchDuo').onclick = () => {
    if (!liveReport || !twinContext) return;
    const report = liveReport,
      { first, personal } = twinContext,
      identity = $('includeLogin').checked;
    $('twins').close();
    showDesk();
    if (!personal) {
      selectedHandle = null;
      replaceData({ kind: 'pocket', pocket: first });
    }
    replaceCredits({
      activity: report,
      handle: report.handle,
      prs: report.prs,
      identity,
      mode: 'solo',
      other: null,
      avatar: null,
    });
    $('user').value = report.handle;
    $('identity').checked = identity;
    $('friend').value = '';
    $('duo').hidden = true;
    $('comparison').value = 'solo';
    sync();
    dynamicFilm();
  };
  $('twins').addEventListener(
    'close',
    () => {
      if ($('twins').open) return;
      fetchingDuo?.abort();
      fetchingDuo = null;
      liveReport = null;
      twinContext = null;
      $('login').disabled = false;
      $('login').value = '';
      $('reveal').hidden = true;
      say('duoStatus', '');
      $('duoPoster').getContext('2d')?.clearRect(0, 0, 1080, 1350);
    },
    { signal: pageLife.signal },
  );
}

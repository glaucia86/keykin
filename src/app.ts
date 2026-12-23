// Template-specific overloads keep each control's native DOM API.
function $(id: 'home'): HTMLElement | null;
function $(id: 'removeExportCredits'): HTMLButtonElement | null;
function $<K extends keyof TemplateTags>(id: K): HTMLElementTagNameMap[TemplateTags[K]];
function $(id: string): HTMLElement | null {
  const element = document.getElementById(id);
  if (!element && id !== 'home' && id !== 'removeExportCredits') {
    throw new Error(`Missing template element #${id}`);
  }
  return element;
}
function say(id: keyof TemplateTags, value: string | number) {
  $(id).textContent = String(value);
}
function canvasContext(canvas: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings) {
  const context = canvas.getContext('2d', options);
  if (!context) throw new Error('Canvas 2D is unavailable.');
  return context;
}
let D: StudioData = demo(),
  isSample = true;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let frozen = reduceMotion.matches,
  az = 0,
  el = 0,
  light = 0,
  section = -1,
  gh: GitHubCredits | null = null,
  s: Snapshot;
let changed = true,
  drag: { x: number; y: number; az: number; el: number; moved: boolean } | null = null,
  rendering = false,
  loading = false,
  artTime = 2,
  lastDraw = 0;
let noGpu = false,
  dynamicFilm: () => void;
const bg = canvasContext($('figure3d'), { alpha: true }),
  grid = $('months');
const pocket = () => D.kind === 'pocket';
function redraw() {
  if (D.kind === 'pocket') {
    const edition = D.editionId ? collection.editions[D.editionId - 1] : undefined;
    const year = edition?.year ?? 2026;
    s = {
      pocket: D.pocket,
      index: -1,
      sessions: null,
      mix: null,
      levels: [],
      seed: 0,
      demoMode: false,
      partial: false,
      scope: String(year),
      badge: edition ? 'EDITION ' + edition.edition : 'KIN CODE',
      showNumbers: false,
      all: true,
      peak: -1,
      total: 0,
      active: 0,
      days: 0,
      ...publicPeriod(year),
      gh,
      facts: gh
        ? [[num(gh.prs), gh.prs === 1 ? 'public PR merged' : 'public PRs merged', 'GITHUB / ' + year]]
        : [],
    };
  } else s = snapshot(D, section, $('numbers').checked, gh);
  changed = true;
}
function drawBands() {
  if (D.kind === 'pocket') return;
  const { months } = D;
  const m = dateNames.map((n, i) => short(i));
  const mx = max(1, ...months.map((a) => a?.total || 0));
  const focus = Array.from(grid.children).findIndex((node) => node === document.activeElement);
  grid.replaceChildren();
  m.forEach((label, i) => {
    const a = months[i],
      b = document.createElement('button'),
      c = document.createElement('canvas');
    c.width = 166;
    c.height = 86;
    const g = canvasContext(c),
      v = a?.bands || Array(12).fill(0);
    const scale = sqrt((a?.total || 0) / mx);
    const n = v.length,
      spacing = c.width / n;
    g.fillStyle = section === i || section < 0 ? colors[light].hot : '#a497a4';
    for (let j = 0; j < n; j++) {
      const h = v[j] > 0 ? max(3, scale * (16 + (68 * v[j]) / 100)) : 2;
      g.globalAlpha = section === i ? 1 : 0.5 + (0.49 * v[j]) / 100;
      g.beginPath();
      g.roundRect(j * spacing + 1, 85 - h, spacing * 0.52, h, 3);
      g.fill();
    }
    b.append(c, document.createTextNode(label));
    b.disabled = !a?.days;
    b.setAttribute('aria-pressed', String(i === section));
    b.ariaLabel =
      dateNames[i] +
      (b.disabled ? ' · Unavailable' : $('numbers').checked ? ' · ' + num(a?.total ?? 0) + ' tokens' : '');
    b.title = b.ariaLabel;
    b.onclick = () => choose(i);
    grid.append(b);
    if (i === focus) b.focus({ preventScroll: true });
  });
}
function choose(i: number) {
  if (loading || rendering) return;
  if (pocket()) return;
  if (i !== section) {
    clearCredits();
  }
  section = i;
  sync();
}
let announcedCode = '';
function sync() {
  redraw();
  const k = kin(),
    own = !isSample && !pocket();
  if (!landing() && announcedCode !== kinCode(k)) {
    announcedCode = kinCode(k);
    announce(k.name + ' selected.');
  }
  say('first', k.name);
  $('first').classList.toggle('long', k.name.length > 4);
  say('edition', s.scope + '  /  CODEX' + (isSample ? '  /  SAMPLE' : ''));
  const line = isSample
    ? 'Your Codex activity becomes a little keyboard companion. Meet yours in 18 seconds.'
    : 'Your ' +
      (s.all ? 'year' : dateNames[s.index]) +
      ' in Codex, in one little keyboard companion. Tap ' +
      k.name +
      ' to say hello.';
  say('storyText', line);
  $('noInstall').hidden = !isSample;
  $('clear').hidden = !gh;
  $('timeline').hidden = pocket();
  $('settings').hidden = pocket();
  $('duoOpen').hidden = noGpu;
  if (D.kind === 'pocket' && D.editionId && ownedEdition()) {
    const e = ownedEdition()!;
    say('edition', e.serial + '  /  EDITION ' + String(e.edition).padStart(2, '0'));
    say(
      'storyText',
      e.archetype +
        ' · ' +
        e.bpm +
        ' BPM. Your companion remembers you. Open My collection to revisit the box or compare editions.',
    );
  } else if (pocket()) {
    say(
      'storyText',
      'Brought to life by a Kin Code. Tap ' + k.name + ' to say hello or play a round of Key Rush.',
    );
    say('edition', 'KEYKIN  /  ' + kinCode(k));
  }
  $('yearbook').hidden = noGpu || pocket();
  $('full').setAttribute('aria-pressed', String(section < 0));
  say('makeLabel', own ? 'Change source' : pocket() ? 'Make my own' : 'Make yours');
  say('watchText', isSample ? 'Play demo' : 'Play film');
  $('watch').title = 'Play the 18-second film with sound';
  say(
    'details',
    'Only normalized traits are shared in the six-character Kin Code.' +
      (s.showNumbers || own
        ? ' ' + num(s.total) + ' tokens counted across ' + num(s.days) + ' reported days.'
        : ''),
  );
  if (gh) $('details').append(' Hiding Codex numbers keeps your GitHub credits.');
  say('coverage', s.badge);
  say(
    'metric',
    s.showNumbers
      ? brief(s.total) + ' tokens · ' + num(s.active) + (s.active === 1 ? ' day' : ' days')
      : 'Art only',
  );
  const specs = $('stats');
  specs.replaceChildren();
  specs.hidden = !s.showNumbers;
  const data = [
    ['Tokens', brief(s.total)],
    ['Active days', num(s.active)],
    s.sessions ? ['Sessions', num(s.sessions)] : ['Days sampled', num(s.days)],
    s.peak >= 0 ? ['Peak month', short(s.peak)] : ['Period', s.all ? s.start.slice(0, 4) : short(s.index)],
  ];
  if (s.showNumbers)
    for (const [title, val] of data) {
      const box = document.createElement('div'),
        key = document.createElement('small'),
        value = document.createElement('b');
      key.textContent = title;
      value.textContent = val;
      box.append(value, key);
      specs.append(box);
    }
  if (!pocket()) drawBands();
  else grid.replaceChildren();
  updateImportUI();
}
function replaceCredits(next: GitHubCredits | null) {
  if (gh?.avatar && gh.avatar !== next?.avatar) gh.avatar.close();
  gh = next;
}
pageLife.signal.addEventListener('abort', () => replaceCredits(null), { once: true });
function clearCredits() {
  replaceCredits(null);
  $('clear').hidden = true;
  $('identity').checked = false;
  say('message', '');
  redraw();
}
function setUp() {
  document.querySelectorAll<HTMLElement>('[data-open]').forEach(
    (b) =>
      (b.onclick = () => {
        const id = b.dataset.open;
        const dialog = id && document.getElementById(id);
        if (dialog instanceof HTMLDialogElement) openDialog(dialog);
      }),
  );
  document
    .querySelectorAll<HTMLButtonElement>('.close')
    .forEach((b) => (b.onclick = () => b.closest('dialog')?.close()));
  $('brand').onclick = $('full').onclick = () => choose(-1);

  setupPlayer();
  dynamicFilm = () => $('watch').click();
  const auto = window.onKeykinReady;
  window.onKeykinReady = () => {
    if (!noGpu) auto?.();
  };

  $('audioOpt').onchange = () => ($('soundFile').checked = $('audioOpt').checked);
  $('soundFile').onchange = () => {
    forgetExport();
    $('audioOpt').checked = $('soundFile').checked;
  };
  $('save').onclick = savePanel;
  $('settings').onclick = () => openDialog($('edit'));
  $('done').onclick = () => $('edit').close();
  $('numbers').onchange = sync;
  $('reset').onclick = () => {
    if (loading || rendering) return;
    $('privacy').close();
    $('numbers').checked = isSample;
    $('user').value = $('friend').value = '';
    $('comparison').value = 'solo';
    $('duo').hidden = true;
    $('soundFile').checked = $('audioOpt').checked = true;
    clearCredits();
    light = 0;
    az = 0;
    el = 0;
    choose(-1);
  };
  $('comparison').onchange = () => {
    $('duo').hidden = $('comparison').value !== 'friend';
    clearCredits();
  };
  $('user').oninput = $('friend').oninput = clearCredits;
  $('identity').onchange = () => {
    if (gh) {
      replaceCredits(null);
      sync();
      say('message', 'Choose Add public PRs again to apply this change.');
    }
  };
  $('add').onclick = addCredits;
  $('clear').onclick = () => {
    clearCredits();
    sync();
  };
  $('movie').onclick = video;
  $('photo').onclick = async () => {
    const scene = s,
      name = imageName();
    try {
      const image = await still();
      if (scene === s && $('export').open && name === imageName()) download(image, name);
    } catch {
      say('result', 'Could not create the PNG. Please try again.');
    }
  };
  $('share').onclick = share;
  $('copy').onclick = () => copy('caption', 'copy');
  $('exportKinLink').onclick = () => copyKinLink($('exportKinLink'));
  $('exportRush').onclick = () => {
    $('export').close();
    $('arcade').click();
  };
  holo.setup();
  setupImports();
  say('fastPath', $('path').textContent);
  $('fastCopy').onclick = () => copy('path', 'fastPath');
  artHandlers();
  sync();
  setupRush();
  setupTwins();
  setupHardware();
  initHome();
  setupStageLoop();
  setupLiving();
  const identityReady = setupIdentity();
  void identityReady.then(welcomeKin);
  usageDesk.setup(identityReady);
}
// The low-priority export script follows the app. All deferred scripts
// have either run or failed by DOMContentLoaded, even on a slow connection.
const exportReady = new Promise<boolean>((resolve) => {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      resolve(typeof Mp4Muxer !== 'undefined' && typeof keykinAudio === 'string');
    },
    { once: true },
  );
});
let filmFile: File | null = null;
function forgetExport() {
  filmFile = null;
  $('shareFilm').hidden = true;
}
$('export').addEventListener(
  'close',
  () => {
    if (!$('export').open) forgetExport();
  },
  { signal: pageLife.signal },
);
$('shareFilm').onclick = async () => {
  if (!filmFile) return;
  try {
    await navigator.share({ files: [filmFile], title: 'Keykin', text: $('caption').textContent });
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'AbortError')
      say('result', 'Use your saved MP4 to share the film.');
  }
};
function savePanel() {
  if (!graphicsReady()) return;
  redraw();
  drawFilm($('mini'), s, -1, light, az, el);
  const year = s.start.slice(0, 4);
  const a = (section < 0 ? 'My' : dateNames[section]) + ' ' + year + ' in Codex';
  const lines = [
    pocket()
      ? 'Meet ' + kin().name + '! Enter Kin Code ' + kinCode(kin()) + ' in Keykin to play Key Rush.'
      : (isSample ? 'Sample data. ' : '') + a + '. Meet ' + kin().name + '!',
  ];
  if (s.showNumbers) {
    lines.push(
      brief(s.total) +
        ' tokens across ' +
        num(s.active) +
        (s.active === 1 ? ' active day.' : ' active days.'),
    );
    if (D.kind === 'device') lines.push('Estimated from my local Codex sessions.');
    else if (s.partial) lines.push('Partial coverage across ' + s.days + ' reported days.');
    if (s.peak >= 0) lines.push(dateNames[s.peak] + ' was a peak month.');
  }
  const credit = s.facts.at(-1);
  if (gh && credit)
    lines.push(
      credit[0] +
        ' ' +
        credit[1] +
        (gh.mode === 'previous'
          ? ' (' + (+year - 1) + ' to ' + year + ')'
          : gh.mode === 'friend'
            ? ' (me vs. a friend)'
            : '') +
        '.',
    );
  lines.push(
    pocket()
      ? '#Keykin'
      : section < 0
        ? 'Who did your year bring to life? #Keykin'
        : 'Who did you meet this month? #Keykin',
  );
  holo.prepare(lines.join(' '));
  say('result', '');
  say(
    'exportNote',
    pocket()
      ? 'This character comes from a Kin Code. No usage totals are included.'
      : isSample
        ? 'This export uses fictional activity. Choose a sessions folder to use your own activity.'
        : D.kind === 'device'
          ? 'Estimated from the selected sessions on this device. Review your poster before sharing.'
          : s.range + (s.partial ? ' · Partial coverage' : '') + '. Review your settings before sharing.',
  );
  if (gh) {
    const note = $('exportNote'),
      summary = document.createElement('strong'),
      remove = document.createElement('button');
    const identity = gh.identity
      ? 'The film and poster show @' + gh.handle + (gh.avatar ? ' and your public photo.' : '.')
      : 'Your handle and photo are hidden.';
    summary.textContent = 'The film and caption include GitHub PR counts. ' + identity;
    summary.style.overflowWrap = 'anywhere';
    remove.type = 'button';
    remove.id = 'removeExportCredits';
    remove.className = 'outline';
    remove.textContent = 'Remove GitHub credits';
    remove.onclick = () => {
      if (rendering) return;
      forgetExport();
      clearCredits();
      sync();
      savePanel();
      say('result', 'GitHub credits removed. Previously saved files are unchanged.');
      $('photo').focus({ preventScroll: true });
    };
    note.append(document.createElement('br'), summary, document.createElement('br'), remove);
  }
  if (!$('export').open) {
    openDialog($('export'));
    $('export').scrollTop = 0;
  }
}
function fileName() {
  return (
    'keykin-' +
    (isSample ? 'sample-' : '') +
    s.start.slice(0, 4) +
    (section < 0 ? '' : '-month-' + zero(section + 1))
  );
}
function download(blob: Blob | null, name: string) {
  if (!blob) {
    say('result', 'The image could not be created.');
    return;
  }
  const link = document.createElement('a'),
    url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 45000);
}
function imageName() {
  if (holo.arKin) return 'keykin-ar-' + kinCode(holo.arKin).replace('-', '') + '.png';
  return fileName() + ($('holoPreview').hidden ? '.png' : '-holo.png');
}
function still() {
  const canvas = document.createElement('canvas');
  if ($('holoPreview').hidden) {
    canvas.width = 1080;
    canvas.height = 1920;
    drawFilm(canvas, s, -1, light, az, el, 1);
  } else holo.print(canvas);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG export failed.'))), 'image/png'),
  );
}
async function video() {
  if (rendering || $('movie').disabled || !$('holoPreview').hidden) return;
  const signal = dialogSignal($('export'));
  const controls = $('export').querySelectorAll<HTMLButtonElement | HTMLInputElement>(
    'button:enabled:not(.close), input:enabled',
  );
  controls.forEach((control) => (control.disabled = true));
  forgetExport();
  rendering = true;
  refreshStage();
  try {
    const bytes = await movieBytes(
      s,
      light,
      az,
      el,
      (n) => say('result', 'Rendering on your device · ' + n + '%'),
      $('soundFile').checked,
      signal,
    );
    if (signal.aborted || !$('export').open) return;
    const mp4 = new File([bytes], fileName() + '.mp4', { type: 'video/mp4' });
    download(mp4, mp4.name);
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [mp4] })) {
      filmFile = mp4;
      $('shareFilm').hidden = false;
    }
    say('result', 'MP4 ready. Review it before posting.');
  } catch (e) {
    if (signal.aborted || !$('export').open) return;
    say('result', (e instanceof Error && e.message) || 'MP4 export failed. Try a browser with H.264.');
  } finally {
    rendering = false;
    refreshStage();
    controls.forEach((control) => (control.disabled = false));
    if (noGpu) $('export').close();
  }
}
const copyFeedback = new WeakMap<HTMLElement, () => void>();
async function copy(id: keyof TemplateTags, button: keyof TemplateTags) {
  const control = $(button);
  let message = 'Copied';
  try {
    await navigator.clipboard.writeText($(id).textContent);
  } catch {
    const r = document.createRange();
    r.selectNodeContents($(id));
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(r);
    message = 'Select & copy';
  }
  copyFeedback.get(control)?.();
  const nodes = [...control.childNodes];
  control.textContent = message;
  const restore = () => {
    clearTimeout(timer);
    control.replaceChildren(...nodes);
    copyFeedback.delete(control);
  };
  const timer = window.setTimeout(restore, 1800);
  copyFeedback.set(control, restore);
}
async function share() {
  try {
    const scene = s,
      name = imageName();
    const file = new File([await still()], name, { type: 'image/png' });
    if (scene !== s || !$('export').open || name !== imageName()) return;
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], title: 'Keykin', text: $('caption').textContent });
    else say('result', 'Save the PNG and copy the caption to share on this device.');
  } catch (e) {
    if (!(e instanceof Error) || e.name !== 'AbortError') say('result', 'Save the PNG to share it manually.');
  }
}
function get(url: string, signal: AbortSignal, img: true): Promise<Blob>;
function get(url: string, signal: AbortSignal): Promise<Record<string, unknown>>;
async function get(url: string, signal: AbortSignal, img = false): Promise<Blob | Record<string, unknown>> {
  const a = new AbortController(),
    t = setTimeout(() => a.abort(), 18000);
  try {
    const response = await githubFetch(url, {
      signal: AbortSignal.any([signal, a.signal]),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok)
      throw Error(
        [403, 429].includes(response.status)
          ? 'GitHub rate limit reached. Please try later.'
          : 'Could not verify the public GitHub handle.',
      );
    if (img) return await response.blob();
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' || Array.isArray(result))
      throw Error('Invalid GitHub response.');
    return result as Record<string, unknown>;
  } finally {
    clearTimeout(t);
  }
}
async function publicCount(h: string, year: number, signal: AbortSignal) {
  const u = new URL('https://api.github.com/search/issues');
  u.searchParams.set(
    'q',
    'is:pr is:public is:merged author:' +
      h +
      ' merged:' +
      year +
      s.start.slice(4) +
      '..' +
      year +
      s.cutoff.slice(4),
  );
  u.searchParams.set('per_page', '1');
  const data = await get(u.href, signal);
  if (
    data.incomplete_results !== false ||
    typeof data.total_count !== 'number' ||
    !Number.isSafeInteger(data.total_count) ||
    data.total_count < 0
  )
    throw Error('Incomplete GitHub results. Try again later.');
  return data.total_count;
}
async function addCredits() {
  const handle = $('user').value.trim().replace(/^@/, ''),
    friend = $('friend').value.trim().replace(/^@/, ''),
    mode = $('comparison').value,
    identity = $('identity').checked;
  if (mode !== 'solo' && mode !== 'friend' && mode !== 'previous') return;
  if (
    !validHandle(handle) ||
    (mode === 'friend' && (!validHandle(friend) || handle.toLowerCase() === friend.toLowerCase()))
  ) {
    say('message', 'Enter valid, distinct GitHub usernames.');
    return;
  }
  if (loading) return;
  const signal = dialogSignal($('edit'));
  const fields = $('edit').querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>(
    'button:enabled:not(.close, .airSwitch),input:enabled,select:enabled',
  );
  loading = true;
  fields.forEach((x) => (x.disabled = true));
  say('message', 'Counting public merges…');
  try {
    const activity = await githubActivity(handle, s.start, s.cutoff, signal, githubFetch),
      prs = activity.prs;
    const other =
      mode === 'solo'
        ? null
        : await publicCount(
            mode === 'friend' ? friend : handle,
            Number(s.start.slice(0, 4)) - Number(mode === 'previous'),
            signal,
          );
    let avatar = null;
    if (identity) {
      const { id } = await get('https://api.github.com/users/' + handle, signal);
      if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) {
        try {
          const photo = await get(
            'https://avatars.githubusercontent.com/u/' + id + '?v=4&s=240',
            signal,
            true,
          );
          if (photo.size < 2100000) avatar = await createImageBitmap(photo);
        } catch {}
      }
    }
    if (signal.aborted || !$('edit').open) {
      avatar?.close();
      return;
    }
    replaceCredits({ handle, prs, other, identity, avatar, mode, activity });
    sync();
    say(
      'message',
      pr(prs) +
        ' from ' +
        s.range +
        '. ' +
        (other != null
          ? (mode === 'friend' ? 'Friend' : 'Same dates last year') + ' · ' + pr(other) + '. '
          : '') +
        (identity && !avatar ? 'Photo unavailable. Only the handle will appear.' : ''),
    );
  } catch (e) {
    if (signal.aborted || !$('edit').open) {
      say('message', '');
      return;
    }
    replaceCredits(null);
    sync();
    say(
      'message',
      e instanceof Error && e.name === 'Error'
        ? e.message
        : 'Unable to reach GitHub. Your token film is still available.',
    );
  } finally {
    loading = false;
    fields.forEach((x) => (x.disabled = false));
  }
}
const ready = (async () => {
  await Promise.allSettled(['DM', 'Type', 'Display'].map((f) => document.fonts.load('26px ' + f)));
  setUp();
})();
window.exportForCodex = async () => {
  await ready;
  if (!(await exportReady)) throw Error('Film assets unavailable. Reload to try again.');
  if (!graphicsReady()) throw Error('Keykin needs WebGL 2.');
  const buf = await movieBytes(s, light, az, el);
  let str = '';
  for (let i = 0; i < buf.length; i += 16384) str += String.fromCharCode(...buf.subarray(i, i + 16384));
  return btoa(str);
};

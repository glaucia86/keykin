// Nothing is read until someone chooses or drops a folder, refreshes it or pastes totals.
const importYear = () => Number($('importYear').value);
const supportedRoot = (root: string) =>
  ['sessions', String(importYear()), 'archived_sessions'].includes(root);
const rollout =
  /^rollout-20\d\d-\d\d-\d\dT\d\d[-_]\d\d[-_]\d\d(?:[.\-]\d{1,6})?-([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\.jsonl(\.zst)?$/i;
const browserCanPick =
  typeof window.showDirectoryPicker === 'function' && window.isSecureContext && self === top;
let activeRead = 0;
let waitingForReader: (() => void) | null = null;
let port: MessagePort | null = null;
let timeout: number | undefined;
let selectedHandle: FileSystemDirectoryHandle | null = null;

// Legacy drops provide only a name and a deferred reader. Never fabricate
// native handles or grant refresh capability to one-shot entries.
type DroppedFile = { kind: 'file'; name: string; getFile(): Promise<File> };
type DroppedDirectory = {
  kind: 'directory';
  name: string;
  values(): AsyncIterable<DroppedDirectory | DroppedFile>;
};
type SessionDirectory = FileSystemDirectoryHandle | DroppedDirectory;
type SessionFile = FileSystemFileHandle | DroppedFile;
type SessionCandidates<T> = Map<string, { plain: boolean; name: string; item: T }>;
interface Window {
  directKeykin: () => Promise<void>;
}

const errors = {
  folder: 'Choose the sessions folder or its 2026 subfolder. Never select your entire .codex folder.',
  drop: 'Drop one Codex sessions folder, or choose it with the button below.',
  missing:
    'No supported Codex logs were found. Choose the sessions folder on the computer where you ran Codex.',
  empty:
    'No usable 2026 token events were found. The logs may be from another year or in a different format.',
  report:
    'Paste only a valid 2026 daily token report. Check for missing fields, extra text or conflicting dates.',
  range: 'These counts fall outside the supported range. Nothing was imported.',
  limit: 'This import exceeds the local reader’s limits. Choose a smaller folder or paste daily totals.',
  blocked: 'The private reader could not start. Try a recent desktop version of Chrome or Edge.',
  permission: 'Access was not granted. You can try the alternate folder picker or keep exploring.',
  unsupported:
    'Folder selection is unavailable on this device. Try a desktop browser or use a daily totals report.',
  read: 'Unable to read this folder. Check browser permissions and try again.',
};
function eligible<T>(files: SessionCandidates<T>, name: string, item: T) {
  const m = rollout.exec(name);
  if (!m?.[1]) return;
  const id = m[1].toLowerCase(),
    plain = !m[2];
  const existing = files.get(id);
  if (!existing || (plain && !existing.plain) || (plain === existing.plain && name < existing.name))
    files.set(id, { plain, name, item });
}
function numericFolder(root: string, depth: number, name: string) {
  const level = depth + (/^20\d\d$/.test(root) ? 1 : 0);
  return level === 0
    ? /^20\d\d$/.test(name)
    : level === 1
      ? /^(0[1-9]|1[0-2])$/.test(name)
      : level === 2
        ? /^(0[1-9]|[12]\d|3[01])$/.test(name)
        : false;
}
function approvedPath(root: string, dirs: string[]) {
  return (
    dirs.length <= (/^20\d\d$/.test(root) ? 2 : 3) && dirs.every((part, i) => numericFolder(root, i, part))
  );
}
function inputFiles(list: FileList): File[] {
  const files: SessionCandidates<File> = new Map();
  let source: string | null = null;
  for (const item of list) {
    const parts = item.webkitRelativePath.split('/');
    const root = parts.shift(),
      name = parts.pop();
    if (!root || !name || !supportedRoot(root) || (source && source !== root)) throw Error('folder');
    source = root;
    if (approvedPath(root, parts)) eligible(files, name, item);
  }
  return [...files.values()].map((x) => x.item);
}
function currentRead(ver: number) {
  return !pageLife.signal.aborted && ver === activeRead && $('setup').open;
}
// Dragged directories in Firefox / Safari expose FileSystemEntry instead of handles.
// Wrap them without opening files. All traversal and matching stays in chosenFiles.
function isFileEntry(entry: FileSystemEntry): entry is FileSystemFileEntry {
  return entry.isFile && 'file' in entry;
}
function isDirectoryEntry(entry: FileSystemEntry | null): entry is FileSystemDirectoryEntry {
  return !!entry?.isDirectory && 'createReader' in entry;
}
function isDirectoryHandle(handle: FileSystemHandle | null): handle is FileSystemDirectoryHandle {
  return handle?.kind === 'directory' && 'values' in handle;
}
function wrapDroppedEntry(entry: FileSystemDirectoryEntry): DroppedDirectory;
function wrapDroppedEntry(entry: FileSystemEntry): DroppedFile | DroppedDirectory;
function wrapDroppedEntry(entry: FileSystemEntry): DroppedFile | DroppedDirectory {
  if (isFileEntry(entry))
    return {
      name: entry.name,
      kind: 'file',
      getFile: () => new Promise<File>((resolve, reject) => entry.file(resolve, reject)),
    };
  if (!isDirectoryEntry(entry)) throw Error('drop');
  return {
    name: entry.name,
    kind: 'directory',
    async *values() {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (!batch.length) return;
        for (const sub of batch) yield wrapDroppedEntry(sub);
      }
    },
  };
}
async function chosenFiles(handle: SessionDirectory, ver: number): Promise<File[]> {
  if (handle?.kind !== 'directory' || !supportedRoot(handle.name)) throw Error('folder');
  const files: SessionCandidates<SessionFile> = new Map();
  async function walk(dir: SessionDirectory, depth: number): Promise<void> {
    if (!currentRead(ver)) throw Error('cancel');
    for await (const item of dir.values()) {
      if (!currentRead(ver)) throw Error('cancel');
      if (item.kind === 'directory' && numericFolder(handle.name, depth, item.name))
        await walk(item, depth + 1);
      if (item.kind === 'file') eligible(files, item.name, item);
    }
  }
  await walk(handle, 0);
  const selected: File[] = [],
    items = [...files.values()];
  for (let i = 0; i < items.length; i += 24) {
    if (!currentRead(ver)) throw Error('cancel');
    const group = await Promise.all(items.slice(i, i + 24).map((f) => f.item.getFile()));
    if (!currentRead(ver)) throw Error('cancel');
    selected.push(...group);
    say('status', 'Preparing ' + num(selected.length) + ' of ' + num(items.length) + ' session files…');
  }
  return selected;
}
function endRead() {
  activeRead++;
  clearTimeout(timeout);
  if (waitingForReader) {
    window.removeEventListener('load', waitingForReader);
    waitingForReader = null;
  }
  if (port) {
    port.onmessage = port.onmessageerror = null;
    port.close();
    port = null;
    $('readerFrame').contentWindow?.postMessage('cancel', '*');
  }
  $('folderInput').value = '';
  setScanning(false);
  $('busyPanel').hidden = true;
  $('choosePanel').hidden = false;
  $('reportInput').value = '';
  say('status', '');
}
function showImportHelp() {
  if (!$('setup').open) openDialog($('setup'));
  $('setup').scrollTop = 0;
}
function startRead() {
  endRead();
  $('busyPanel').hidden = false;
  setScanning(true);
  $('choosePanel').hidden = true;
  $('progress').removeAttribute('value');
  say('status', 'Looking for session files…');
  say('importError', '');
  showImportHelp();
  return activeRead;
}
function knownImportError(reason: string): reason is keyof typeof errors {
  return Object.hasOwn(errors, reason);
}
function problem(reason: string) {
  endRead();
  say(
    'importError',
    reason === 'report' && $('setup').classList.contains('usageImport')
      ? 'Choose a valid Keykin usage summary or paste daily totals from a single year. No data was replaced.'
      : knownImportError(reason)
        ? errors[reason].replace('2026', String(importYear()))
        : errors.read,
  );
  showImportHelp();
}
function replaceData(data: StudioData, recordVisit = true) {
  if (!landing()) resetLens();
  showDesk();
  $('kinInput').value = '';
  say('codeStatus', '');
  clearKinLink();
  since = -90;
  light = 0;
  az = 0;
  el = 0;
  if (data.kind === 'pocket' && data.pocket === latestEdition()?.kin)
    data.editionId = latestEdition().edition;
  D = data;
  isSample = data.kind === 'demo';
  section = -1;
  $('user').value = $('friend').value = '';
  $('comparison').value = 'solo';
  $('duo').hidden = true;
  $('numbers').checked = isSample;
  replaceCredits(null);
  $('identity').checked = false;
  for (const id of ['message', 'result', 'caption', 'exportNote'] as const) say(id, '');
  for (const id of ['screen', 'mini', 'figure3d'] as const) {
    const surface = $(id);
    if (surface instanceof HTMLCanvasElement)
      surface.getContext('2d')?.clearRect(0, 0, surface.width, surface.height);
  }
  sync();
  if (recordVisit) visitKin();
  switchPerformer();
}
// Only explicit recap creation may adopt an edition or reset the Studio.
function presentRecap(d: UsageData, handle: FileSystemDirectoryHandle | null) {
  selectedHandle = handle;
  const previous = latestEdition();
  adoptEdition(d);
  replaceData(d);
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (!previous && !noGpu && !reduceMotion.matches && !document.hidden) openLab('Birth');
  else if (previous) {
    const active = latestEdition();
    announce(
      active === previous
        ? 'Activity updated. Your edition is unchanged.'
        : active.kin.name + ' is back. Compare edition ' + active.edition + ' in My collection.',
    );
  }
}
function processInSandbox(
  payload: ReaderRequest,
  ver: number,
  handle: FileSystemDirectoryHandle | null = null,
) {
  if (!currentRead(ver)) return;
  if (payload.files?.length === 0) {
    problem('missing');
    return;
  }
  say('status', 'Reading token counts on this device…');
  const watchdog = () => {
    clearTimeout(timeout);
    timeout = window.setTimeout(() => {
      if (currentRead(ver)) problem('blocked');
    }, 180000);
  };
  watchdog();
  // The initial page load includes the hidden reader and its external script.
  // No frame navigation or script fetch is needed after the page goes offline.
  if (document.readyState !== 'complete') {
    waitingForReader = () => {
      waitingForReader = null;
      processInSandbox(payload, ver, handle);
    };
    window.addEventListener('load', waitingForReader, { once: true, signal: pageLife.signal });
    return;
  }
  const child = $('readerFrame').contentWindow;
  if (!child) return problem('blocked');
  const link = new MessageChannel();
  port = link.port1;
  port.onmessageerror = () => {
    if (currentRead(ver)) problem('blocked');
  };
  port.onmessage = ({ data }: MessageEvent<ReaderReply>) => {
    if (!currentRead(ver)) return;
    watchdog();
    if ('failure' in data) {
      problem(data.failure);
      return;
    }
    if ('usage' in data || 'result' in data) {
      const dashboard = $('setup').classList.contains('usageImport');
      const recap = 'result' in data ? data.result : data.recap;
      if (dashboard && !('usage' in data)) return problem('empty');
      endRead();
      $('setup').close();
      if (dashboard || !recap) {
        if ('usage' in data) void usageDesk.accept(data.usage, recap, handle);
        return;
      }
      presentRecap(recap, handle);
      if ('usage' in data) usageDesk.fromRecap(data.usage, recap, handle);
      return;
    }
    if (Number.isInteger(data.step) && data.all) {
      $('progress').value = data.step / data.all;
      say('status', 'Reading ' + num(data.step) + ' of ' + num(data.all) + ' files on this device…');
    }
  };
  try {
    // The sandbox has an opaque origin. Transfer only the port to its window.
    child.postMessage('connect', '*', [link.port2]);
    link.port1.postMessage({
      ...payload,
      year: importYear(),
      usage: {
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        generatedAt: new Date(Date.now()).toISOString(),
        includeRecap: true,
        strictReportYear: !$('setup').classList.contains('usageImport'),
      },
    });
  } catch {
    link.port2.close();
    problem('blocked');
  }
}
async function scan(handle: SessionDirectory, ver = startRead()) {
  if (!currentRead(ver)) return;
  try {
    const files = await chosenFiles(handle, ver);
    const refreshable =
      'requestPermission' in handle && typeof handle.requestPermission === 'function' ? handle : null;
    processInSandbox({ files }, ver, refreshable);
  } catch (error) {
    if (currentRead(ver)) problem(error instanceof Error ? error.message : 'read');
  }
}
function fallbackPicker() {
  const input = $('folderInput');
  if (!('webkitdirectory' in input)) {
    problem('unsupported');
    return;
  }
  input.value = '';
  try {
    input.click();
  } catch {
    problem('unsupported');
  }
}
// Both native calls must run synchronously inside the click gesture. The setup
// dialog is only shown for progress, recovery, or when explicitly requested.
async function pick() {
  if (!$('busyPanel').hidden || loading || rendering) return;
  window.onKeykinGesture?.();
  say('importError', '');
  if (!browserCanPick) {
    fallbackPicker();
    return;
  }
  const ver = activeRead;
  try {
    const h = await window.showDirectoryPicker({ mode: 'read', id: 'keykin-sessions' });
    if (ver === activeRead) await scan(h);
  } catch (error) {
    if (ver !== activeRead) return;
    if (error instanceof Error && error.name === 'AbortError') {
      showImportHelp();
      return;
    }
    $('backupPicker').hidden = false;
    problem('permission');
  }
}
window.directKeykin = pick;

function bindFolderDrop() {
  const { signal } = pageLife;
  const zone = $('dropKeykin');
  let timer: number | undefined;
  const hasFiles = (e: DragEvent): e is DragEvent & { dataTransfer: DataTransfer } =>
    !!e.dataTransfer?.types.includes('Files');
  const available = () =>
    !loading &&
    !rendering &&
    $('busyPanel').hidden &&
    (!document.querySelector('dialog[open]:not(#setup)') ||
      ($('setup').open &&
        $('setup').classList.contains('usageImport') &&
        !document.querySelector('dialog[open]:not(#setup,#usageDesk)')));
  const hide = () => {
    clearTimeout(timer);
    zone.hidden = true;
    $('setup').classList.remove('dropActive');
  };
  function show(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (!available()) {
      e.dataTransfer.dropEffect = 'none';
      hide();
      return;
    }
    e.dataTransfer.dropEffect = 'copy';
    if ($('setup').open) $('setup').classList.add('dropActive');
    else zone.hidden = false;
    clearTimeout(timer);
    timer = window.setTimeout(hide, 1000);
  }
  function leave(e: DragEvent) {
    if (
      !e.relatedTarget &&
      (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth || e.clientY >= innerHeight)
    )
      hide();
  }
  async function drop(e: DragEvent) {
    hide();
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (!available()) return;
    const items = Array.from(e.dataTransfer.items || []).filter((i) => i.kind === 'file');
    if (items.length !== 1 || !items[0]) {
      problem('drop');
      return;
    }
    window.onKeykinGesture?.();
    const item = items[0],
      ver = startRead();
    // Take both references within the drop event, before the first await.
    let entry: FileSystemEntry | null = null,
      native: FileSystemHandle | null = null;
    try {
      entry = item.webkitGetAsEntry?.();
    } catch {}
    try {
      native = await item.getAsFileSystemHandle?.();
    } catch {}
    if (!currentRead(ver)) return;
    if (isDirectoryHandle(native)) await scan(native, ver);
    else if (isDirectoryEntry(entry)) await scan(wrapDroppedEntry(entry), ver);
    else problem('drop');
  }
  document.addEventListener('dragenter', show, { signal });
  document.addEventListener('dragover', show, { signal });
  document.addEventListener('dragleave', leave, { signal });
  window.addEventListener('dragend', hide, { signal });
  window.addEventListener('blur', hide, { signal });
  document.addEventListener('drop', drop, { signal });
  signal.addEventListener('abort', hide, { once: true });
}
function updateImportUI() {
  const data = D;
  const own = data.kind === 'device' || data.kind === 'report';
  if (own && data.companion) {
    say('edition', s.scope + '  /  EDITION ' + latestEdition().edition);
    if (s.all && latestEdition().edition > 1)
      say(
        'storyText',
        data.companion.name + ' remembers you. Open My collection to see what changed or replay your story.',
      );
  }
  $('importNav').hidden = !own;
  $('refresh').hidden = !own || !selectedHandle;
  $('clearData').hidden = !own;
  $('startAgain').hidden = !own && !pocket();
  if (pocket()) $('clearData').hidden = false;
  $('newSource').hidden = own;
  $('swapSource').hidden = !own;
  $('sourceDetails').hidden = !own;
  if (own) {
    const detail =
      data.kind !== 'device'
        ? 'Pasted daily totals · Unverified'
        : !s.showNumbers || data.files === undefined
          ? 'Local estimate'
          : num(data.files) + ' local ' + (data.files === 1 ? 'session' : 'sessions') + ' · Estimate only';
    say('sourceLabel', detail);
    say(
      'fileNotice',
      (data.skipped ? num(data.skipped) + ' unreadable files skipped. ' : '') +
        (data.uncertain ? 'Some records could not be interpreted reliably.' : ''),
    );
  } else {
    say('sourceLabel', '');
    say('fileNotice', '');
  }
}
function usageImportMode(enabled: boolean) {
  const setup = $('setup');
  setup.classList.toggle('usageImport', enabled);
  $('summaryPicker').hidden = !enabled;
  $('phonePath').hidden = enabled;
  $('fromPhone').hidden = enabled;
  say('yearBasis', enabled ? 'Session year (local)' : 'Activity year (UTC)');
  say('createTitle', enabled ? 'Import usage.' : 'Meet your Keykin.');
  if (enabled) {
    const y = Math.max(2026, Math.min(2099, new Date(Date.now()).getFullYear()));
    const select = $('importYear');
    if (!Array.from(select.options).some((o) => o.value === String(y))) select.add(new Option(String(y)));
    select.value = String(y);
    select.dispatchEvent(new Event('change'));
  }
}
async function refreshUsage(handle: FileSystemDirectoryHandle, year: number) {
  usageImportMode(true);
  $('importYear').value = String(year);
  $('importYear').dispatchEvent(new Event('change'));
  const ver = startRead();
  try {
    const allowed = await handle.requestPermission({ mode: 'read' });
    if (!currentRead(ver)) return;
    if (allowed === 'granted') await scan(handle, ver);
    else problem('permission');
  } catch {
    if (currentRead(ver)) problem('permission');
  }
}
function setupImports() {
  const ua = 'userAgentData' in navigator ? navigator.userAgentData : null;
  const preferred = ua && typeof ua === 'object' && 'platform' in ua ? ua.platform : null;
  const platform = typeof preferred === 'string' && preferred ? preferred : navigator.platform;
  const windows = /Win/i.test(platform),
    mac = /Mac/i.test(platform);
  const yearMenu = $('importYear');
  function years() {
    for (
      let year = 2026 + yearMenu.length;
      year <= Math.min(2099, new Date(Date.now()).getUTCFullYear());
      year++
    )
      yearMenu.add(new Option(String(year)));
  }
  years();
  $('setup').addEventListener('beforetoggle', years, { signal: pageLife.signal });
  const query = $('query').textContent || '';
  const basePath = windows ? '%USERPROFILE%\\.codex\\sessions\\' : '~/.codex/sessions/';
  function updateYear() {
    say('path', basePath + yearMenu.value);
    say('fastPath', $('path').textContent || '');
    say('yearHint', yearMenu.value);
    say('query', query.replace('2026', yearMenu.value));
    say('importError', '');
  }
  yearMenu.onchange = updateYear;
  updateYear();
  say(
    'tip',
    windows
      ? 'Paste this path in the folder picker’s address bar.'
      : mac
        ? 'In the picker, press ⇧⌘G and paste this path.'
        : 'In the picker, press Ctrl+L and paste this path.',
  );
  $('copyPath').onclick = () => copy('path', 'copyPath');
  $('copyQuery').onclick = () => copy('query', 'copyQuery');
  $('openUsageFile').onclick = () => $('usageFile').click();
  $('usageFile').onchange = async () => {
    const file = $('usageFile').files?.[0];
    $('usageFile').value = '';
    if (!file) return;
    if (file.size > 100000) return problem('report');
    const ver = startRead();
    try {
      const report = await file.text();
      if (currentRead(ver)) processInSandbox({ report }, ver);
    } catch {
      if (currentRead(ver)) problem('read');
    }
  };
  $('chooseFolder').onclick = pick;
  $('backupPicker').onclick = () => {
    window.onKeykinGesture?.();
    fallbackPicker();
  };
  $('folderInput').oncancel = () => {
    if ($('busyPanel').hidden) showImportHelp();
  };
  $('folderInput').onchange = () => {
    try {
      const list = $('folderInput').files;
      if (!list) {
        problem('missing');
        return;
      }
      const files = inputFiles(list);
      const ver = startRead();
      processInSandbox({ files }, ver);
    } catch (error) {
      problem(error instanceof Error ? error.message : 'read');
    }
  };
  $('useReport').onclick = () => {
    window.onKeykinGesture?.();
    const report = $('reportInput').value;
    const ver = startRead();
    processInSandbox({ report }, ver);
  };
  const { signal } = pageLife;
  $('setup').addEventListener(
    'close',
    () => {
      if (!$('setup').open) {
        endRead();
        usageImportMode(false);
        say('importError', '');
      }
    },
    { signal },
  );
  function cancelRead() {
    endRead();
    say('importError', 'Import canceled.');
  }
  $('abortRead').onclick = cancelRead;
  // The frame stops its worker on pagehide. Leave a restored tab ready to retry.
  window.addEventListener(
    'pagehide',
    () => {
      if (!$('busyPanel').hidden) cancelRead();
    },
    { signal },
  );
  $('clearData').onclick = $('startAgain').onclick = () => {
    selectedHandle = null;
    usageDesk.clearRecap();
    endRead();
    $('privacy').close();
    replaceData(demo());
  };
  $('refresh').onclick = async () => {
    if (!selectedHandle || !$('busyPanel').hidden || loading || rendering) return;
    window.onKeykinGesture?.();
    if (D.kind === 'device') {
      yearMenu.value = D.end.slice(0, 4);
      updateYear();
    }
    const h = selectedHandle,
      ver = startRead();
    try {
      const access = await h.requestPermission({ mode: 'read' });
      if (!currentRead(ver)) return;
      if (access === 'granted') await scan(h, ver);
      else problem('permission');
    } catch {
      if (currentRead(ver)) problem('permission');
    }
  };
  bindFolderDrop();
  signal.addEventListener(
    'abort',
    () => {
      selectedHandle = null;
      endRead();
    },
    { once: true },
  );
}

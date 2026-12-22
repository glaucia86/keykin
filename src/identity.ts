// Version 1. The collection contains derived traits, melodies and play memories.
// Neither the worker result nor the recap snapshot is ever serialized.
const eyeNames = ['Pearl', 'Honey', 'Lagoon', 'Rose', 'Moonstone'];
const vocations = [
  'Night Owl',
  'Early Builder',
  'Burst Coder',
  'Weekend Warrior',
  'The Consistent',
  'The Explorer',
  'Deep Diver',
];
const interests = [
  'encounter',
  'glass',
  'boop',
  'spin',
  'dance',
  'invert',
  'knock',
  'scan',
  'pet',
  'tickle',
  'dizzy',
  'night',
  'lift',
];
const milestoneNames = ['week', 'month', 'century', 'birthday'];
const dayMs = 86_400_000;
const memoryKey = 'keykin.collection.v1';

interface Bond {
  first: number;
  last: number;
  counts: Record<string, number>;
  badges: number;
}
interface Collection {
  kind: 'keykin.private';
  version: 1;
  current: number;
  editions: Edition[];
  bonds: Record<string, Bond>;
}
function newCollection(): Collection {
  return { kind: 'keykin.private', version: 1, current: 0, editions: [], bonds: {} };
}
let collection = newCollection();
let keepCollection = false;
// A public link is consumed before the async boot sequence restores storage.
// Opening a guest must never overwrite an existing tab's unsaved collection.
let memoryReady = false;

function archetypeFor(signals: ActivitySignals, active: number): string {
  if (signals.span === 3) return 'Deep Diver';
  if (signals.period === 4) return 'Night Owl';
  if (signals.period === 1) return 'Early Builder';
  if (active >= 2 && signals.weekends >= 60) return 'Weekend Warrior';
  if (signals.cluster) return 'Burst Coder';
  if (active >= 5 && signals.cadence >= 55) return 'The Consistent';
  return 'The Explorer';
}

function personalEdition(data: UsageData, prior?: Edition): Edition {
  const signals = data.signals;
  if (!signals) throw Error('Missing activity profile.');
  const summary = snapshot(data, -1, false, null);
  const base = traits(summary);
  const serial =
    prior?.serial ??
    'KK-' +
      Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => n.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
  const origin = prior?.kin ?? crew[summary.seed % crew.length];
  const archetype = archetypeFor(signals, summary.active);
  const peak = summary.levels.indexOf(max(...summary.levels));
  const led = Math.round(signals.cadence / 20);
  const bpm = Math.round(82 + signals.cadence * 0.52 + Number(signals.cluster) * 8);
  const winner = summary.mix ? max(...summary.mix) : 0;
  const texture =
    summary.mix && summary.mix.indexOf(winner) === summary.mix.lastIndexOf(winner)
      ? 1 + summary.mix.indexOf(winner)
      : 0;
  const k: Kin = {
    ...base,
    name: origin.name,
    nameId: origin.nameId,
    key: (peak + 2) % 6,
    led,
    texture,
    antenna: signals.span,
    eyeColor: eyePalette[signals.period],
    ears: signals.span,
    pace: bpm < 98 ? 1 : bpm < 122 ? 0 : 2,
    tempo: bpm / 120,
    archetype,
    badges: collection.bonds.owner?.badges ?? 0,
  };
  return {
    kin: k,
    serial,
    born: prior?.born ?? new Date(Date.now()).toISOString().slice(0, 10),
    edition: collection.editions.length + 1,
    year: Number(data.end.slice(0, 4)),
    archetype,
    bpm,
    melody: signals.motif.map((weight, i) => (weight + i * 3 + peak) % 7),
    demo: false,
  };
}
function editionKey(e: Edition) {
  return [
    e.year,
    kinCode(e.kin),
    e.kin.texture,
    e.kin.antenna,
    e.kin.eyeColor,
    e.archetype,
    e.bpm,
    ...e.melody,
  ].join('/');
}
function adoptEdition(data: UsageData) {
  const next = personalEdition(data, collection.editions[0]);
  const match = collection.editions.find((e) => editionKey(e) === editionKey(next));
  if (!match) collection.editions.push(next);
  const active = match ?? next;
  collection.current = active.edition;
  data.companion = active.kin;
  selectHomeKin();
}
function latestEdition() {
  return collection.editions[collection.current - 1];
}
function homeCompanion(): Kin {
  const mine = latestEdition()?.kin;
  return mine?.nameId === crew[pal].nameId ? mine : crew[pal];
}
function selectHomeKin() {
  const mine = latestEdition();
  if (!$('home') || !mine) return;
  const index = crew.findIndex((k) => k.nameId === mine.kin.nameId);
  if (index < 0) return;
  pal = index;
  $('castKeys')
    .querySelectorAll('button')
    .forEach((button, i) => button.setAttribute('aria-pressed', String(i === pal)));
  changed = true;
}
function ownedEdition(): Edition | undefined {
  const active = latestEdition();
  if (!active) return;
  if (landing()) return homeCompanion() === active.kin ? active : undefined;
  if (D.kind === 'pocket')
    return D.editionId ? collection.editions[D.editionId - 1] : D.pocket === active.kin ? active : undefined;
  return D.companion === active.kin ? active : undefined;
}
function currentEdition(): Edition {
  const own = ownedEdition();
  if (own) return !landing() && (light || section >= 0) ? { ...own, kin: kin() } : own;
  const k = kin();
  const demo =
    landing() ||
    isSample ||
    crew.some((member) => member === k || (D.kind === 'pocket' && member === D.pocket));
  return {
    kin: k,
    serial: (demo ? 'DEMO-' : 'KIN-') + kinCode(k).replace('-', ''),
    born: demo ? '2026-01-01' : 'Unknown',
    edition: 1,
    year: 2026,
    archetype: k.archetype ?? vocations[k.nameId % vocations.length],
    bpm: Math.round(120 * k.tempo),
    melody: Array.from({ length: 8 }, (_, i) => (i * 3 + k.key + k.led + (i % 2) * k.form) % 7),
    demo,
  };
}
function shelfEditions(): Edition[] {
  const history = collection.editions.slice();
  const latest = latestEdition();
  if (!latest) return [currentEdition()];
  // A reimport of an earlier set reselects its original edition. Include the
  // return in a replay without creating a duplicate on the physical shelf.
  if (history.at(-1) !== latest) history.push(latest);
  return history;
}

function bondKey() {
  return ownedEdition() ? 'owner' : 'guest-' + kin().nameId;
}
function countKin(action: string): number {
  return collection.bonds[bondKey()]?.counts[action] ?? 0;
}
function memoryEvent(event: string, key: string) {
  window.setTimeout(() => {
    if (!pageLife.signal.aborted && key === bondKey())
      window.dispatchEvent(new CustomEvent('kin:memory', { detail: event }));
  }, 100);
}
function updateBond(action?: string) {
  const now = Date.now();
  const key = bondKey();
  const bond = (collection.bonds[key] ??= { first: now, last: now, badges: 0, counts: {} });
  if (now - bond.last >= 7 * dayMs) memoryEvent('reunion', key);
  bond.last = Math.max(now, bond.first);
  if (action) bond.counts[action] = (bond.counts[action] ?? 0) + 1;
  const interactions = Object.entries(bond.counts).reduce(
    (total, [id, n]) => total + (id === 'encounter' || id === 'night' ? 0 : n),
    0,
  );
  const age = (now - bond.first) / dayMs;
  const anniversary = new Date(bond.first);
  anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 1);
  [age >= 7, age >= 30, interactions >= 100, now >= anniversary.getTime()].forEach((earned, i) => {
    const mask = 1 << i;
    if (earned && !(bond.badges & mask)) {
      bond.badges |= mask;
      memoryEvent(milestoneNames[i], key);
    }
  });
  if (key === 'owner') {
    const e = latestEdition();
    e.kin.badges = bond.badges;
    if (!landing() && D.kind !== 'pocket' && D.companion) D.companion.badges = bond.badges;
  } else if (landing()) crew[pal].badges = bond.badges;
  else if (D.kind === 'pocket') D.pocket.badges = bond.badges;
  changed = true;
  persistCollection();
  return action ? bond.counts[action] : 0;
}
function visitKin() {
  if (memoryReady) updateBond();
}
function rememberKin(action: string): number {
  return interests.includes(action) ? updateBond(action) : 0;
}

// Validate exact schemas and reconstruct all model fields from trusted tables.
// A malformed record never reaches either the live collection or the renderer.
function memoryRecord(value: unknown, keys?: string): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const fields = keys?.split(' ');
  return (
    !fields ||
    (fields.length === Object.keys(value).length && fields.every((field) => Object.hasOwn(value, field)))
  );
}
function memoryInt(n: unknown, lo: number, hi: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= lo && n <= hi;
}
function serializeCollection(book: Collection) {
  return JSON.stringify({
    ...book,
    editions: book.editions.map((e) => ({
      serial: e.serial,
      born: e.born,
      year: e.year,
      code: kinCode(e.kin),
      bpm: e.bpm,
      melody: e.melody,
      archetype: e.archetype,
      eyes: eyePalette.indexOf(e.kin.eyeColor ?? ''),
      antenna: e.kin.antenna,
      texture: e.kin.texture,
      badges: e.kin.badges,
    })),
  });
}
function unpackCollection(text: string): Collection {
  const invalid = Error('Invalid private memory file.');
  if (text.length > 4_000_000) throw invalid;
  const b: unknown = JSON.parse(text);
  if (
    !memoryRecord(b, 'kind version current editions bonds') ||
    b.kind !== 'keykin.private' ||
    b.version !== 1 ||
    !Array.isArray(b.editions) ||
    !memoryInt(b.current, Number(b.editions.length > 0), b.editions.length) ||
    !memoryRecord(b.bonds)
  )
    throw invalid;
  const draft = newCollection();
  draft.current = b.current;
  const known = new Set<string>();
  for (const row of b.editions as unknown[]) {
    if (
      !memoryRecord(row, 'serial born year code bpm melody archetype eyes antenna texture badges') ||
      typeof row.serial !== 'string' ||
      !/^KK-[0-9A-F]{10}$/.test(row.serial) ||
      typeof row.born !== 'string' ||
      !/^20\d\d-\d\d-\d\d$/.test(row.born) ||
      !Number.isFinite(Date.parse(row.born)) ||
      !new Date(row.born).toISOString().startsWith(row.born) ||
      typeof row.archetype !== 'string' ||
      !vocations.includes(row.archetype) ||
      typeof row.code !== 'string' ||
      !memoryInt(row.bpm, 82, 142) ||
      !memoryInt(row.year, 2026, 2099) ||
      !memoryInt(row.eyes, 0, 4) ||
      !memoryInt(row.antenna, 0, 3) ||
      !memoryInt(row.texture, 0, 3) ||
      !memoryInt(row.badges, 0, 15) ||
      !Array.isArray(row.melody) ||
      row.melody.length !== 8 ||
      !row.melody.every((n) => memoryInt(n, 0, 6))
    )
      throw invalid;
    const k = decodeKin(row.code),
      first = draft.editions[0];
    if (
      !k ||
      kinCode(k) !== row.code ||
      k.texture !== row.texture ||
      k.antenna !== row.antenna ||
      k.eyeColor !== eyePalette[row.eyes] ||
      !crew.some((c) => c.nameId === k.nameId) ||
      (first && (first.serial !== row.serial || first.kin.nameId !== k.nameId || first.born !== row.born))
    )
      throw invalid;
    const e: Edition = {
      kin: {
        ...k,
        archetype: row.archetype,
        tempo: row.bpm / 120,
        eyeColor: eyePalette[row.eyes],
        antenna: row.antenna,
        texture: row.texture,
        badges: row.badges,
      },
      serial: row.serial,
      born: row.born,
      year: row.year,
      edition: draft.editions.length + 1,
      archetype: row.archetype,
      bpm: row.bpm,
      melody: row.melody,
      demo: false,
    };
    const key = editionKey(e);
    if (known.has(key)) throw invalid;
    known.add(key);
    draft.editions.push(e);
  }
  for (const [key, r] of Object.entries(b.bonds)) {
    if (
      !/^(owner|guest-([0-9]|[1-5][0-9]|6[0-3]))$/.test(key) ||
      !memoryRecord(r, 'first last counts badges') ||
      !memoryInt(r.first, 0, 4_102_444_800_000) ||
      !memoryInt(r.last, r.first, 4_102_444_800_000) ||
      !memoryInt(r.badges, 0, 15) ||
      !memoryRecord(r.counts)
    )
      throw invalid;
    const counts: Record<string, number> = {};
    for (const [action, n] of Object.entries(r.counts)) {
      if (!interests.includes(action) || !memoryInt(n, 0, 1_000_000_000)) throw invalid;
      counts[action] = n;
    }
    draft.bonds[key] = { first: r.first, last: r.last, badges: r.badges, counts };
  }
  if (!!draft.bonds.owner !== !!draft.editions.length) throw invalid;
  return draft;
}

// Only an explicit opt-in creates IndexedDB state. Writes are ordered and the
// completion signal is the transaction commit, not a single request's success.
function memoryDB(operation: 'read' | 'save' | 'clear', text?: string) {
  return new Promise<string | undefined>((resolve, reject) => {
    const request = indexedDB.open(memoryKey, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('memory');
    request.onerror = request.onblocked = () => reject(Error('Collection storage unavailable.'));
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('memory')) {
        db.close();
        reject(Error('Unexpected collection database.'));
        return;
      }
      const tx = db.transaction('memory', operation === 'read' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('memory');
      const result =
        operation === 'read'
          ? store.get('collection')
          : operation === 'clear'
            ? store.delete('collection')
            : store.put(text, 'collection');
      tx.oncomplete = () => resolve(operation === 'read' ? result.result : undefined);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}
let memoryQueue = Promise.resolve();
function memoryWarning() {
  const message = 'Could not save to browser storage. Keep a private backup before leaving.';
  say('memoryNotice', message);
  announce(message);
}
function persistCollection() {
  const text = serializeCollection(collection);
  try {
    sessionStorage.setItem(memoryKey, text);
  } catch {
    memoryWarning();
  }
  if (keepCollection) {
    memoryQueue = memoryQueue
      .then(async () => {
        if (keepCollection && localStorage.getItem(memoryKey) === 'enabled') await memoryDB('save', text);
      })
      .catch(memoryWarning);
  }
}
async function eraseMemories() {
  const clear = keepCollection;
  keepCollection = false;
  collection = newCollection();
  crew.forEach((k) => delete k.badges);
  $('rememberHere').checked = false;
  try {
    sessionStorage.removeItem(memoryKey);
    if (clear || localStorage.getItem(memoryKey) === 'enabled') {
      await memoryQueue;
      await memoryDB('clear');
      localStorage.removeItem(memoryKey);
    }
    return true;
  } catch {
    memoryWarning();
    return false;
  }
}

function memoryStatus() {
  $('rememberHere').checked = keepCollection;
  say(
    'memoryMode',
    keepCollection
      ? 'Your collection is saved in IndexedDB in this browser. Turn this off to remove the saved copy and keep playing in this tab.'
      : 'This tab only. Saving here keeps traits, editions, play counts and visit dates in this browser. Session files and recap totals are never saved.',
  );
}
function playEdition(e: Edition) {
  $('collection').close();
  if (ownedEdition()?.edition === e.edition && !landing()) return;
  selectedHandle = null;
  replaceData({ kind: 'pocket', pocket: e.kin, editionId: e.edition });
}
// Drop old canvas pixels and closures as well as the visible labels. The
// second column may disappear when a backup replaces the entire collection.
function clearShelfViews() {
  for (const menu of [$('leftEdition'), $('rightEdition')]) {
    menu.replaceChildren();
    menu.onchange = null;
  }
  for (const canvas of [$('leftToy'), $('rightToy')])
    canvasContext(canvas).clearRect(0, 0, canvas.width, canvas.height);
  for (const button of [
    $('leftPassport'),
    $('rightPassport'),
    $('visitEdition'),
    $('reopenBox'),
    $('saveAppearance'),
  ])
    button.onclick = null;
  for (const id of [
    'leftSpecs',
    'rightSpecs',
    'keepsakes',
    'shelfTag',
    'shelfHint',
    'memoryQuestion',
  ] as const)
    $(id).replaceChildren();
  say('shelfTitle', 'My collection.');
}
function renderShelf() {
  clearShelfViews();
  const entries = collection.editions.length ? collection.editions : [currentEdition()];
  const single = entries.length === 1;
  const personal = !!collection.editions.length;
  const active = latestEdition() ?? entries[0];
  say('shelfTag', (personal ? 'Private' : active.demo ? 'Demo' : 'Kin Code') + ' / ' + active.serial);
  say('shelfTitle', personal ? active.kin.name + '’s editions.' : 'My collection.');
  $('compareLeft').hidden = single;
  $('evolution').hidden = single;
  $('visitEdition').hidden = !personal;
  const badgeMask = collection.bonds[personal ? 'owner' : bondKey()]?.badges ?? 0;
  const achievements = ['Week 1 · Stud', 'Day 30 · Cuff', '100 plays · Star', 'Birthday · Hat'];
  $('keepsakes').replaceChildren(
    ...achievements.map((name, i) => {
      const tag = document.createElement('span');
      const earned = badgeMask & (1 << i);
      tag.textContent = (earned ? '✓ ' : '') + name;
      tag.setAttribute('role', 'listitem');
      const state = document.createElement('i');
      state.className = 'srOnly';
      state.textContent = earned ? ' unlocked' : ' locked';
      tag.append(state);
      if (earned) tag.className = 'earned';
      return tag;
    }),
  );
  function fill(side: 'left' | 'right') {
    const menu = $(side === 'left' ? 'leftEdition' : 'rightEdition');
    menu.replaceChildren(
      ...entries.map(
        (e) => new Option('Ed. ' + String(e.edition).padStart(2, '0') + ' · ' + e.year, String(e.edition)),
      ),
    );
    menu.selectedIndex = side === 'right' ? active.edition - 1 : single ? 0 : active.edition === 1 ? 1 : 0;
    menu.disabled = single;
    function show() {
      const e = entries[menu.selectedIndex],
        k = e.kin;
      const canvas = $(side === 'left' ? 'leftToy' : 'rightToy');
      canvas.hidden = true;
      if (graphicsReady()) {
        const c = canvasContext(canvas);
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.drawImage(kinView(k, { w: 340, h: 340, t: 1.22, yaw: 0.12 }), 0, 0);
        canvas.hidden = false;
      }
      const details = $(side === 'left' ? 'leftSpecs' : 'rightSpecs');
      const antenna = ['neutral', 'short', 'medium', 'long'][k.antenna ?? 0];
      const eye = eyeNames[eyePalette.indexOf(k.eyeColor ?? '')] ?? 'Classic';
      const texture = ['satin', 'dotted', 'ribbed', 'woven'][k.texture ?? 0];
      const fields = [
        ['h3', k.name],
        ['b', e.archetype],
        ['small', hues[k.tone] + ' · ' + texture],
        ['small', eye + ' eyes'],
        ['small', antenna + ' antennas'],
        ['code', e.bpm + ' BPM · ' + kinCode(k)],
      ];
      details.replaceChildren(
        ...fields.map(([tag, text]) => {
          const el = document.createElement(tag);
          el.textContent = text;
          return el;
        }),
      );
      const passport = $(side === 'left' ? 'leftPassport' : 'rightPassport');
      passport.ariaLabel = 'View passport for edition ' + e.edition;
      passport.onclick = () => {
        $('collection').close();
        openLab('Passport', e);
      };
      if (side === 'right') {
        $('visitEdition').onclick = () => playEdition(e);
        $('reopenBox').onclick = () => {
          $('collection').close();
          openLab('Birth', e);
        };
        $('saveAppearance').onclick = () =>
          saveJson(
            JSON.stringify({ kind: 'keykin.public', version: 1, code: kinCode(k) }),
            'keykin-' + kinCode(k) + '.json',
          );
        const neutral = [
          !k.antenna ? 'duration' : '',
          k.eyeColor === eyePalette[0] ? 'hour' : '',
          !k.texture ? 'token mix' : '',
        ].filter(Boolean);
        say(
          'shelfHint',
          !personal
            ? 'Import your activity to start an edition history.'
            : (single
                ? 'Update with a different activity profile to unlock Evolution Replay. '
                : 'Compare any two editions. ') +
                (neutral.length
                  ? 'Neutral traits where data is missing or tied (' + neutral.join(', ') + ').'
                  : 'Based on local coding hours and estimated active time.'),
        );
      }
    }
    menu.onchange = show;
    show();
  }
  if (!single) fill('left');
  fill('right');
  for (const id of ['leftPassport', 'rightPassport', 'evolution', 'reopenBox'] as const)
    $(id).disabled = noGpu;
  memoryStatus();
}

function saveJson(text: string, filename: string) {
  download(new Blob([text], { type: 'application/json' }), filename);
}

async function setupIdentity() {
  const panel = $('collection');
  let transferVersion = 0;
  function cancelTransfer() {
    transferVersion++;
    $('applyMemory').onclick = null;
    $('confirmMemory').hidden = true;
    say('memoryQuestion', '');
    $('memoryFile').value = $('appearanceFile').value = '';
  }
  function confirmTransfer(prompt: string, action: () => void) {
    say('memoryQuestion', prompt);
    $('confirmMemory').hidden = false;
    $('applyMemory').onclick = () => {
      cancelTransfer();
      action();
    };
    $('cancelMemory').focus();
  }
  function notice(text: string) {
    say('memoryNotice', text);
    $('memoryNotice').scrollIntoView({ block: 'nearest' });
  }
  $('cancelMemory').onclick = () => {
    cancelTransfer();
    notice('Canceled. Your collection is unchanged.');
    $('loadMemories').focus();
  };
  $('loadMemories').onclick = () => {
    cancelTransfer();
    $('memoryFile').click();
  };
  $('loadAppearance').onclick = () => {
    cancelTransfer();
    $('appearanceFile').click();
  };
  $('saveMemories').onclick = () => saveJson(serializeCollection(collection), 'keykin-private-backup.json');
  $('evolution').onclick = () => {
    panel.close();
    openLab('Evolution', latestEdition());
  };
  async function restore(privateFile: boolean) {
    const input = privateFile ? $('memoryFile') : $('appearanceFile');
    const file = input.files?.[0],
      version = ++transferVersion;
    input.value = '';
    if (!file) return;
    try {
      if (file.size > (privateFile ? 4_000_000 : 256)) throw Error();
      const text = await file.text();
      if (!panel.open || version !== transferVersion) return;
      if (!privateFile) {
        const payload: unknown = JSON.parse(text);
        if (
          !memoryRecord(payload, 'kind version code') ||
          payload.kind !== 'keykin.public' ||
          payload.version !== 1 ||
          typeof payload.code !== 'string'
        )
          throw Error();
        const character = decodeKin(payload.code);
        if (!character) throw Error();
        panel.close();
        selectedHandle = null;
        replaceData({ kind: 'pocket', pocket: character });
        return;
      }
      const draft = unpackCollection(text);
      const owner = draft.editions[draft.current - 1];
      confirmTransfer(
        'Replace the collection in this browser with ' +
          (owner ? owner.kin.name + ' · ' + draft.editions.length + ' edition(s)' : 'these play memories') +
          '? Your current recap will close.',
        () => {
          collection = draft;
          selectedHandle = null;
          selectHomeKin();
          if (owner) replaceData({ kind: 'pocket', pocket: owner.kin, editionId: owner.edition });
          else replaceData(demo());
          renderShelf();
          notice('Backup restored. Your collection is ready.');
        },
      );
    } catch {
      if (panel.open && version === transferVersion)
        notice(
          'Invalid ' +
            (privateFile ? 'private backup' : 'public Kin file') +
            '. Your collection is unchanged.',
        );
    }
  }
  $('memoryFile').onchange = () => void restore(true);
  $('appearanceFile').onchange = () => void restore(false);
  $('eraseMemories').onclick = () => {
    cancelTransfer();
    confirmTransfer(
      'Permanently erase this collection and all play memories from this browser? Your current recap will close.',
      async () => {
        panel.inert = true;
        const erased = await eraseMemories();
        selectedHandle = null;
        if (!landing() || D.kind !== 'demo') replaceData(demo(), false);
        panel.inert = false;
        renderShelf();
        notice(
          erased
            ? 'Memories erased. Private files you downloaded are separate.'
            : 'Could not erase the saved copy. Clear browser storage for this site.',
        );
      },
    );
  };
  $('rememberHere').onchange = async () => {
    const toggle = $('rememberHere');
    toggle.disabled = true;
    try {
      const next = toggle.checked;
      await memoryQueue;
      if (next) {
        localStorage.setItem(memoryKey, 'enabled');
        try {
          await memoryDB('save', serializeCollection(collection));
        } catch (error) {
          localStorage.removeItem(memoryKey);
          throw error;
        }
      } else {
        await memoryDB('clear');
        localStorage.removeItem(memoryKey);
      }
      keepCollection = next;
      persistCollection();
      notice(next ? 'Saved on this device.' : 'Saved copy removed. Memory stays in this tab.');
    } catch {
      notice('Could not change storage. Your collection is still available in this tab.');
    } finally {
      memoryStatus();
      toggle.disabled = false;
    }
  };
  panel.addEventListener(
    'close',
    () => {
      if (panel.open) return;
      cancelTransfer();
      clearShelfViews();
    },
    { signal: pageLife.signal },
  );
  document.querySelectorAll<HTMLButtonElement>('[data-memory]').forEach(
    (button) =>
      (button.onclick = () => {
        $('transfer').open = false;
        say('memoryNotice', '');
        renderShelf();
        openDialog(panel);
        panel.scrollTop = 0;
      }),
  );
  window.addEventListener(
    'storage',
    (event) => {
      if ((event.key === memoryKey || event.key === null) && event.newValue === null && keepCollection) {
        keepCollection = false;
        memoryStatus();
      }
    },
    { signal: pageLife.signal },
  );
  const source = D;
  try {
    const stored = localStorage.getItem(memoryKey) === 'enabled';
    const text = stored ? await memoryDB('read') : sessionStorage.getItem(memoryKey);
    if (pageLife.signal.aborted) return;
    if (D !== source) {
      memoryReady = true;
      visitKin();
      return;
    }
    if (text) collection = unpackCollection(text);
    keepCollection = stored;
  } catch {
    announce('Could not restore memory in this browser. This visit will use tab memory.');
  }
  memoryReady = true;
  const owner = latestEdition();
  if (owner) {
    selectHomeKin();
    if (!landing() && D.kind === 'demo') {
      replaceData({ kind: 'pocket', pocket: owner.kin, editionId: owner.edition });
      return;
    }
  }
  visitKin();
}

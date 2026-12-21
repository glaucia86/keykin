const landing = () => document.body.classList.contains('atHome');
const crew: Kin[] = ['ABR-MSA', 'A4N-MFB', 'AP9-EQV', 'APG-CDL', 'AE8-J8Q', 'AVP-2HZ'].map((code) => {
  const character = decodeKin(code);
  if (!character) throw Error('Invalid sample Kin Code.');
  return character;
});
let pal = 0,
  inView = true;
function openSetup(code = false) {
  const phone = matchMedia('(pointer:coarse), (max-width:770px)').matches;
  $('choosePanel').classList.toggle('phone', phone);
  $('choosePanel').classList.toggle('code', code);
  $('setup').showModal();
  $('setup').scrollTop = 0;
  if (code) $('kinInput').focus({ preventScroll: true });
}
function showDesk() {
  if (!landing()) return;
  document.body.classList.remove('atHome');
  $('exhibit').insertBefore(bg.canvas, $('artControls'));
  changed = true;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function showHome() {
  if (!$('home')) return;
  document.body.classList.add('atHome');
  $('demoToy').append(bg.canvas);
  since = -90;
  az = el = pointerX = pointerY = 0;
  changed = true;
  inView = true;
  if (location.hash !== '#together' && location.hash !== '#how')
    window.scrollTo({ top: 0, behavior: 'instant' });
}
function openCrew() {
  selectedHandle = null;
  replaceData({ kind: 'pocket', pocket: crew[pal] });
}
function initHome() {
  $('choosePanel').classList.toggle('phone', matchMedia('(pointer: coarse), (max-width:770px)').matches);
  $('fromPhone').onclick = () => {
    $('setup').close();
    openTwin();
  };
  $('make').onclick = () => openSetup();
  if (!$('home')) return;
  const closeNav = () => {
    $('links').classList.remove('expanded');
    $('mobileMenu').setAttribute('aria-expanded', 'false');
    $('mobileMenu').ariaLabel = 'Open navigation';
  };
  $('mobileMenu').onclick = () => {
    if ($('links').classList.contains('expanded')) closeNav();
    else {
      $('links').classList.add('expanded');
      $('mobileMenu').setAttribute('aria-expanded', 'true');
      $('mobileMenu').ariaLabel = 'Close navigation';
    }
  };
  $('links').onclick = closeNav;
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || !e.target.closest('.mast')) closeNav();
  });
  const stored = () => !isSample || !!gh;
  const studioLabel = () => {
    const label = $('demoDesk').firstChild;
    if (label) label.nodeValue = stored() ? 'My studio ' : 'Open studio ';
  };
  $('brand').onclick = () => {
    studioLabel();
    showHome();
  };
  $('create').onclick = $('lastCreate').onclick = () => openSetup();
  $('directCode').onclick = $('lastCode').onclick = () => openSetup(true);
  $('watchSample').onclick = () => {
    if (!noGpu) dynamicFilm();
  };
  $('demoDesk').onclick = () => {
    if (stored()) {
      showDesk();
      sync();
    } else openCrew();
  };
  $('playRush').onclick = () => $('arcade').click();
  $('homeBook').onclick = () => openAlbum();
  $('findTwin').onclick = () => openTwin();
  $('pressB').onclick = () => perform(1);
  $('pressS').onclick = () => perform(2);
  $('pressD').onclick = () => perform(3);
  const syncMotion = () => {
    $('stillness').innerHTML = frozen ? '[[filled/player-play]]' : '[[filled/player-pause]]';
    $('stillness').ariaLabel = frozen ? 'Resume idle motion' : 'Pause idle motion';
  };
  $('stillness').onclick = () => {
    $('pause').click();
    syncMotion();
  };
  syncMotion();
  document.addEventListener('keydown', (e) => {
    if (
      !landing() ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.repeat ||
      document.querySelector('dialog[open]')
    )
      return;
    if (e.key === 'Escape') {
      closeNav();
      return;
    }
    if (
      !inView ||
      (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
    )
      return;
    const keys = ['pressB', 'pressS', 'pressD'] as const;
    const i = ['b', 's', 'd'].indexOf(e.key.toLowerCase()),
      id = keys[i];
    if (id) {
      perform(i + 1);
      if (!reduceMotion.matches)
        $(id).animate([{ transform: 'translateY(4px)' }, { transform: 'translateY(0px)' }], {
          duration: 230,
        });
    }
  });
  const all = Array.from($('castKeys').querySelectorAll('button'));
  all.forEach(
    (button, i) =>
      (button.onclick = () => {
        pal = i;
        az = el = 0;
        changed = true;
        since = -90;
        all.forEach((btn, j) => btn.setAttribute('aria-pressed', String(i === j)));
        bg.canvas.ariaLabel = crew[pal].name + '. Tap to say hello. Drag to turn.';
        if (!reduceMotion.matches) perform(2);
        $('stage').scrollIntoView({ behavior: reduceMotion.matches ? 'instant' : 'smooth', block: 'center' });
      }),
  );
  const observer = new IntersectionObserver((entries) => {
    inView = entries[0]?.isIntersecting ?? false;
    changed = true;
  });
  observer.observe($('stage'));
  if (pocket() || location.hash === '#studio' || location.hash.startsWith('#kin=')) showDesk();
  if (!pocket() && location.hash !== '#studio' && !location.hash.startsWith('#kin=')) showHome();
  function routePreview() {
    if (document.querySelector('dialog[open]')) return;
    if (location.hash === '#duo') openTwin();
    if (location.hash === '#create') openSetup();
  }
  window.addEventListener('hashchange', routePreview);
  requestAnimationFrame(routePreview);
}
function landingFilm(): Snapshot {
  return {
    pocket: crew[pal],
    scope: '2026',
    badge: 'SAMPLE',
    all: true,
    index: -1,
    demoMode: true,
    start: '2026-01-01',
    cutoff: '2026-12-31',
    range: 'Jan 1 – Dec 31, 2026',
    total: 0,
    active: 0,
    days: 0,
    sessions: null,
    mix: null,
    levels: [],
    peak: -1,
    seed: 0,
    showNumbers: false,
    partial: false,
    facts: [],
    gh: null,
  };
}

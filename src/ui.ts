// Keep a page restored from the back/forward cache fully interactive.
const pageLife = new AbortController();
window.addEventListener(
  'pagehide',
  (event) => {
    if (!event.persisted) pageLife.abort();
  },
  { signal: pageLife.signal },
);

function announce(message: string) {
  say('announcements', message);
}

const icons = new Map(
  Array.from(
    $('icons').content.querySelectorAll('[data-icon]'),
    (slot) => [slot.getAttribute('data-icon'), slot.firstElementChild] as const,
  ),
);
function setIcon(button: Element, name: string) {
  const icon = icons.get(name);
  if (!icon) throw new Error('Missing icon ' + name);
  button.replaceChildren(icon.cloneNode(true));
}

const dialogSessions = new WeakMap<HTMLDialogElement, { life: AbortController; trigger: Element | null }>();
function dialogSignal(dialog: HTMLDialogElement) {
  const session = dialogSessions.get(dialog);
  if (!dialog.open || !session) throw Error('Dialog is closed.');
  return session.life.signal;
}

// Safari does not always focus a clicked button. Remember the initiating
// control through synchronous proxy clicks (e.g. the landing film button).
let clicked: HTMLElement | null = null;
document.addEventListener(
  'click',
  (event) => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    clicked = event.target.closest<HTMLElement>('button, a[href], [tabindex]');
    window.setTimeout(() => {
      clicked = null;
    }, 0);
  },
  { capture: true, signal: pageLife.signal },
);

function openDialog(dialog: HTMLDialogElement) {
  if (dialog.open) return;
  const opener = clicked ?? document.activeElement;
  // A dialog can close and immediately hand control to another, e.g.
  // cinema → save. Carry the original opener through that handoff.
  const previous = opener?.closest('dialog');
  const trigger = previous && !previous.open ? (dialogSessions.get(previous)?.trigger ?? opener) : opener;
  dialogSessions.get(dialog)?.life.abort();
  const life = new AbortController();
  dialogSessions.set(dialog, { life, trigger });
  const { signal } = life;
  pageLife.signal.addEventListener('abort', () => life.abort(), { signal });
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab' || event.defaultPrevented) return;
      const controls = [
        ...dialog.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, summary, a[href], [tabindex]',
        ),
      ].filter(
        (node) =>
          node.tabIndex >= 0 &&
          !node.matches(':disabled') &&
          node.getClientRects().length &&
          getComputedStyle(node).visibility === 'visible',
      );
      const index = controls.findIndex((node) => node === document.activeElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
      }
    },
    { signal },
  );
  dialog.addEventListener(
    'close',
    () => {
      if (dialog.open) return;
      life.abort();
      dialogSessions.delete(dialog);
      // Closing a dialog can immediately launch the next one.
      if (document.querySelector('dialog[open]')) return;
      const target =
        trigger instanceof HTMLElement &&
        trigger !== document.body &&
        trigger.getClientRects().length &&
        !trigger.matches(':disabled')
          ? trigger
          : landing()
            ? $('demoDesk')
            : $('make');
      target.focus({ preventScroll: true });
    },
    { signal },
  );
  dialog.showModal();
}

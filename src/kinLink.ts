// Build the public link from only the six-character Kin Code. Never inherit
// a preview host, private URL parameters, a filename or a GitHub handle.
function kinLink(character: Kin): string {
  return 'https://glaucia86.github.io/keykin/#kin=' + kinCode(character).replace('-', '');
}

function linkedKin(search: string, hash: string): Kin | undefined {
  // A malformed or duplicate fragment must not silently load a different legacy code.
  const fragment = new URLSearchParams(hash.slice(1));
  const source = fragment.has('kin') ? fragment : new URLSearchParams(search);
  const codes = source.getAll('kin');
  if (codes.length === 1 && /^[a-z\d]{3}-?[a-z\d]{3}$/i.test(codes[0])) return decodeKin(codes[0]);
}

// Consume the code once, including legacy ?kin= links. Preserve unrelated
// navigation and avoid rehydrating a visitor after the user clears the desk.
function clearKinLink() {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (!url.searchParams.has('kin') && !fragment.has('kin')) return;
  if (url.searchParams.has('kin')) url.searchParams.delete('kin');
  if (fragment.has('kin')) {
    fragment.delete('kin');
    url.hash = fragment.toString();
  }
  try {
    history.replaceState(history.state, '', url);
  } catch {
    // Some file:// viewers deny history changes. The studio is still usable.
  }
}

async function copyKinLink(button: HTMLButtonElement, url = kinLink(kin())): Promise<void> {
  const dialog = button.closest('dialog');
  const original = [...button.childNodes];
  button.disabled = true;
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = 'Link copied';
    window.setTimeout(() => {
      button.replaceChildren(...original);
      button.disabled = false;
    }, 1800);
  } catch {
    button.disabled = false;
    if (!dialog?.open || button.hidden) return;
    let field = dialog.querySelector<HTMLInputElement>('.manualKinLink');
    if (!field) {
      field = document.createElement('input');
      field.className = 'manualKinLink';
      field.setAttribute(
        'aria-label',
        button.id === 'copyArLink' ? 'Copy this AR link' : 'Copy this public Kin link',
      );
      field.readOnly = true;
      button.after(field);
      dialog.addEventListener('close', () => field?.remove(), { once: true });
    }
    field.value = url;
    field.focus();
    field.select();
  }
}

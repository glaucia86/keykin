// Build the public link from only the six-character Kin Code. Never inherit
// a preview host, private URL parameters, a filename or a GitHub handle.
function kinLink(character: Kin): string {
  return 'https://glaucia86.github.io/keykin/?kin=' + kinCode(character).replace('-', '');
}

function linkedKin(search: string, hash: string): Kin | undefined {
  const query = new URLSearchParams(search);
  const source = query.has('kin') ? query : new URLSearchParams(hash.slice(1));
  const codes = source.getAll('kin');
  if (codes.length === 1 && /^[a-z\d]{3}-?[a-z\d]{3}$/i.test(codes[0])) return decodeKin(codes[0]);
}

// Consume the code once, including legacy #kin= links. Preserve unrelated
// navigation and avoid rehydrating a visitor after the user clears the desk.
function clearKinLink() {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (!url.searchParams.has('kin') && !fragment.has('kin')) return;
  url.searchParams.delete('kin');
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

async function copyKinLink(button: HTMLButtonElement): Promise<void> {
  const dialog = button.closest('dialog');
  const url = kinLink(kin());
  const original = button.innerHTML;
  button.disabled = true;
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = 'Link copied';
    window.setTimeout(() => {
      button.innerHTML = original;
      button.disabled = false;
    }, 1800);
  } catch {
    button.disabled = false;
    if (!dialog?.open) return;
    let field = dialog.querySelector<HTMLInputElement>('.manualKinLink');
    if (!field) {
      field = document.createElement('input');
      field.className = 'manualKinLink';
      field.setAttribute('aria-label', 'Copy this public Kin link');
      field.readOnly = true;
      button.after(field);
      dialog.addEventListener('close', () => field?.remove(), { once: true });
    }
    field.value = url;
    field.focus();
    field.select();
  }
}

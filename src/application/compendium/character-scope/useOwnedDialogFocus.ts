import { useRef } from 'react';

/** A filtered row may unmount during the server read, before the save promise resolves. */
export function useOwnedDialogFocus(onlyOwned: boolean) {
  const trigger = useRef<HTMLButtonElement>(null);
  const filter = useRef<HTMLButtonElement | null>(null);
  const removing = useRef(false);

  function onOpenAutoFocus() {
    removing.current = false;
    filter.current = onlyOwned ? document.querySelector<HTMLButtonElement>('[data-character-owned-filter]') : null;
  }

  function onCloseAutoFocus(event: Event) {
    // Radix releases the focus trap here. Escape and ordinary saves go back to the trigger.
    const target = filter.current;
    if (!target?.isConnected || target.disabled || target.getAttribute('aria-checked') !== 'true') return;
    if (!removing.current && trigger.current?.isConnected && !trigger.current.disabled) return;
    event.preventDefault();
    target.focus();
  }

  async function trackRemoval(lastUse: boolean, save: Promise<boolean>) {
    removing.current = onlyOwned && lastUse;
    const saved = await save;
    if (!saved) removing.current = false;
    return saved;
  }

  return { trigger, onOpenAutoFocus, onCloseAutoFocus, trackRemoval };
}

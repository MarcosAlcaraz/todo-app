import { EllipsisVertical } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppearanceSelector } from './AppearanceSelector';
import { LanguageSelector } from './LanguageSelector';

/** Theme, colour and language behind one «⋮» button of the header. */
export function HeaderMenu() {
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Escape (back to the button) or a click outside closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div className="header-menu" ref={root}>
      <button
        type="button"
        ref={button}
        className="header-menu-button"
        aria-label={t('app.menu')}
        title={t('app.menu')}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        <EllipsisVertical size={20} aria-hidden="true" />
      </button>
      {/* Always mounted: the selector also applies the colour saved in the account. */}
      <div
        id={id}
        className="header-menu-panel"
        role="group"
        aria-label={t('app.menu')}
        hidden={!open}
      >
        <AppearanceSelector />
        <LanguageSelector />
      </div>
    </div>
  );
}

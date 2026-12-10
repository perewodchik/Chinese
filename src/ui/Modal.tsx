import { useEffect, useRef, type ReactNode } from 'react';
import { useFocusTrap } from './useFocusTrap';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

interface Props {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Enter confirms, when there is something to confirm */
  onConfirm?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** the screen's whole width, edge to edge: a picture shown as large as it can be */
  full?: boolean;
  /** on a phone, rise from the bottom edge as a sheet */
  sheet?: boolean;
}

/**
 * A dialog that closes on Escape and on a click outside it.
 *
 * It is drawn at the end of the document, not where it is used: inside a
 * page, the page's own box held it, and on a phone the tab bar under the page
 * covered its footer and the buttons in it.
 */
export function Modal({
  title,
  subtitle,
  onClose,
  onConfirm,
  children,
  footer,
  wide,
  full,
  sheet,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box);
  useEffect(() => {
    // Into the dialog on opening, unless something in it took focus itself.
    if (box.current && !box.current.contains(document.activeElement)) box.current.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // Enter in a textarea is a newline, not a confirmation.
      if (e.key === 'Enter' && onConfirm) {
        const el = document.activeElement;
        if (!(el instanceof HTMLTextAreaElement)) onConfirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onConfirm]);

  return createPortal(
    <div className={`modal-scrim${sheet ? ' as-sheet' : ''}${full ? ' as-full' : ''}`} onClick={onClose} role="presentation">
      <div
        ref={box}
        tabIndex={-1}
        className={`modal${wide ? ' wide' : ''}${full ? ' full' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <div className="grow" style={{ minWidth: 0 }}>
            <h2>{title}</h2>
            {subtitle && (
              <p className="small muted" style={{ margin: '2px 0 0' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

import { useEffect, useRef, type KeyboardEvent } from 'react';
import { ArrowLeft } from 'lucide-react';

import RouteFields, { type RouteFieldsProps } from '@/components/trip/RouteFields';

type Props = RouteFieldsProps & {
  onClose: () => void;
};

const FOCUSABLE =
  'button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

/** Full-screen route editor for phones: both fields, swap, and place-type shortcuts. */
export default function RouteEditor({ onClose, ...fields }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Move focus in on open and give it back to whatever opened the editor on close.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => opener?.focus();
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const items = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      ref={dialogRef}
      className="sp-editor"
      role="dialog"
      aria-modal="true"
      aria-label="Plan your route"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <div className="sp-editor-bar">
        <button type="button" className="sp-icon-btn" onClick={onClose} aria-label="Back to the map">
          <ArrowLeft aria-hidden="true" />
        </button>
        <h2>Plan your route</h2>
      </div>
      <div className="sp-editor-body">
        <RouteFields {...fields} />
      </div>
    </div>
  );
}

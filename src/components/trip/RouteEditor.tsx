import { useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';

import RouteFields, { type RouteFieldsProps } from '@/components/trip/RouteFields';

type Props = RouteFieldsProps & {
  onClose: () => void;
};

/** Full-screen route editor for phones: both fields, swap, and place-type shortcuts. */
export default function RouteEditor({ onClose, ...fields }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <div
      ref={dialogRef}
      className="sp-editor"
      role="dialog"
      aria-modal="true"
      aria-label="Plan your route"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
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

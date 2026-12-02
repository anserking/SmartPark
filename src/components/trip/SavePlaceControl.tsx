import { useState } from 'react';
import { Bookmark, Briefcase, Home } from 'lucide-react';

import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import type { SavedSlot } from '@/lib/savedPlaces';
import type { Destination } from '@/types/smartpark';

const slots: { slot: SavedSlot; label: string; Icon: typeof Home }[] = [
  { slot: 'home', label: 'Home', Icon: Home },
  { slot: 'work', label: 'Work', Icon: Briefcase },
];

type Props = {
  destination: Destination;
};

/** Saves the destination as Home or Work. Only the Google place ID is kept, in this browser. */
export default function SavePlaceControl({ destination }: Props) {
  const { state, saveAs, clearSaved } = useSavedPlaces();
  const [open, setOpen] = useState(false);
  const placeId = destination.placeId;
  // Places without a Google ID (a pinned point, a swapped start) cannot be looked up again.
  if (!placeId) return null;

  const savedAs = slots.filter(({ slot }) => state.saved[slot] === placeId);
  return (
    <div className="sp-save">
      <button
        type="button"
        className="sp-icon-btn sp-icon-btn--small"
        aria-expanded={open}
        aria-label={
          savedAs.length > 0
            ? `Saved as ${savedAs.map(({ label }) => label).join(' and ')}. Change saved place`
            : 'Save this place as Home or Work'
        }
        title="Save as Home or Work"
        onClick={() => setOpen((value) => !value)}
      >
        <Bookmark aria-hidden="true" fill={savedAs.length > 0 ? 'currentColor' : 'none'} />
      </button>
      {open && (
        <div className="sp-save-menu" role="group" aria-label="Save this place as">
          {slots.map(({ slot, label, Icon }) => {
            const active = state.saved[slot] === placeId;
            return (
              <button
                key={slot}
                type="button"
                className="sp-chip"
                aria-pressed={active}
                onClick={() => (active ? clearSaved(slot) : saveAs(slot, placeId))}
              >
                <Icon aria-hidden="true" />
                {active ? `${label} · saved` : `Save as ${label}`}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

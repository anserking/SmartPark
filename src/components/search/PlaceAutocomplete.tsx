import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Loader2, MapPin, Search } from 'lucide-react';

import { searchDestinations } from '@/services/destinations';
import type { Coordinate, Destination } from '@/types/smartpark';

const MINIMUM_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;

type Props = {
  /** Class that identifies the field for layout, e.g. the route-line dot. */
  className: string;
  label: string;
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Text of the already chosen place; the search stays quiet while `value` equals it. */
  selectedName?: string | null;
  onPick: (place: Destination) => void;
  bias?: Coordinate | null;
  disabled?: boolean;
  /** Names the field in screen-reader labels, e.g. "destinations" or "starting places". */
  subject: string;
  /** Keep the label for screen readers only (the field has its own visible context). */
  hideLabel?: boolean;
  children?: ReactNode;
};

/** Debounced, keyboard-accessible place search used for both route endpoints. */
export default function PlaceAutocomplete({
  className,
  label,
  placeholder,
  value,
  onValueChange,
  selectedName,
  onPick,
  bias,
  disabled = false,
  subject,
  hideLabel = false,
  children,
}: Props) {
  const id = useId();
  const [results, setResults] = useState<Destination[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = value.trim();
  const biasLatitude = bias?.latitude;
  const biasLongitude = bias?.longitude;

  useEffect(() => {
    if (disabled || query.length < MINIMUM_QUERY_LENGTH || query === selectedName) {
      setResults([]);
      setIsLoading(false);
      setError(null);
      setIsOpen(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        const found = await searchDestinations(query, {
          bias:
            biasLatitude !== undefined && biasLongitude !== undefined
              ? { latitude: biasLatitude, longitude: biasLongitude }
              : undefined,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResults(found);
          setActiveIndex(-1);
          setIsOpen(true);
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setResults([]);
          setError(
            cause instanceof Error ? cause.message : `Search for ${subject} is unavailable. Try again.`,
          );
          setIsOpen(true);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, selectedName, biasLatitude, biasLongitude, disabled, subject]);

  const choose = (place: Destination) => {
    onPick(place);
    setResults([]);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (!isOpen || results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1));
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      choose(results[activeIndex]);
    }
  };

  const listboxId = `${id}-list`;
  const showList = isOpen && query.length >= MINIMUM_QUERY_LENGTH;

  return (
    <div className={`sp-field ${className}`}>
      <label htmlFor={`${id}-input`} className={`sp-field-label${hideLabel ? ' sr-only' : ''}`}>
        {label}
      </label>
      <div className="sp-input-wrap">
        <Search aria-hidden="true" className="sp-input-icon" />
        <input
          id={`${id}-input`}
          className="sp-input"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          disabled={disabled}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-activedescendant={activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
          onChange={(event) => {
            onValueChange(event.target.value);
            setResults([]);
            setError(null);
            setActiveIndex(-1);
            setIsLoading(event.target.value.trim().length >= MINIMUM_QUERY_LENGTH);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (query.length >= MINIMUM_QUERY_LENGTH && query !== selectedName) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {isLoading && (
          <Loader2 aria-label={`Searching ${subject}`} className="sp-input-spinner sp-spin" />
        )}
      </div>
      {showList && (
        <ul id={listboxId} role="listbox" aria-label={`Suggested ${subject}`} className="sp-listbox">
          {error ? (
            <li role="alert" className="sp-listbox-note sp-listbox-note--error">
              {error}
            </li>
          ) : !isLoading && results.length === 0 ? (
            <li className="sp-listbox-note">No matching places found.</li>
          ) : (
            results.map((place, index) => (
              <li key={place.id} role="presentation">
                <button
                  id={`${id}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  className="sp-option-row"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(place)}
                >
                  <MapPin aria-hidden="true" />
                  <span>
                    <strong>{place.name}</strong>
                    {place.address && <small>{place.address}</small>}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {children}
    </div>
  );
}

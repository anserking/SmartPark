import {
  forwardRef,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

export type SheetSnap = 'peek' | 'half' | 'full';
export type SheetHeights = Record<SheetSnap, number>;

const ORDER: SheetSnap[] = ['peek', 'half', 'full'];
const DRAG_THRESHOLD_PX = 5;
// Faster than this (px per ms) and the sheet moves one step instead of settling on the nearest.
const FLICK_VELOCITY = 0.4;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function settle(heights: SheetHeights, from: SheetSnap, height: number, velocity: number): SheetSnap {
  if (Math.abs(velocity) > FLICK_VELOCITY) {
    const step = velocity < 0 ? 1 : -1; // dragging up grows the sheet
    return ORDER[clamp(ORDER.indexOf(from) + step, 0, ORDER.length - 1)];
  }
  return ORDER.reduce((best, candidate) =>
    Math.abs(heights[candidate] - height) < Math.abs(heights[best] - height) ? candidate : best,
  );
}

type Props = {
  /** Phone layout: a docked sheet with three snap heights. Off: a plain side panel. */
  draggable: boolean;
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  heights: SheetHeights;
  /** Size to the content instead of snapping (guidance while navigating). */
  fitContent?: boolean;
  label: string;
  header?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
};

/**
 * The parking/journey panel. On a phone it docks to the bottom and can be dragged
 * between peek, half and full height; elsewhere it fills the side column.
 */
const BottomSheet = forwardRef<HTMLElement, Props>(function BottomSheet(
  { draggable, snap, onSnapChange, heights, fitContent = false, label, header, footer, children },
  ref,
) {
  const canDrag = draggable && !fitContent;
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const dragRef = useRef<{
    startY: number;
    startHeight: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    height: number;
    dragging: boolean;
    onHandle: boolean;
  } | null>(null);
  // A tap on the handle toggles the sheet itself (the captured pointer stops the button
  // from receiving the click), so the button's own click must be ignored right after.
  const ignoreClick = useRef(false);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!canDrag || event.button > 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const onHandle = !!target?.closest('.sp-sheet-handle');
    // Other controls in the header (such as Save) must keep receiving their own clicks.
    if (target?.closest('button, a, input, select, textarea') && !onHandle) return;
    dragRef.current = {
      startY: event.clientY,
      startHeight: heights[snap],
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
      height: heights[snap],
      dragging: false,
      onHandle,
    };
    // Capture from the start: a fast mouse drag can leave the grip before the first move.
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = event.clientY - drag.startY;
    if (!drag.dragging) {
      if (Math.abs(delta) < DRAG_THRESHOLD_PX) return;
      drag.dragging = true;
    }
    const elapsed = event.timeStamp - drag.lastTime;
    if (elapsed > 0) drag.velocity = (event.clientY - drag.lastY) / elapsed;
    drag.lastY = event.clientY;
    drag.lastTime = event.timeStamp;
    drag.height = clamp(drag.startHeight - delta, heights.peek, heights.full);
    setDragHeight(drag.height);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (!drag.dragging) {
      if (drag.onHandle && event.type === 'pointerup') {
        ignoreClick.current = true;
        window.setTimeout(() => {
          ignoreClick.current = false;
        }, 100);
        toggle();
      }
      return;
    }
    setDragHeight(null);
    onSnapChange(settle(heights, snap, drag.height, drag.velocity));
  };

  const toggle = () => onSnapChange(snap === 'half' ? 'full' : 'half');

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = ORDER.indexOf(snap);
    if (event.key === 'ArrowUp' && index < ORDER.length - 1) {
      event.preventDefault();
      onSnapChange(ORDER[index + 1]);
    } else if (event.key === 'ArrowDown' && index > 0) {
      event.preventDefault();
      onSnapChange(ORDER[index - 1]);
    }
  };

  const classes = [
    'sp-sheet',
    canDrag ? 'sp-sheet--snap' : '',
    fitContent ? 'sp-sheet--fit' : '',
    dragHeight !== null ? 'is-dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <aside
      ref={ref}
      aria-label={label}
      className={classes}
      style={canDrag ? { height: dragHeight ?? heights[snap] } : undefined}
    >
      {canDrag ? (
        <div
          className="sp-sheet-grip"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <button
            type="button"
            className="sp-sheet-handle"
            aria-label={snap === 'full' ? 'Collapse the parking sheet' : 'Expand the parking sheet'}
            aria-expanded={snap !== 'peek'}
            onClick={() => {
              if (!ignoreClick.current) toggle();
            }}
            onKeyDown={handleKeyDown}
          >
            <span />
          </button>
          {header}
        </div>
      ) : (
        header
      )}
      {children}
      {footer}
    </aside>
  );
});

export default BottomSheet;

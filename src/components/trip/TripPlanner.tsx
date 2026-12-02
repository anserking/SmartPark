import { Navigation, PanelLeftClose } from 'lucide-react';

import RouteFields, { type RouteFieldsProps } from '@/components/trip/RouteFields';

type Props = RouteFieldsProps & {
  onCollapse: () => void;
  /** Once a destination is chosen the title block shrinks to leave room for parking results. */
  compact: boolean;
};

/** Desktop side panel header and route fields. */
export default function TripPlanner({ onCollapse, compact, ...fields }: Props) {
  return (
    <section aria-label="Trip planner" className={`sp-planner${compact ? ' sp-planner--compact' : ''}`}>
      <div className="sp-planner-heading">
        <div>
          <p className="sp-eyebrow">SMARTPARK · KARACHI</p>
          <h1>Park closer. Get there easier.</h1>
          <p className="sp-planner-subtitle">
            Find a place near your destination, then drive and walk with one route.
          </p>
        </div>
        <div className="sp-planner-tools">
          <span className="sp-planner-symbol" aria-hidden="true">
            <Navigation />
          </span>
          <button
            type="button"
            className="sp-icon-btn"
            onClick={onCollapse}
            aria-label="Hide the side panel"
            title="Hide the side panel"
          >
            <PanelLeftClose aria-hidden="true" />
          </button>
        </div>
      </div>
      <RouteFields {...fields} />
    </section>
  );
}

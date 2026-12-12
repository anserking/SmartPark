import { WifiOff } from 'lucide-react';

import { useOnlineStatus } from '@/hooks/useOnlineStatus';

/** Tells the user why search and routes fail while the device has no connection. */
export default function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <p role="status" className="sp-offline">
      <WifiOff aria-hidden="true" />
      You’re offline. Search, parking and routes need a connection.
    </p>
  );
}

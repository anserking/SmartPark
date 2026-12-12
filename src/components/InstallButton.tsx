import { Download } from 'lucide-react';

import { useInstallPrompt } from '@/hooks/useInstallPrompt';

type Props = {
  className?: string;
};

/** Offers to install SmartPark when the browser allows it; renders nothing otherwise. */
export default function InstallButton({ className = '' }: Props) {
  const { available, install } = useInstallPrompt();
  if (!available) return null;
  return (
    <button type="button" className={className} onClick={() => void install()}>
      <Download aria-hidden="true" />
      Install app
    </button>
  );
}

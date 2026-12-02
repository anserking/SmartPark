import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from 'lucide-react';

const order = ['system', 'light', 'dark'] as const;
type Choice = (typeof order)[number];

const labels: Record<Choice, string> = { system: 'System', light: 'Light', dark: 'Dark' };
const icons = { system: Monitor, light: Sun, dark: Moon } as const;

/** Cycles System → Light → Dark. The choice is remembered by next-themes. */
export default function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const current: Choice = order.includes(theme as Choice) ? (theme as Choice) : 'system';
  const next = order[(order.indexOf(current) + 1) % order.length];
  const Icon = icons[current];

  return (
    <button
      type="button"
      className="sp-theme-switch"
      onClick={() => setTheme(next)}
      aria-label={`Theme: ${labels[current]}. Switch to ${labels[next]}.`}
      title={`Theme: ${labels[current]}`}
    >
      <Icon aria-hidden="true" />
      <span>{labels[current]}</span>
    </button>
  );
}

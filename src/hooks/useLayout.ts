import { useEffect, useState, type RefObject } from 'react';

/** True while the CSS media query matches. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Inner height of the window in pixels, kept current on resize. */
export function useViewportHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const update = () => setHeight(window.innerHeight);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return height;
}

/** Height of an element in pixels, kept current with a ResizeObserver. 0 when absent. */
export function useElementHeight(ref: RefObject<HTMLElement | null>, watch: unknown): number {
  const [height, setHeight] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `watch` re-attaches the observer when the element mounts or unmounts
  useEffect(() => {
    const element = ref.current;
    if (!element) {
      setHeight(0);
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      setHeight(Math.round(entry.borderBoxSize?.[0]?.blockSize ?? element.offsetHeight));
    });
    observer.observe(element);
    setHeight(element.offsetHeight);
    return () => observer.disconnect();
  }, [ref, watch]);
  return height;
}

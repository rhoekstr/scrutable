// A dashboard inside a React, Vue or Svelte component, from the settings that component has.
// In React: useEffect(() => mount(place.current!, spec), [spec]), with `spec` made outside the component or with useMemo.
import { dashboard, type DashboardSpec } from "@awrylabs/scrutable";

/** Draws a dashboard, and gives back what removes it. That's safe to call at any time, even before the charts are there. */
export function mount(element: HTMLElement, spec: DashboardSpec): () => void {
  let isGone = false, remove = () => {};
  dashboard(element, spec).then(board => { if (isGone) board.remove(); else remove = board.remove; }, error => {
    if (error.name !== "AbortError") throw error; // That one only says a newer dashboard took its place.
  });
  return () => { isGone = true; remove(); };
}

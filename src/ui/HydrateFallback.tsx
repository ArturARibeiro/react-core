/**
 * Shown while the first route chunk loads. Hosts should style `.zovuh-splash`
 * (or replace this component via ApplicationOptions).
 */
export function HydrateFallback() {
  return (
    <div className="zovuh-splash" role="status" aria-live="polite">
      <span className="zovuh-splash__spinner" aria-hidden />
    </div>
  );
}

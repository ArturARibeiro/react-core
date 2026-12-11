/**
 * Default styles live behind `:where()`, which has zero specificity: any host rule for
 * `.zovuh-splash` / `.zovuh-splash__spinner` wins without `!important`.
 */
const styles = `
:where(.zovuh-splash){display:flex;min-height:100%;flex:1;align-items:center;justify-content:center}
:where(.zovuh-splash__spinner){width:1.75rem;height:1.75rem;border:3px solid currentColor;border-right-color:transparent;border-radius:50%;opacity:.5;animation:zovuh-spin .8s linear infinite}
@keyframes zovuh-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){:where(.zovuh-splash__spinner){animation-duration:2.4s}}
`;

/**
 * Shown while the first route chunk loads. Works without any CSS from the host; style
 * `.zovuh-splash` and `.zovuh-splash__spinner` to change it, or replace the component
 * through `ApplicationOptions.HydrateFallback`.
 */
export function HydrateFallback() {
  return (
    <div className="zovuh-splash" role="status" aria-live="polite">
      <style>{styles}</style>
      <span className="zovuh-splash__spinner" aria-hidden />
    </div>
  );
}

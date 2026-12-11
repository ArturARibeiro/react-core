import type {CSSProperties, ReactNode} from "react";

import type {ApplicationSnapshot} from "@zovuh/react-core/diagnostics";

const panel: CSSProperties = {
  position: "fixed",
  right: 12,
  bottom: 12,
  zIndex: 40,
  width: 320,
  maxHeight: "70vh",
  overflow: "auto",
  margin: 0,
  padding: "12px 14px",
  borderRadius: 10,
  background: "rgba(15, 23, 42, 0.94)",
  color: "#e2e8f0",
  font: "12px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  boxShadow: "0 10px 30px rgba(0, 0, 0, 0.28)",
};

const heading: CSSProperties = {
  margin: "10px 0 4px",
  fontSize: 11,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#94a3b8",
};

/** Debug panel of the build snapshot: module graph, boot timings, route owners. */
export function DiagnosticsOverlay({snapshot}: {snapshot: ApplicationSnapshot}) {
  return (
    <aside data-zovuh-diagnostics="" style={panel} aria-label="Application diagnostics">
      <strong>zovuh diagnostics</strong>
      <Section title="Modules">
        {snapshot.modules.length === 0 ? (
          "none"
        ) : (
          <ul style={list}>
            {snapshot.modules.map((module) => (
              <li key={module.id}>
                {module.enabled ? module.id : `${module.id} (off)`}
                {module.dependsOn.length > 0 ? ` ← ${module.dependsOn.join(", ")}` : ""}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Boot">
        {snapshot.boot.length === 0 ? (
          "none"
        ) : (
          <ul style={list}>
            {snapshot.boot.map((timing, index) => (
              <li key={`${timing.phase}:${timing.owner}:${index}`}>
                {timing.phase} {timing.owner} {timing.ms.toFixed(2)}ms
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Routes">
        {snapshot.routes.length === 0 ? (
          "none"
        ) : (
          <ul style={list}>
            {snapshot.routes.map((route) => (
              <li key={route.path}>
                {route.path} · {route.owner}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </aside>
  );
}

const list: CSSProperties = {margin: 0, paddingLeft: 16};

function Section({title, children}: {title: string; children: ReactNode}) {
  return (
    <section>
      <h2 style={heading}>{title}</h2>
      {children}
    </section>
  );
}

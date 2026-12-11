import {AppError} from "@zovuh/react-core/error";

/**
 * Shown when the application cannot be built. i18n may not exist at this point,
 * so the copy is fixed English; hosts may replace via `renderBootFailure`.
 */
export function BootFailure({error, showDetails = false}: {error: unknown; showDetails?: boolean}) {
  const code = error instanceof AppError ? error.code : "boot_failed";

  return (
    <main
      role="alert"
      style={{
        display: "flex",
        minHeight: "100%",
        flex: 1,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "1rem",
        textAlign: "center",
      }}
    >
      <h1 style={{fontSize: "1.25rem", fontWeight: 600}}>The application failed to start.</h1>
      <p style={{fontSize: "0.875rem", opacity: 0.7}}>Code: {code}</p>
      {showDetails ? (
        <pre style={{maxWidth: "100%", overflow: "auto", textAlign: "left", fontSize: "0.75rem"}}>
          {describe(error)}
        </pre>
      ) : null}
      <button type="button" style={{textDecoration: "underline"}} onClick={() => window.location.reload()}>
        Try again
      </button>
    </main>
  );
}

function describe(error: unknown): string {
  const lines: string[] = [];
  let current: unknown = error;

  while (current instanceof Error) {
    lines.push(`${current.name}: ${current.message}`);
    current = current.cause;
  }

  return lines.length > 0 ? lines.join("\n  caused by ") : String(error);
}

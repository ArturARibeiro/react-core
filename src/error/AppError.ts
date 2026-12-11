export type AppErrorOptions = {
  /** Underlying error that caused this one. */
  cause?: unknown;
};

/**
 * Error with a stable, machine-readable `code` (e.g. `"route_duplicated"`).
 * `message` is for humans and may change; branch on `code`.
 */
export class AppError extends Error {
  readonly code: string;

  constructor(code: string, message: string = code, options: AppErrorOptions = {}) {
    super(message, {cause: options.cause});
    this.name = "AppError";
    this.code = code;
  }
}

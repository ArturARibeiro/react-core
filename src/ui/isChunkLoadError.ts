const MESSAGES = [
  // Vite / native ESM: Chrome, Firefox, Safari.
  /dynamically imported module/i,
  /importing a module script failed/i,
  // webpack / Next / Rspack.
  /loading (css )?chunk [\w./-]+ failed/i,
];

/** True when a lazy `import()` failed, typically because a deploy replaced the chunk. */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return error.name === "ChunkLoadError" || MESSAGES.some((pattern) => pattern.test(error.message));
}

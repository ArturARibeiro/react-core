import {matchPath} from "react-router";

/** Trims blanks and trailing slashes; the root stays `"/"`. */
export function normalizePath(path: string): string {
  const trimmed = path.trim().replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** Joins a parent path and a child segment with exactly one slash between them. */
export function joinPath(parent: string, child: string): string {
  return normalizePath(`${parent.replace(/\/+$/, "")}/${child.replace(/^\/+/, "")}`);
}

/** Drops the query string and the hash, then normalizes: `"/news/42/?a=1#x"` becomes `"/news/42"`. */
export function pathnameOf(location: string): string {
  return normalizePath(location.split(/[?#]/, 1)[0] ?? "");
}

/** True for patterns with `:param` or `*` segments. */
export function isDynamicPath(path: string): boolean {
  return /[:*]/.test(path);
}

/** Finds the pattern in `patterns` that matches the concrete `pathname`, if any. */
export function matchPattern(patterns: Iterable<string>, pathname: string): string | undefined {
  for (const pattern of patterns) {
    if (matchPath({path: pattern, end: true}, pathname)) {
      return pattern;
    }
  }
  return undefined;
}

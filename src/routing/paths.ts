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

type IndexedPattern = {readonly pattern: string; readonly order: number};

/** First path segment, lower-cased because route matching ignores case. */
function headOf(path: string): string {
  return (path.split("/", 2)[1] ?? "").toLowerCase();
}

/**
 * Builds a function that finds the pattern matching a concrete pathname. Patterns are grouped
 * by their first segment when that segment is static, so a lookup only tries the few patterns
 * that can match instead of compiling every pattern of every module. Among the candidates the
 * earliest pattern wins, exactly as a linear scan would.
 */
export function createPatternMatcher(patterns: Iterable<string>): (pathname: string) => string | undefined {
  const byHead = new Map<string, IndexedPattern[]>();
  const loose: IndexedPattern[] = [];
  let order = 0;

  for (const pattern of patterns) {
    const entry = {pattern, order: order++};
    const head = headOf(pattern);
    if (/[:*]/.test(head)) {
      loose.push(entry);
    } else {
      const bucket = byHead.get(head);
      if (bucket) {
        bucket.push(entry);
      } else {
        byHead.set(head, [entry]);
      }
    }
  }

  const none: IndexedPattern[] = [];

  return (pathname) => {
    const own = byHead.get(headOf(pathname)) ?? none;
    let a = 0;
    let b = 0;

    while (a < own.length || b < loose.length) {
      const takeOwn = b >= loose.length || (a < own.length && (own[a] as IndexedPattern).order < (loose[b] as IndexedPattern).order);
      const {pattern} = takeOwn ? (own[a++] as IndexedPattern) : (loose[b++] as IndexedPattern);
      if (matchPath({path: pattern, end: true}, pathname)) {
        return pattern;
      }
    }
    return undefined;
  };
}

/** Finds the pattern in `patterns` that matches the concrete `pathname`, if any. */
export function matchPattern(patterns: Iterable<string>, pathname: string): string | undefined {
  return createPatternMatcher(patterns)(pathname);
}

/** True when `pathname` is `prefix` or a path under it (`/news` matches `/news` and `/news/1`). */
export function pathUnderPrefix(pathname: string, prefix: string): boolean {
  const path = normalizePath(pathname);
  const base = normalizePath(prefix);
  return path === base || path.startsWith(`${base}/`);
}

/**
 * Whether two prefixes overlap (either equals the other or one is an ancestor). Distinct
 * lazy modules must not share overlapping `routePrefixes`.
 */
export function prefixesOverlap(a: string, b: string): boolean {
  return pathUnderPrefix(a, b) || pathUnderPrefix(b, a);
}

const MAX_DETAIL_LENGTH = 200;
const MASK = '***';

/**
 * Best-effort masking of secrets in text that is about to be shown on the dashboard. It cannot recognise every secret
 * (a bare password in a custom argument position has no marker), so the detail is also clipped and never persisted.
 */
const MASKING_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // Authorization headers: keep the scheme, hide the credential.
  [/\b(authorization\s*[:=]\s*)(bearer|basic|token)\s+[^\s'"]+/gi, `$1$2 ${MASK}`],
  [/\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${MASK}`],
  // user:password@host inside URLs.
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, `$1${MASK}@`],
  // --password foo, --token=foo, -p style long flags for credentials.
  [
    /(--?(?:password|passwd|pwd|pass|token|secret|api[-_]?key|apikey|access[-_]?key|client[-_]?secret|auth)(?:[=\s]+))(?:"[^"]*"|'[^']*'|[^\s]+)/gi,
    `$1${MASK}`,
  ],
  // NAME=value where the name looks like a credential (env assignments, query strings, json-ish "key": "value").
  [
    /\b([A-Za-z0-9_.-]*(?:password|passwd|secret|token|api[_-]?key|apikey|access[_-]?key|private[_-]?key|credential|auth)[A-Za-z0-9_.-]*)(['"]?\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s&;,]+)/gi,
    `$1$2${MASK}`,
  ],
  // curl -u user:pass, -H 'X-Api-Key: ...'
  [/(\s-u\s+)[^\s]+/g, `$1${MASK}`],
  [/(x-[a-z-]*(?:key|token|secret|auth)[a-z-]*\s*:\s*)[^\s'"]+/gi, `$1${MASK}`],
  // Well-known token shapes, whatever precedes them.
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, MASK],
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g, MASK],
  [/\bAKIA[0-9A-Z]{16}\b/g, MASK],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, MASK],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, MASK],
  [/\bfk-[A-Za-z0-9_-]{16,}\b/g, MASK],
];

export function redactSecrets(text: string): string {
  return MASKING_RULES.reduce(
    (current, [pattern, replacement]) => current.replace(pattern, replacement),
    text,
  );
}

function clip(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

/** Collapse whitespace (multi-line scripts become one line), mask secrets, then clip. Redaction runs before clipping so a cut can never leave half a secret. */
export function toDetail(text: unknown, limit: number = MAX_DETAIL_LENGTH): string | undefined {
  if (typeof text !== 'string') {
    return undefined;
  }
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine ? clip(redactSecrets(oneLine), limit) : undefined;
}

/** Query strings often carry tokens, so only the origin and path of a URL are kept. */
export function toUrlDetail(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url.trim()) {
    return undefined;
  }
  try {
    const parsed = new URL(url.trim());
    const shown = `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.search ? '?…' : ''}`;
    return toDetail(shown);
  } catch {
    return toDetail(url.split('?')[0]);
  }
}

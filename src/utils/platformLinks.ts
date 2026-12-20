/**
 * Universal link, clipboard, and share helpers engineered for Samsung Galaxy A14
 * (Samsung Internet / Android WebView), Android Oreo (8.0+, Chrome 60+), and iOS Safari.
 */

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  // Allow strictly http/https URLs; block javascript:, data:, vbscript:, file:, etc.
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export interface ParsedSyncInput {
  kind: 'instant' | 'code' | 'invalid';
  value: string;
}

/**
 * Extracts either an instant sync token (?s= / #s= / sb: token) or a cloud share
 * code (?sync= / #sync= / bare 6-32 char code) from any pasted link, hash fragment,
 * or raw text copied from SMS, WhatsApp, or Samsung Notes.
 */
export function parseSyncInput(raw: string): ParsedSyncInput {
  const trimmed = (raw || '').trim();
  if (!trimmed) return {kind: 'invalid', value: ''};

  // Direct instant token prefix (e.g. sb:3:..., sb:2:...)
  if (/^sb:[123]:/i.test(trimmed)) {
    return {kind: 'instant', value: trimmed};
  }

  // Full URL or relative query/hash string
  if (
    trimmed.indexOf('://') !== -1 ||
    trimmed.indexOf('?s=') !== -1 ||
    trimmed.indexOf('&s=') !== -1 ||
    trimmed.indexOf('#s=') !== -1 ||
    trimmed.indexOf('?sync=') !== -1 ||
    trimmed.indexOf('&sync=') !== -1 ||
    trimmed.indexOf('#sync=') !== -1
  ) {
    const extracted = extractSyncFromUrlLike(trimmed);
    if (extracted) return extracted;
  }

  // Bare share code (6–32 alphanumeric / _ / -)
  const upperCode = trimmed.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (
    trimmed.length >= 6 &&
    trimmed.length <= 32 &&
    upperCode.length === trimmed.replace(/\s+/g, '').length &&
    /^[A-Z0-9_-]+$/.test(upperCode)
  ) {
    return {kind: 'code', value: upperCode};
  }

  // Raw base64url token pasted directly without query param
  if (/^[A-Za-z0-9\-_]{24,2048}$/.test(trimmed)) {
    return {kind: 'instant', value: trimmed};
  }

  return {kind: 'invalid', value: ''};
}

function readParamFromString(segment: string, key: string): string | null {
  if (!segment) return null;
  const clean = segment.replace(/^[?#]/, '');
  const parts = clean.split('&');
  for (let i = 0; i < parts.length; i++) {
    const eqIdx = parts[i].indexOf('=');
    if (eqIdx === -1) continue;
    const k = decodeSafe(parts[i].slice(0, eqIdx));
    if (k === key) {
      return decodeSafe(parts[i].slice(eqIdx + 1));
    }
  }
  return null;
}

function decodeSafe(val: string): string {
  try {
    return decodeURIComponent(val.replace(/\+/g, ' '));
  } catch {
    return val;
  }
}

export function extractSyncFromUrlLike(urlStr: string): ParsedSyncInput | null {
  if (!urlStr) return null;

  let search = '';
  let hash = '';

  const hashIdx = urlStr.indexOf('#');
  const beforeHash = hashIdx === -1 ? urlStr : urlStr.slice(0, hashIdx);
  if (hashIdx !== -1) {
    hash = urlStr.slice(hashIdx + 1);
  }

  const qIdx = beforeHash.indexOf('?');
  if (qIdx !== -1) {
    search = beforeHash.slice(qIdx + 1);
  }

  const sToken =
    readParamFromString(search, 's') || readParamFromString(hash, 's');
  if (sToken && sToken.length >= 12) {
    return {kind: 'instant', value: sToken};
  }

  const syncCode =
    readParamFromString(search, 'sync') || readParamFromString(hash, 'sync');
  if (syncCode) {
    const clean = syncCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (clean.length >= 6 && clean.length <= 32) {
      return {kind: 'code', value: clean};
    }
  }

  return null;
}

/**
 * Extracts sync parameters from current window.location supporting both standard
 * query strings (?s= / ?sync=) and hash fragments (#s= / #sync=) for older Android
 * Oreo WebViews, Samsung Internet, and chat apps that rewrite query strings.
 */
export function extractSyncFromWindowLocation(): ParsedSyncInput | null {
  if (typeof window === 'undefined' || !window.location) return null;
  const combined =
    (window.location.search || '') + (window.location.hash || '');
  return extractSyncFromUrlLike(combined);
}

/**
 * Copy helper compatible with Android Oreo (Chrome 60+), Samsung Galaxy A14
 * (Samsung Internet / WebView), and iOS Safari (12+). Falls back to an offscreen
 * textarea + execCommand('copy') whenever navigator.clipboard is unavailable or denied.
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.fontSize = '16px'; // Prevent iOS Safari zoom
    document.body.appendChild(textarea);

    const isIOS =
      typeof navigator !== 'undefined' &&
      /iPad|iPhone|iPod/.test(navigator.userAgent || '');
    if (isIOS) {
      const range = document.createRange();
      range.selectNodeContents(textarea);
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      textarea.setSelectionRange(0, text.length);
    } else {
      textarea.focus();
      textarea.select();
    }

    const ok =
      typeof document.execCommand === 'function' &&
      document.execCommand('copy');
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Invokes the native OS share sheet on Samsung Galaxy A14 / Android / iOS when
 * available, otherwise copies the link cleanly.
 */
export async function shareOrCopyLink(
  title: string,
  text: string,
  url: string
): Promise<'shared' | 'copied' | 'fallback'> {
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    try {
      await navigator.share({title, text, url});
      return 'shared';
    } catch (err) {
      // User cancel should not surface as an error or overwrite clipboard
      if (err && typeof err === 'object' && (err as {name?: string}).name === 'AbortError') {
        return 'shared';
      }
      // Fall back to copy if share failed due to WebView restrictions
    }
  }
  const copied = await copyTextSafely(url);
  return copied ? 'copied' : 'fallback';
}

/**
 * Opens an external http(s) link safely on Samsung Galaxy A14, Android Oreo WebView,
 * standalone PWAs, and iOS Safari without relying solely on blocked target="_blank"
 * popups. Always returns 'opened' | 'copied' | 'invalid'.
 */
export async function safeOpenExternalLink(
  rawUrl: string
): Promise<'opened' | 'copied' | 'invalid'> {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) return 'invalid';

  try {
    // Prefer programmatic anchor navigation with noopener so WebViews & Safari
    // treat it as a direct user gesture.
    if (typeof document !== 'undefined' && document.body) {
      const a = document.createElement('a');
      a.href = safeUrl;
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      // Copy silently is skipped so we don't clobber clipboard unless requested
      return 'opened';
    }
  } catch {
    // Fall back to copying below
  }

  const copied = await copyTextSafely(safeUrl);
  return copied ? 'copied' : 'invalid';
}

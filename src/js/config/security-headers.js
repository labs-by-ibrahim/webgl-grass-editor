// Allowlist the exact SHA-256 hashes of Netlify's free-tier public HUD srcdoc iframe without enabling unsafe-inline.
const NETLIFY_HUD_SCRIPT_HASH = "'sha256-BkKP2XO6WOEc3kXOiLr2ZoY83hamalKjPY9xBcbXVuw='";
const NETLIFY_HUD_STYLE_HASH = "'sha256-+d0sKpgBxA5J9iQzhi1GNClr4w2Nv0cOcwFeqbHjyX4='";

export const PRODUCTION_CSP = [
  "default-src 'self'",
  `script-src 'self' ${NETLIFY_HUD_SCRIPT_HASH}`,
  `style-src 'self' ${NETLIFY_HUD_STYLE_HASH}`,
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const BASE_SECURITY_HEADERS = Object.freeze({
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
});

export const PRODUCTION_SECURITY_HEADERS = Object.freeze({
  "Content-Security-Policy": PRODUCTION_CSP,
  ...BASE_SECURITY_HEADERS,
});

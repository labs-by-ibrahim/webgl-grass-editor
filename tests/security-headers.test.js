import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "bun:test";
import { PRODUCTION_SECURITY_HEADERS } from "@/js/config/security-headers.js";
import viteConfig from "../vite.config.js";

const ROOT = resolve(import.meta.dirname, "..");

function parseStaticHeadersFile(content) {
  const headers = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === "/*" || line.startsWith("#")) {
      continue;
    }
    const colonIndex = line.indexOf(":");
    if (colonIndex > 0) {
      const name = line.slice(0, colonIndex).trim();
      const value = line.slice(colonIndex + 1).trim();
      headers[name] = value;
    }
  }
  return headers;
}

describe("Production HTTP security headers", () => {
  test("public/_headers matches PRODUCTION_SECURITY_HEADERS exactly", () => {
    const raw = readFileSync(resolve(ROOT, "public/_headers"), "utf8");
    const parsed = parseStaticHeadersFile(raw);

    expect(parsed).toEqual(PRODUCTION_SECURITY_HEADERS);
  });

  test("CSP forbids unsafe-inline, unsafe-eval, plugins, and framing", () => {
    const csp = PRODUCTION_SECURITY_HEADERS["Content-Security-Policy"];

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });

  test("hardens clickjacking, MIME sniffing, referrer, and browser permissions", () => {
    expect(PRODUCTION_SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
    expect(PRODUCTION_SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
    expect(PRODUCTION_SECURITY_HEADERS["Referrer-Policy"]).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(PRODUCTION_SECURITY_HEADERS["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=()"
    );
  });

  test("vite.config.js binds to localhost and applies preview security headers", () => {
    expect(viteConfig.server.host).toBe("localhost");
    expect(viteConfig.preview.host).toBe("localhost");
    expect(viteConfig.preview.headers).toEqual(PRODUCTION_SECURITY_HEADERS);
  });

  test("index.html contains no inline scripts and no remaining TODO(security)", () => {
    const html = readFileSync(resolve(ROOT, "index.html"), "utf8");
    const scriptTags = [...html.matchAll(/<script\b([^>]*)>/gi)];

    expect(scriptTags.length).toBeGreaterThan(0);
    for (const match of scriptTags) {
      expect(match[1]).toMatch(/\bsrc=/i);
    }
    expect(html).not.toContain("TODO(security)");
  });
});

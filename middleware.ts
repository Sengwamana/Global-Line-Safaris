import { NextRequest, NextResponse } from "next/server";

/**
 * Middleware: first line of defense for admin route protection.
 * Checks for Auth.js session cookie presence.
 * Defense-in-depth: the (protected)/layout.tsx also verifies the session server-side.
 *
 * Also enforces the production Content-Security-Policy with a per-request nonce
 * for ADMIN routes only.
 * - Admin pages get a strict nonce-based CSP (`x-nonce` is propagated so Next.js
 *   can attach the nonce to its inline scripts/styles).
 * - Public pages receive a static CSP from next.config.ts headers. This avoids
 *   running middleware on public traffic and prevents the per-request nonce from
 *   forcing dynamic rendering on ISR/static pages (a major Vercel Fluid CPU win).
 */

const IS_PROD = process.env.NODE_ENV !== "development";
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

const GA_SCRIPT_SRC = GA_ID
  ? " https://www.googletagmanager.com https://www.google-analytics.com"
  : "";
const GA_CONNECT_SRC = GA_ID
  ? " https://www.google-analytics.com https://analytics.google.com"
  : "";
const GA_IMG_SRC = GA_ID ? " https://www.google-analytics.com" : "";

function getR2HostSrc(): string {
  let extra = "";
  const publicUrl = process.env.R2_PUBLIC_URL?.trim();
  if (publicUrl) {
    try {
      const { origin } = new URL(publicUrl);
      if (origin) extra += ` ${origin}`;
    } catch {
      /* ignore malformed R2_PUBLIC_URL */
    }
  }
  return extra + " https://*.r2.dev";
}

const R2_HOST_SRC = getR2HostSrc();

/** Generate a CSP nonce (Web Crypto, available on Node and Edge runtimes). */
function makeNonce(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    /* fall through */
  }
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function buildAdminCsp(nonce: string): string {
  // Development keeps 'unsafe-inline'/'unsafe-eval' for Fast Refresh.
  const scriptSrc = IS_PROD
    ? `'self' 'nonce-${nonce}'${GA_SCRIPT_SRC}`
    : `'self' 'unsafe-inline' 'unsafe-eval'${GA_SCRIPT_SRC}`;

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.blob.vercel-storage.com" + R2_HOST_SRC + GA_IMG_SRC,
    "font-src 'self' data:",
    "connect-src 'self' https://*.blob.vercel-storage.com" + R2_HOST_SRC + GA_CONNECT_SRC,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Auth.js v5 session cookie presence check
  const hasSession =
    req.cookies.has("__Secure-authjs.session-token") ||
    req.cookies.has("authjs.session-token");

  // Public admin-only-adjacent pages that must be reachable WITHOUT a session.
  const isPublicAdminPath =
    pathname === "/admin/login" ||
    pathname === "/admin/forgot-password" ||
    pathname === "/admin/reset-password";

  // ─── Protect admin pages ────────────────────────────────────────
  if (pathname.startsWith("/admin") && !isPublicAdminPath && !hasSession) {
    const loginUrl = new URL("/admin/login", req.url);
    // Pass the original path so login can redirect back (validated server-side)
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // ─── Protect admin API routes ───────────────────────────────────
  if (pathname.startsWith("/api/admin") && !hasSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ─── Redirect logged-in users away from login page ─────────────
  if (pathname === "/admin/login" && hasSession) {
    return NextResponse.redirect(new URL("/admin/dashboard", req.url));
  }

  // ─── Admin CSP with a per-request nonce ────────────────────────
  // Only admin routes reach this middleware (see matcher). The nonce is
  // propagated via x-nonce so Next.js attaches it to inline scripts.
  const nonce = makeNonce();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", buildAdminCsp(nonce));

  if (pathname.startsWith("/admin")) {
    response.headers.set(
      "Cache-Control",
      "private, no-cache, no-store, must-revalidate"
    );
  }

  return response;
}

export const config = {
  // Only run for admin surfaces. Public pages and public API routes do not need
  // auth-cookie gating or per-request nonces; they get their CSP from next.config.
  matcher: ["/admin", "/admin/:path*", "/api/admin", "/api/admin/:path*"],
};
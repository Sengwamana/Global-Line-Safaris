import type { NextConfig } from "next";

// Cloudflare R2 public assets are served from either an r2.dev subdomain
// (pub-*.r2.dev) or a custom domain. Remote patterns are evaluated at build
// time, so a custom R2 domain must be present in R2_PUBLIC_URL at build time
// (Vercel injects project env vars during the build).
function r2RemotePatterns(): { protocol: "https"; hostname: string }[] {
  const patterns: { protocol: "https"; hostname: string }[] = [
    { protocol: "https", hostname: "*.r2.dev" },
  ];
  const publicUrl = process.env.R2_PUBLIC_URL?.trim();
  if (publicUrl) {
    try {
      const { hostname } = new URL(publicUrl);
      if (hostname && !hostname.endsWith(".r2.dev")) {
        patterns.push({ protocol: "https", hostname });
      }
    } catch {
      /* ignore malformed R2_PUBLIC_URL */
    }
  }
  return patterns;
}

function buildPublicCsp(): string {
  const isProd = process.env.NODE_ENV !== "development";
  // Public pages do not use per-request nonces. Admin pages receive a strict
  // nonce-based CSP from middleware instead (see middleware.ts).
  const scriptSrc = isProd ? "'self' 'unsafe-inline'" : "'self' 'unsafe-inline' 'unsafe-eval'";

  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const gaScriptSrc = gaId
    ? " https://www.googletagmanager.com https://www.google-analytics.com"
    : "";
  const gaConnectSrc = gaId
    ? " https://www.google-analytics.com https://analytics.google.com"
    : "";
  const gaImgSrc = gaId ? " https://www.google-analytics.com" : "";

  const r2HostSrc = (() => {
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
  })();

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}${gaScriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.blob.vercel-storage.com" + r2HostSrc + gaImgSrc,
    "font-src 'self' data:",
    "connect-src 'self' https://*.blob.vercel-storage.com" + r2HostSrc + gaConnectSrc,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        // Vercel Blob storage (may live on a custom store host)
        hostname: "**.blob.vercel-storage.com",
      },
      ...r2RemotePatterns(),
    ],
  },
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-XSS-Protection", value: "1; mode=block" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
    {
      // Public (non-admin) routes get a static CSP here. Admin routes receive a
      // stricter per-request nonce CSP from middleware.ts. Excluding admin paths
      // prevents duplicate/conflicting CSP headers.
      source: "/((?!admin(?:/|$)|api/admin(?:/|$)).*)",
      headers: [{ key: "Content-Security-Policy", value: buildPublicCsp() }],
    },
    {
      source: "/api/(.*)",
      headers: [
        { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
        { key: "Pragma", value: "no-cache" },
      ],
    },
  ],
};

export default nextConfig;

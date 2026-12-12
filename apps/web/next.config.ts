import type { NextConfig } from "next";

const apiUrl = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  // The web app never needs camera/mic/geolocation except where the user opts in on a page.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(self), microphone=(self)" },
];

const config: NextConfig = {
  transpilePackages: ["@ddec/shared"],
  poweredByHeader: false,
  // Same-origin proxy to the API so the session cookie stays httpOnly + SameSite=Strict.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;

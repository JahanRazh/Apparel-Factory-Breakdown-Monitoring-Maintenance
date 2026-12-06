import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME =
  process.env.AUTH_SESSION_COOKIE_NAME || "af_bmms_session";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/breakdowns",
  "/machines",
  "/modules",
  "/mechanics",
  "/assignments",
  "/repairs",
  "/spare-parts",
  "/notifications",
  "/reports",
  "/users",
  "/settings",
  "/audit-logs",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSessionCookie = Boolean(
    request.cookies.get(SESSION_COOKIE_NAME)?.value
  );

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtected && !hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/breakdowns/:path*",
    "/machines/:path*",
    "/modules/:path*",
    "/mechanics/:path*",
    "/assignments/:path*",
    "/repairs/:path*",
    "/spare-parts/:path*",
    "/notifications/:path*",
    "/reports/:path*",
    "/users/:path*",
    "/settings/:path*",
    "/audit-logs/:path*",
  ],
};

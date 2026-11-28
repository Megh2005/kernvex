import { type NextRequest, NextResponse } from "next/server";

/**
 * Kernvex Authentication & Route Protection Middleware
 * Protects application routes and API endpoints, redirecting unauthenticated users
 * to /signin while preserving public access for the home page, signin screen,
 * NextAuth handlers, and Prometheus metrics.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Public paths exempt from authentication
  if (
    pathname === "/" ||
    pathname === "/signin" ||
    pathname.startsWith("/api/auth") ||
    pathname === "/api/metrics" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/static") ||
    pathname.includes(".") // static assets (.ico, .svg, .css, etc.)
  ) {
    // If authenticated user visits /signin, redirect to home
    const sessionToken =
      request.cookies.get("next-auth.session-token")?.value ||
      request.cookies.get("__Secure-next-auth.session-token")?.value;

    if (pathname === "/signin" && sessionToken) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return NextResponse.next();
  }

  // Check for NextAuth database/jwt session cookie
  const sessionToken =
    request.cookies.get("next-auth.session-token")?.value ||
    request.cookies.get("__Secure-next-auth.session-token")?.value;

  // Unauthenticated requests
  if (!sessionToken) {
    // API routes return 401 Unauthorized
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: "Unauthorized",
          message:
            "You must be signed in with GitHub to access this API route.",
        },
        { status: 401 },
      );
    }

    // Protected pages redirect to /signin
    const signInUrl = new URL("/signin", request.url);
    signInUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};

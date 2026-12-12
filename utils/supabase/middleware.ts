import { createServerClient } from "@supabase/ssr";
import { serverTransport } from './transport';
import { resilientFetch } from './fetch.mjs';
import { NextRequest, NextResponse } from "next/server";
import { publicConfig } from "./config";
import { isOwner } from "@/lib/superior/access";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const refreshHeaders = new Headers();
  const finish = (result = response) => {
    response.cookies.getAll().forEach(cookie => result.cookies.set(cookie));
    refreshHeaders.forEach((value, name) => result.headers.set(name, value));
    result.headers.set("Cache-Control", "private, no-store, max-age=0");
    result.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    result.headers.set("Referrer-Policy", "no-referrer");
    result.headers.set("X-Content-Type-Options", "nosniff");
    result.headers.set("X-Frame-Options", "DENY");
    return result;
  };
  const path = request.nextUrl.pathname;
  const isApi = path.startsWith("/api/superior/") || path === "/api/superior";
  if (!process.env.OWNER_UID) return finish(new NextResponse("Superior owner configuration is required.", { status: 503 }));
  if (/^\/superior\/share\/[A-Za-z0-9_-]{43}$/.test(path)) return finish();
  // These exact machine endpoints enforce their own bearer authentication.
  if (['/api/superior/cron/daily','/api/superior/mcp','/api/superior/ingest','/api/superior/discover','/api/superior/github','/api/superior/calendar'].includes(path)) return finish();
  const { url, key } = publicConfig();
  const supabase = createServerClient(url, key, {
    realtime: { transport: serverTransport },
    global: { fetch: resilientFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        const previousCookies = response.cookies.getAll();
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        previousCookies.forEach(cookie => response.cookies.set(cookie));
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => refreshHeaders.set(name, value));
      },
    },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !isOwner(user?.id, process.env.OWNER_UID)) {
    if (user) await supabase.auth.signOut({ scope: "local" });
    if (isApi) return finish(NextResponse.json({ error: "Unauthorised" }, { status: 401 }));
    if (path === "/superior/login") return finish();
    const target = new URL("/superior/login", request.url);
    target.searchParams.set("next", path + request.nextUrl.search);
    return finish(NextResponse.redirect(target));
  }
  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) return finish(new NextResponse("Authentication verification unavailable.", { status: 503 }));
  if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
    if (isApi) return finish(NextResponse.json({ error: "MFA required" }, { status: 403 }));
    if (path !== "/superior/mfa") return finish(NextResponse.redirect(new URL("/superior/mfa", request.url)));
  }
  return finish();
}

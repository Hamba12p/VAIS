import "server-only";
import { serverTransport } from './transport';
import { resilientFetch } from './fetch.mjs';
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicConfig } from "./config";
import type { Database } from "@/lib/superior/database.types";

export async function createClient(cookieStore?: Awaited<ReturnType<typeof cookies>>) {
  const store = cookieStore ?? await cookies();
  const { url, key } = publicConfig();
  return createServerClient<Database>(url, key, {
    realtime: { transport: serverTransport },
    global: { fetch: resilientFetch },
    cookies: {
      getAll: () => store.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server components cannot write cookies. The proxy refreshes them.
        }
      },
    },
  });
}

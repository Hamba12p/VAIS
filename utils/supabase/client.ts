"use client";
import { createBrowserClient } from "@supabase/ssr";
import { publicConfig } from "./config";
import type { Database } from "@/lib/superior/database.types";

export function createClient() {
  const { url, key } = publicConfig();
  return createBrowserClient<Database>(url, key);
}

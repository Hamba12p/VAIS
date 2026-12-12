import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import WebSocket from 'ws';
import { resilientFetch } from '../../utils/supabase/fetch.mjs';
export function createClient(url, key, options = {}) {
  return createSupabaseClient(url, key, { ...options, realtime: { ...options.realtime, transport: WebSocket }, global:{...options.global,fetch:resilientFetch} });
}

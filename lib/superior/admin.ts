import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { publicConfig } from '@/utils/supabase/config';
import { serverTransport } from '@/utils/supabase/transport';
import { resilientFetch } from '@/utils/supabase/fetch.mjs';
import type { Database } from './database.types';
export function adminClient() {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!key || !process.env.OWNER_UID) throw new Error('Superior server configuration is incomplete.');
  return createClient<Database>(publicConfig().url,key,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:serverTransport},global:{fetch:resilientFetch}});
}

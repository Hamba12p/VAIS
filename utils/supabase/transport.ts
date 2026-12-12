import WebSocket from 'ws';
import type { SupabaseClientOptions } from '@supabase/supabase-js';
// ws accepts the same runtime inputs; its overloaded constructor declarations differ.
type Transport = NonNullable<NonNullable<SupabaseClientOptions<'public'>['realtime']>['transport']>;
export const serverTransport = WebSocket as unknown as Transport;

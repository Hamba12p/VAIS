import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/superior/auth';
import { boundedJson,GatewayError } from '@/lib/superior/http';
import { assertNoSecrets } from '@/lib/superior/secrets';
import type { Json } from '@/lib/superior/database.types';
export const maxDuration=60;
export async function GET() {const {supabase}=await requireOwner();const result=await supabase.rpc('superior_export_workspace',{});if(result.error)return NextResponse.json({error:'Backup could not complete. Portable backups support up to 10 MB and 50,000 rows per table.'},{status:503});return new Response(JSON.stringify(result.data),{headers:{'Content-Type':'application/json','Content-Disposition':`attachment; filename="superior-${new Date().toISOString().slice(0,10)}.json"`,'Cache-Control':'private, no-store'}});}
export async function POST(request:Request) {
  const {supabase}=await requireOwner();try {
    if(request.headers.get('x-superior-restore')!=='merge-by-id')throw new GatewayError(400,'Explicit restore confirmation required.');
    const backup=await boundedJson(request,10485760);assertNoSecrets(backup);
    const result=await supabase.rpc('superior_restore_workspace',{p_backup:backup as Json});if(result.error)throw new GatewayError(400,'Backup validation or restore failed. The transaction was rolled back.');
    return NextResponse.json(result.data,{headers:{'Cache-Control':'no-store'}});
  }catch(error){return NextResponse.json({error:error instanceof GatewayError?error.message:'Backup rejected.'},{status:error instanceof GatewayError?error.status:400});}
}

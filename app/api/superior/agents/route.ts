import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/superior/auth';
export async function GET() {
  const {supabase}=await requireOwner();
  const result=await supabase.from('superior_sessions').select('id,project_id,actor,branch,last_seen_at').eq('status','active').gt('last_seen_at',new Date(Date.now()-1800000).toISOString()).order('last_seen_at',{ascending:false}).limit(30);
  if(result.error)return NextResponse.json({error:'Active sessions unavailable'},{status:503});
  return NextResponse.json({agents:result.data},{headers:{'Cache-Control':'private, no-store'}});
}

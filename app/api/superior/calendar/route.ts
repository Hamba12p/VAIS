import { NextRequest,NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { requireOwner } from '@/lib/superior/auth';
import { adminClient } from '@/lib/superior/admin';
import { calendarIcs } from '@/lib/superior/power';
export async function GET(request:NextRequest) {
  const token=request.nextUrl.searchParams.get('token');let db;
  if(token!==null) {
    if(!/^[A-Za-z0-9_-]{43}$/.test(token))return NextResponse.json({error:'Invalid calendar link'},{status:401});db=adminClient();
    const access=await db.from('superior_calendar_tokens').select('id').eq('token_hash',createHash('sha256').update(token).digest('hex')).is('revoked_at',null).gt('expires_at',new Date().toISOString()).maybeSingle();if(access.error)return NextResponse.json({error:'Calendar unavailable'},{status:503});if(!access.data)return NextResponse.json({error:'Calendar link expired or revoked'},{status:401});
  }else db=(await requireOwner()).supabase;
  const [projects,items,assets]=await Promise.all([db.from('superior_projects').select('id,name,due_on',{count:'exact'}).not('due_on','is',null).neq('status','archived').limit(1000),db.from('superior_items').select('id,title,due_on',{count:'exact'}).not('due_on','is',null).neq('status','done').limit(1000),db.from('superior_assets').select('id,name,renews_on',{count:'exact'}).not('renews_on','is',null).limit(1000)]);
  if(projects.error||items.error||assets.error)return NextResponse.json({error:'Calendar unavailable'},{status:503});
  if([projects,items,assets].some(result=>(result.count??0)>1000))return NextResponse.json({error:'Calendar exceeds 1,000 entries in one category. Export workspace data for the complete record.'},{status:413});
  const entries=[...projects.data.map(p=>({id:`project-${p.id}`,title:`Project due: ${p.name}`,date:p.due_on!})),...items.data.map(i=>({id:`item-${i.id}`,title:i.title,date:i.due_on!})),...assets.data.map(a=>({id:`asset-${a.id}`,title:`Renewal: ${a.name}`,date:a.renews_on!}))];
  return new Response(calendarIcs(entries),{headers:{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'attachment; filename="superior.ics"','Cache-Control':'private, no-store'}});
}

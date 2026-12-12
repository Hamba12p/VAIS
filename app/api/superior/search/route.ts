import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/superior/auth';
export async function GET(request: NextRequest) {
  const { supabase } = await requireOwner();
  const q = request.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (q.length < 2 || q.length > 120) return NextResponse.json([], { headers: { 'Cache-Control': 'no-store' } });
  const [projects, items] = await Promise.all([
    supabase.from('superior_projects').select('id,name').textSearch('search',q,{ type:'websearch',config:'english' }).limit(10),
    supabase.from('superior_items').select('id,title,kind').textSearch('search',q,{ type:'websearch',config:'english' }).limit(10),
  ]);
  if (projects.error || items.error) return NextResponse.json({ error:'Search unavailable' },{ status:503 });
  return NextResponse.json([
    ...projects.data.map(p => ({ id:p.id,title:p.name,kind:'project',href:`/superior/projects/${p.id}` })),
    ...items.data.map(i => ({ id:i.id,title:i.title,kind:i.kind,href:`/superior/items/${i.id}` })),
  ],{ headers:{ 'Cache-Control':'private, no-store' } });
}

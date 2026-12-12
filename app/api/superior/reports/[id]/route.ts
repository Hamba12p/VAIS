import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  const {supabase}=await requireOwner();const {id}=await params;if(!entityId.safeParse(id).success)return new Response('Not found',{status:404});
  const result=await supabase.from('superior_reports').select('title,body').eq('id',id).maybeSingle();if(result.error)return new Response('Export unavailable',{status:503});if(!result.data)return new Response('Not found',{status:404});
  return new Response(result.data.body,{headers:{'Content-Type':'text/markdown; charset=utf-8','Content-Disposition':`attachment; filename="report-${id}.md"`,'Cache-Control':'private, no-store'}});
}

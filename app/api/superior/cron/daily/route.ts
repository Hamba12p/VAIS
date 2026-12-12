import { NextRequest, NextResponse } from 'next/server';
import { runChecks, validCronToken } from '@/lib/superior/cron';
export const maxDuration=300;
export async function GET(request:NextRequest) {
  if(!validCronToken(request.headers.get('authorization'))) return NextResponse.json({error:'Unauthorised'},{status:401});
  try { return NextResponse.json(await runChecks(),{headers:{'Cache-Control':'no-store'}}); }
  catch { return NextResponse.json({error:'Scheduled checks could not complete'},{status:503}); }
}

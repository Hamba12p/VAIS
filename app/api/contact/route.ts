import { NextRequest, NextResponse } from 'next/server';
import { readEnquiry } from '@/lib/contact-enquiry';

const RATE_LIMIT_MS = 60_000;
const RATE_LIMIT_PER_IP = 3;
const saw = new Map<string, number[]>();

export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for') || 'local';
  const now = Date.now();
  const recent = saw.get(ip) || [];
  const recentInWindow = recent.filter((stamp) => now - stamp < RATE_LIMIT_MS);

  if (recentInWindow.length >= RATE_LIMIT_PER_IP) {
    return NextResponse.json({ error: 'Rate limit exceeded. Please try again later.' }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid enquiry submission.' }, { status: 400 });
  }
  const honeypot = form.get('website');
  if (honeypot !== null && String(honeypot).trim() !== '') {
    return NextResponse.json({ error: 'Submission rejected.' }, { status: 400 });
  }

  const body = readEnquiry(form);
  if (!body) {
    return NextResponse.json({ error: 'Please complete all required fields, including consent.' }, { status: 400 });
  }

  const endpoint = process.env.FORMSPREE_ENDPOINT || process.env.NEXT_PUBLIC_FORM_ENDPOINT;
  if (!endpoint) {
    return NextResponse.json({ error: 'Contact endpoint is not configured.' }, { status: 500 });
  }

  // Count actual forwarding attempts, including upstream failures.
  saw.set(ip, [...recentInWindow, now]);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    });
    if (!response.ok) {
      return NextResponse.json({ error: 'The enquiry could not be accepted. Please try again.' }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: 'The enquiry could not be accepted. Please try again.' }, { status: 502 });
  }

  // Upstream HTTP acceptance is not verification of email delivery.
  return NextResponse.json({ ok: true, status: 'accepted' }, { status: 200 });
}

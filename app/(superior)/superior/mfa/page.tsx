import { requireOwner } from "@/lib/superior/auth";
import { verifyFactor } from "./actions";
import { Panel, fieldClass, buttonClass } from "@/components/superior/ui";

export default async function MFA({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { user } = await requireOwner(false);
  const factor = user.factors?.find(f => f.factor_type === "totp" && f.status === "verified");
  const query = await searchParams;
  return <div className="mx-auto max-w-md"><h1 className="mb-8 text-3xl">Authenticator verification</h1><Panel>
    {factor ? <form action={verifyFactor} className="space-y-5">
      <input type="hidden" name="factorId" value={factor.id} />
      <label className="block text-sm">Six-digit code<input className={fieldClass} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
      {query.error && <p role="alert">The code could not be verified. Try a new code.</p>}
      <button className={buttonClass}>Verify</button>
    </form> : <p>No verified authenticator. <a href="/superior/security" className="underline">Open security settings</a>.</p>}
  </Panel></div>;
}

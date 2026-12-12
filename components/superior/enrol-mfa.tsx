"use client";
import { useActionState } from "react";
import { enrolFactor, verifyFactor, type EnrolState } from "@/app/(superior)/superior/mfa/actions";
import { buttonClass, fieldClass } from "./ui";

export function EnrolMfa() {
  const [state, action, pending] = useActionState<EnrolState, FormData>(enrolFactor, {});
  return <div className="space-y-5">
    {state.factorId ? <>
      <p>Scan this code in your authenticator, then verify a six-digit code.</p>
      {/* The QR is a Supabase-generated data image, never inline HTML. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={state.qr} alt="Authenticator enrolment QR code" width={220} height={220} />
      <details><summary>Enter the setup key manually</summary><code className="break-all">{state.secret}</code></details>
      <form action={verifyFactor} className="space-y-4">
        <input type="hidden" name="factorId" value={state.factorId} />
        <label className="block">Six-digit code<input className={fieldClass} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required /></label>
        <button className={buttonClass}>Confirm authenticator</button>
      </form>
    </> : <form action={action}><button disabled={pending} className={buttonClass}>{pending ? "Preparing enrolment…" : "Enable authenticator"}</button></form>}
    {state.error && <p role="alert">{state.error}</p>}
  </div>;
}

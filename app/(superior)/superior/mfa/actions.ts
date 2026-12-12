"use server";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/superior/auth";

export async function verifyFactor(form: FormData) {
  const { supabase } = await requireOwner(false);
  const factorId = String(form.get("factorId") ?? "");
  const code = String(form.get("code") ?? "");
  const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
  if (!/^\d{6}$/.test(code) || factorError || !factors.all.some(f => f.id === factorId && f.factor_type === "totp")) redirect("/superior/mfa?error=invalid");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) redirect("/superior/mfa?error=invalid");
  redirect("/superior");
}

export type EnrolState = { error?: string; factorId?: string; qr?: string; secret?: string };
export async function enrolFactor(): Promise<EnrolState> {
  const { supabase, user } = await requireOwner();
  if (user.factors?.some(f => f.status === "verified")) return { error: "An authenticator is already enabled." };
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { error: "Unable to load authenticators." };
  for (const factor of factors.all.filter(f => f.status === "unverified")) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    if (error) return { error: "Unable to replace an unfinished enrolment." };
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Superior", issuer: "Superior" });
  if (error) return { error: "Unable to enrol an authenticator." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function removeFactor(form: FormData) {
  const { supabase, user } = await requireOwner();
  const factorId = String(form.get("factorId") ?? "");
  if (!user.factors?.some(f => f.id === factorId)) throw new Error("Invalid factor.");
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw new Error("Unable to remove authenticator.");
  redirect("/superior/security");
}

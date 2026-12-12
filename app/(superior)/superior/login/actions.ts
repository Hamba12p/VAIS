"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isOwner, safeReturnPath } from "@/lib/superior/access";

export async function signIn(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (email.length > 254 || password.length > 1024 || !email || !password) redirect("/superior/login?error=invalid");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !isOwner(data.user?.id, process.env.OWNER_UID)) {
    if (data.session) await supabase.auth.signOut({ scope: "local" });
    redirect("/superior/login?error=invalid");
  }
  redirect(safeReturnPath(String(form.get("next") ?? "")));
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw new Error("Sign out failed. Please try again.");
  redirect("/superior/login");
}

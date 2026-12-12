import "server-only";
import { cache } from 'react';
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isOwner } from "./access";

export const requireOwner = cache(async (checkMfa = true) => {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || !isOwner(user.id, process.env.OWNER_UID)) redirect("/superior/login");
  if (checkMfa) {
    const { data, error: mfaError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (mfaError) throw new Error("Unable to verify authentication assurance.");
    if (data?.nextLevel === "aal2" && data.currentLevel !== "aal2") redirect("/superior/mfa");
  }
  return { supabase, user };
});

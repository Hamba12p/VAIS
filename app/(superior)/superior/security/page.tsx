import { requireOwner } from "@/lib/superior/auth";
import { Panel, buttonClass } from "@/components/superior/ui";
import { EnrolMfa } from "@/components/superior/enrol-mfa";
import { removeFactor } from "../mfa/actions";

export default async function Security() {
  const { user } = await requireOwner();
  const factors = user.factors?.filter(f => f.status === "verified") ?? [];
  return <div className="max-w-xl space-y-6"><a href="/superior" className="underline">Workspace</a><h1 className="text-3xl">Account security</h1><Panel title="Two-factor authentication">
    {factors.length ? factors.map(f => <form action={removeFactor} key={f.id} className="space-y-4"><p>Authenticator enabled. Verification is required for workspace access.</p><input type="hidden" name="factorId" value={f.id} /><button className={buttonClass}>Remove authenticator</button></form>) : <EnrolMfa />}
  </Panel></div>;
}

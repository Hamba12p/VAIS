import { signIn } from "./actions";
import { safeReturnPath } from "@/lib/superior/access";
import { Panel, buttonClass, fieldClass } from "@/components/superior/ui";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const query = await searchParams;
  return <div className="mx-auto max-w-md py-12">
    <p className="mb-3 text-xs uppercase tracking-widest text-[var(--s-muted)]">Owner access</p>
    <h1 className="mb-8 text-4xl">Sign in to Superior</h1>
    <Panel><form action={signIn} className="space-y-5">
      <input type="hidden" name="next" value={safeReturnPath(query.next)} />
      <label className="block text-sm">Email<input className={fieldClass} type="email" name="email" autoComplete="username" required maxLength={254} /></label>
      <label className="block text-sm">Password<input className={fieldClass} type="password" name="password" autoComplete="current-password" required maxLength={1024} /></label>
      {query.error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">Unable to sign in with those credentials.</p>}
      <button className={buttonClass}>Sign in</button>
    </form></Panel>
  </div>;
}

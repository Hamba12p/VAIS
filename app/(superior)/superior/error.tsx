"use client";
export default function SuperiorError({ reset }: { reset: () => void }) {
  return <section role="alert" className="mx-auto max-w-lg space-y-5 py-16"><h1 className="text-3xl">Unable to load the workspace</h1><p>Check your connection and try again. If this continues, check the server configuration and database migration.</p><button onClick={reset} className="rounded-lg border px-5 py-3">Try again</button></section>;
}

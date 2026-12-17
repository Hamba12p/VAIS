import { z } from 'zod';
const path=z.string().max(300);
export const repositoryContextSchema=z.object({
  version:z.literal(1),source_kind:z.literal('tracked_worktree'),head:z.string().nullable(),digest:z.string().regex(/^[a-f0-9]{64}$/),
  documents:z.array(z.object({source:path,sha256:z.string().regex(/^[a-f0-9]{64}$/),title:z.string().max(160),excerpt:z.string().max(1400),line_start:z.number().int().positive(),line_end:z.number().int().positive(),truncated:z.boolean()}).strict()).max(16),
  packages:z.array(z.object({source:path,name:z.string().max(160),scripts:z.array(z.string().max(250)).max(40),dependencies:z.array(z.string().max(250)).max(60)}).strict()).max(16),
  routes:z.array(path).max(80),modules:z.array(path).max(60),candidates:z.array(z.object({source:path,line:z.number().int().positive(),text:z.string().max(300)}).strict()).max(40),
  coverage:z.object({tracked_files:z.number().int().nonnegative(),eligible_documents:z.number().int().nonnegative(),eligible_packages:z.number().int().nonnegative(),eligible_routes:z.number().int().nonnegative(),eligible_modules:z.number().int().nonnegative(),unreadable:z.number().int().nonnegative(),redacted:z.number().int().nonnegative(),partial:z.boolean()}).strict(),
}).strict();
export type RepositoryContext=z.infer<typeof repositoryContextSchema>;
export function repositoryRemotes(facts:unknown):{name:string;remote:string}[]{
  if(!facts||typeof facts!=='object'||!('remotes' in facts))return [];
  const parsed=z.array(z.object({name:z.string().max(200),remote:z.string().max(2048)})).max(12).safeParse(facts.remotes);return parsed.success?parsed.data:[];
}
export function repositoryContext(facts:unknown):RepositoryContext|null {
  if(!facts || typeof facts!=='object' || !('context' in facts))return null;
  const parsed=repositoryContextSchema.safeParse(facts.context);return parsed.success?parsed.data:null;
}
export function contextObservedAt(facts:unknown):string|null {
  if(!facts||typeof facts!=='object'||!('observed_at' in facts)||typeof facts.observed_at!=='string'||!Number.isFinite(Date.parse(facts.observed_at)))return null;
  return facts.observed_at;
}

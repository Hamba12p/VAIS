import { z } from 'zod';
import { gatewaySchemas } from './gateway-schema';
import { repositoryContextSchema } from './context';
export const factsSchema=z.object({
  observed_at:z.string().datetime(),readme:z.string().max(4000),dependencies:z.array(z.string().max(250)).max(200),
  tree:z.array(z.string().max(500)).max(100),ci_files:z.array(z.string().max(300)).max(100),deploy_files:z.array(z.string().max(100)).max(30),
  env_names:z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/)).max(200),
  remotes:z.array(z.object({name:z.string().max(200),remote:z.string().max(2048)}).strict()).max(12).optional(),
  git:z.object({head:z.string().nullable(),branch:z.string().max(200),changed_files:z.number().int().min(0).nullable(),diff_stat:z.string().max(6000).nullable(),commit_count:z.number().int().min(0).nullable()}).strict(),
  truncated:z.boolean(),errors:z.array(z.string().max(150)).max(20),context:repositoryContextSchema.optional(),
}).strict();
export const discoveryInput=gatewaySchemas.start_session.extend({facts:factsSchema,host_session_id:z.string().min(1).max(256),presence:z.boolean().optional()}).strict();
export function detectedAssets(facts:z.infer<typeof factsSchema>) {
  const assets:{name:string;kind:string;env_names:string[]}[]=[];
  const add=(name:string,kind:string,pattern:RegExp)=>assets.push({name,kind,env_names:facts.env_names.filter(n=>pattern.test(n))});
  if(facts.dependencies.includes('next')) add('Next.js dependency detected','service',/^NEXT_/);
  if(facts.dependencies.some(d=>d.startsWith('@supabase/'))) add('Supabase dependency detected','service',/SUPABASE/);
  if(facts.dependencies.some(d=>d==='prisma'||d==='@prisma/client')) add('Prisma dependency detected','database',/DATABASE|POSTGRES/);
  if(facts.ci_files.length) add('GitHub Actions configuration detected','service',/^GITHUB_/);
  if(facts.deploy_files.includes('vercel.json')) add('Vercel configuration detected','deploy',/^VERCEL_/);
  if(facts.deploy_files.some(f=>f.toLowerCase()==='dockerfile')) add('Dockerfile detected','service',/^DOCKER_/);
  return assets;
}

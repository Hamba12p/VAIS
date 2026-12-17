import type { Item, Project, Repo, Asset, Event } from './database.types';
import { repositoryContext,contextObservedAt } from './context';

export type AtlasProject = { id:string;name:string;description:string;status:string;documents:number;candidates:number;functions:{label:string;source:string;kind:string}[];indexed:boolean;partial:boolean;observedAt:string|null;repositories:number;stack:string[];total:number;verified:number;open:number;blocked:number;risks:number;assets:number };
export type AtlasData={projects:AtlasProject[];items:Pick<Item,'id'|'project_id'|'title'|'kind'|'status'|'verification_status'|'due_on'|'probability'|'impact'>[];events:Pick<Event,'id'|'project_id'|'kind'|'summary'|'created_at'|'provenance'|'actor'>[];dependencies:{project_id:string;depends_on:string;description:string}[];coverage:{label:string;loaded:number;total:number;limited:boolean}[]};
export function atlasProjects(projects:Pick<Project,'id'|'name'|'description'|'status'>[],repos:Pick<Repo,'id'|'project_id'|'facts'>[],items:Pick<Item,'project_id'|'kind'|'status'|'verification_status'|'weight'>[],assets:Pick<Asset,'project_id'>[]):AtlasProject[]{
  return projects.map(project=>{
    const repositoryRows=repos.filter(repo=>repo.project_id===project.id);
    const contexts=repositoryRows.map(repo=>repositoryContext(repo.facts)).filter(context=>context!==null);
    const dates=repositoryRows.map(repo=>contextObservedAt(repo.facts)).filter((date):date is string=>date!==null).sort();
    const work=items.filter(item=>item.project_id===project.id);
    const delivery=work.filter(item=>['task','bug','milestone'].includes(item.kind));
    const functions=contexts.flatMap(context=>[...context.packages.flatMap(pkg=>pkg.scripts.map(script=>({label:script,source:pkg.source,kind:'Script'}))),...context.routes.map(route=>({label:route,source:route,kind:'Route'})),...context.modules.map(module=>({label:module,source:module,kind:'Module'}))]);
    return {...project,description:project.description.slice(0,600),repositories:repositoryRows.length,indexed:contexts.length>0,partial:contexts.some(c=>c.coverage.partial),observedAt:dates.at(-1)??null,documents:contexts.reduce((n,c)=>n+c.documents.length,0),candidates:contexts.reduce((n,c)=>n+c.candidates.length,0),functions,stack:[...new Set(contexts.flatMap(c=>c.packages.flatMap(p=>p.dependencies)).filter(dep=>['next','react','vue','svelte','astro','three','fastify','express','@supabase/supabase-js','@neondatabase/serverless','prisma'].includes(dep)))],total:delivery.reduce((n,i)=>n+Number(i.weight),0),verified:delivery.filter(i=>i.verification_status==='verified').reduce((n,i)=>n+Number(i.weight),0),open:work.filter(i=>i.verification_status!=='verified'&&i.kind!=='risk').length,blocked:work.filter(i=>i.verification_status!=='verified'&&i.status==='blocked').length,risks:work.filter(i=>i.verification_status!=='verified'&&i.kind==='risk').length,assets:assets.filter(a=>a.project_id===project.id).length};
  });
}

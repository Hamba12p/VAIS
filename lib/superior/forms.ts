import { z } from 'zod';
const date = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v)]).transform(v => v || null);
export const projectInput = z.object({
  name: z.string().trim().min(1).max(200), description: z.string().trim().max(10000),
  status: z.enum(['draft','active','paused','completed','archived']), due_on: date,
  budget: z.union([z.literal(''), z.coerce.number().min(0).max(999999999999)]).transform(v => v === '' ? null : v),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
});
export const itemInput = z.object({
  project_id: z.string().uuid(), title: z.string().trim().min(1).max(300), description: z.string().trim().max(10000),
  kind: z.enum(['task','milestone','bug','risk','decision','idea']),
  status: z.enum(['backlog','active','blocked','done']),
  due_on: date, starts_on: date, weight: z.coerce.number().positive().max(10000),
  probability:z.preprocess(v=>v===''||v===undefined?null:v,z.coerce.number().int().min(1).max(5).nullable()),
  impact:z.preprocess(v=>v===''||v===undefined?null:v,z.coerce.number().int().min(1).max(5).nullable()),
}).refine(v => !v.starts_on || !v.due_on || v.starts_on <= v.due_on, { message: 'Start date must not follow the due date.' });
export const entityId = z.string().uuid();
export const itemStatus = z.enum(['backlog','active','blocked','done']);
export function pageNumber(value?: string) { const n = Number(value); return Number.isSafeInteger(n) && n > 0 ? Math.min(n,100000) : 1; }

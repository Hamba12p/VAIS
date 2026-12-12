import type { Project, Item } from '@/lib/superior/database.types';
import { saveProject, saveItem } from '@/app/(superior)/superior/actions';
import { fieldClass, buttonClass } from './ui';

export function ProjectForm({ project }: { project?: Project }) {
  return <form action={saveProject} className="grid gap-5 sm:grid-cols-2">
    {project && <input type="hidden" name="id" value={project.id} />}
    <label className="block sm:col-span-2">Project name<input name="name" className={fieldClass} defaultValue={project?.name} required maxLength={200} /></label>
    <label className="block sm:col-span-2">Description<textarea name="description" className={fieldClass} defaultValue={project?.description} maxLength={10000} rows={4} /></label>
    <label>Status<select name="status" className={fieldClass} defaultValue={project?.status ?? 'draft'}>{['draft','active','paused','completed','archived'].map(s => <option key={s}>{s}</option>)}</select></label>
    <label>Due date<input type="date" name="due_on" className={fieldClass} defaultValue={project?.due_on ?? ''} /></label>
    <label>Budget<input type="number" name="budget" min="0" max="999999999999" step="0.01" className={fieldClass} defaultValue={project?.budget ?? ''} /></label>
    <label>Currency<input name="currency" pattern="[A-Za-z]{3}" maxLength={3} required className={fieldClass} defaultValue={project?.currency ?? 'UGX'} /></label>
    <div className="sm:col-span-2"><button className={buttonClass}>Save project</button></div>
  </form>;
}
export function ItemForm({ projectId, item }: { projectId: string; item?: Item }) {
  return <form action={saveItem} className="grid gap-5 sm:grid-cols-2">
    <input type="hidden" name="project_id" value={projectId} />
    {item && <input type="hidden" name="id" value={item.id} />}
    <label className="sm:col-span-2">Title<input name="title" className={fieldClass} required maxLength={300} defaultValue={item?.title} /></label>
    <label className="sm:col-span-2">Description<textarea name="description" className={fieldClass} rows={4} maxLength={10000} defaultValue={item?.description} /></label>
    <label>Kind<select name="kind" className={fieldClass} defaultValue={item?.kind ?? 'task'}>{['task','milestone','bug','risk','decision','idea'].map(k => <option key={k}>{k}</option>)}</select></label>
    <label>Status<select name="status" className={fieldClass} defaultValue={item?.status ?? 'backlog'}>{['backlog','active','blocked','done'].map(k => <option key={k}>{k}</option>)}</select></label>
    <label>Start date<input type="date" name="starts_on" className={fieldClass} defaultValue={item?.starts_on ?? ''} /></label>
    <label>Due date<input type="date" name="due_on" className={fieldClass} defaultValue={item?.due_on ?? ''} /></label>
    <label>Weight<input type="number" name="weight" min="0.01" max="10000" step="0.01" className={fieldClass} required defaultValue={item?.weight ?? 1} /></label>
    <label>Risk probability, 1 to 5<input type="number" name="probability" min="1" max="5" className={fieldClass} defaultValue={item?.probability??''}/></label>
    <label>Risk impact, 1 to 5<input type="number" name="impact" min="1" max="5" className={fieldClass} defaultValue={item?.impact??''}/></label>
    <div className="flex items-end"><button className={buttonClass}>Save item</button></div>
    {item?.verification_status === 'verified' && <p className="text-sm text-[var(--s-muted)] sm:col-span-2">Editing this item requires a new verification.</p>}
  </form>;
}

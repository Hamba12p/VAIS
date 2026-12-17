import {test,expect,type Page} from '@playwright/test';
import {build} from 'esbuild';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
let script:string;let css:string;let fontClasses:string;
test.beforeAll(async({request})=>{
  const html=await(await request.get('/superior/login')).text();fontClasses=html.match(/<html[^>]*class="([^"]+)"/)?.[1]??'';
  const result=await build({entryPoints:['tests/superior/browser/atlas.fixture.tsx'],bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});script=result.outputFiles[0].text;
  const files=(await readdir('.next/static',{recursive:true})).filter(file=>file.endsWith('.css'));css=(await Promise.all(files.map(file=>readFile(path.join('.next/static',file),'utf8')))).join('\n');
});
async function mount(page:Page){
  await page.route('**/atlas-fixture',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en" class="'+fontClasses+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Atlas fixture</title><link rel="stylesheet" href="/atlas-fixture.css"><body><div id="root"></div><script src="/atlas-fixture.js"></script></body></html>'}));
  await page.route('**/atlas-fixture.css',route=>route.fulfill({contentType:'text/css',body:css}));await page.route('**/atlas-fixture.js',route=>route.fulfill({contentType:'text/javascript',body:script}));
  await page.goto('/atlas-fixture');await expect(page.getByRole('heading',{level:1})).toHaveText('The living atlas');
}
test('atlas includes projects beyond the command centre page and every view exposes real destinations',async({page})=>{
  await mount(page);await expect(page.getByRole('status')).toContainText('30 of 30');
  await page.getByRole('button',{name:'Work',exact:true}).click();await expect(page.getByRole('link',{name:'Claim awaiting verification'})).toHaveAttribute('href','/superior/items/i1');await expect(page.getByText('claimed done',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Risks',exact:true}).click();await expect(page.getByText('Unassessed',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Activity',exact:true}).click();await expect(page.getByText('hook captured',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Functions',exact:true}).click();await page.getByText('Atlas verification project',{exact:false}).first().click();await expect(page.getByText('package.json',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Context',exact:true}).click();await expect(page.getByRole('link',{name:'Explore context'})).toHaveCount(30);
});
test('project search and focus filters clear predictably; selection is keyboard operable',async({page})=>{
  await mount(page);await page.getByLabel('Find a project').fill('Atlas verification');await expect(page.getByRole('status')).toContainText('1 of 30');
  await page.getByRole('combobox',{name:'Focus',exact:true}).selectOption('missing');await expect(page.getByText('No projects match these filters.')).toBeVisible();await page.getByRole('button',{name:'Clear filters'}).click();
  const node=page.getByRole('button',{name:/02 draft Verification 1 /});await node.focus();await page.keyboard.press('Enter');await expect(node).toHaveAttribute('aria-pressed','true');await expect(page.getByRole('complementary',{name:'Selected project'})).toContainText('Verification 1');
});
test('all atlas views reflow on narrow screens, both themes, enlarged text and reduced motion',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await mount(page);
  for(const colorScheme of ['light','dark'] as const){await page.emulateMedia({colorScheme,reducedMotion:'reduce'});for(const width of [320,768,1440]){await page.setViewportSize({width,height:1000});for(const view of ['Landscape','Work','Risks','Activity','Functions','Context']){await page.getByRole('button',{name:view,exact:true}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${colorScheme} ${width} ${view}`).toBe(true);}await page.getByRole('button',{name:'Landscape',exact:true}).click();await page.screenshot({path:`.tmp/superior-browser/atlas-${colorScheme}-${width}.png`,fullPage:true});}}
  await page.setViewportSize({width:320,height:1000});await page.addStyleTag({content:'html {font-size:200% !important;}'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
});
test('new context routes retain anonymous owner boundary',async({request})=>{
  for(const url of ['/superior/atlas','/superior/projects/11111111-1111-4111-8111-111111111111/context']){const response=await request.get(url,{maxRedirects:0});expect([302,303,307,308]).toContain(response.status());expect(response.headers().location).toContain('/superior/login');}
});

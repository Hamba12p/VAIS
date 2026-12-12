export function SafeDocument({body}:{body:string}) {
  return <div className="space-y-3 break-words">{body.split(/\r?\n/).map((line,index)=>line.startsWith('# ')?<h2 key={index} className="mt-6 text-2xl">{line.slice(2)}</h2>:line.startsWith('## ')?<h3 key={index} className="mt-5 text-lg font-semibold">{line.slice(3)}</h3>:line.startsWith('- ')?<p key={index} className="pl-4">• {line.slice(2)}</p>:<p key={index} className="whitespace-pre-wrap">{line||'\u00a0'}</p>)}</div>;
}

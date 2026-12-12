import https from 'node:https';
import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
export function publicAddress(address:string) {
  try { return ipaddr.process(address).range()==='unicast'; } catch { return false; }
}
export function checkUrl(value:string) {
  const url=new URL(value);
  if(url.protocol!=='https:' || (url.port && url.port!=='443') || url.username || url.password || url.search || url.hash) throw new Error('Checks require an HTTPS URL on port 443 without credentials, query parameters or fragments.');
  return url;
}
export async function probe(value:string,expectedStatus=200):Promise<{ok:boolean;status_code:number|null;latency_ms:number;detail:string|null}> {
  const started=Date.now();
  try {
    let url=checkUrl(value);
    for(let redirect=0;redirect<4;redirect++) {
      const host=url.hostname.replace(/^\[|\]$/g,'');
      let dnsTimer:ReturnType<typeof setTimeout>|undefined;
      const addresses=await Promise.race([
        lookup(host,{all:true,verbatim:true}),
        new Promise<never>((_,reject)=>{dnsTimer=setTimeout(()=>reject(new Error('Check timed out')),5000);}),
      ]).finally(()=>clearTimeout(dnsTimer));
      if(!addresses.length || addresses.some(a=>!publicAddress(a.address))) throw new Error('Non-public destination blocked');
      const selected=addresses[0];
      const result=await new Promise<{status:number;location?:string}>((resolve,reject)=>{
        const req=https.request(url,{method:'HEAD',agent:false,family:selected.family,signal:AbortSignal.timeout(10000),maxHeaderSize:16384,headers:{'User-Agent':'SuperiorHealth/1.0'},lookup:(_hostname,_options,callback)=>callback(null,selected.address,selected.family)},res=>{
          res.resume();resolve({status:res.statusCode??0,location:res.headers.location});
        });
        req.setTimeout(8000,()=>req.destroy(new Error('Check timed out')));
        req.on('error',reject);req.end();
      });
      if([301,302,303,307,308].includes(result.status) && result.location) { url=checkUrl(new URL(result.location,url).href);continue; }
      return {ok:result.status===expectedStatus,status_code:result.status,latency_ms:Date.now()-started,detail:result.status===expectedStatus ? null : `Expected HTTP ${expectedStatus}`};
    }
    throw new Error('Too many redirects');
  } catch(error) {
    const allowed=['Non-public destination blocked','Check timed out','Too many redirects'];
    return {ok:false,status_code:null,latency_ms:Date.now()-started,detail:error instanceof Error && allowed.includes(error.message) ? error.message : 'Connection failed or URL rejected'};
  }
}

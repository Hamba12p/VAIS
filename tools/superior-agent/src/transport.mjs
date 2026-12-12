import https from 'node:https';
import { lookup } from 'node:dns';
const cache=new Map();
function publicV4(address) {
  const parts=address.split('.').map(Number);if(parts.length!==4||parts.some(n=>!Number.isInteger(n)||n<0||n>255))return false;
  return parts[0]>0&&parts[0]<224&&![10,127].includes(parts[0])&&!(parts[0]===169&&parts[1]===254)&&!(parts[0]===192&&parts[1]===168)&&!(parts[0]===172&&parts[1]>=16&&parts[1]<=31)&&!(parts[0]===100&&parts[1]>=64&&parts[1]<=127);
}
async function resolvePublic(hostname) {
  const prior=cache.get(hostname);if(prior&&prior.expires>Date.now())return prior.address;
  const response=await fetch(`https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=A`,{signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!response.ok)throw new Error('DNS fallback unavailable');const answer=await response.json();
  const record=answer.Answer?.find(a=>a.type===1&&publicV4(a.data));if(answer.Status!==0||!record)throw new Error('No public DNS answer');
  cache.set(hostname,{address:record.data,expires:Date.now()+Math.min(300,Math.max(30,record.TTL??60))*1000});return record.data;
}
export async function gatewayFetch(input,init={}) {
  const url=new URL(input);try{return await fetch(url,init);}catch(error){
    if(!['ENOTFOUND','EAI_AGAIN'].includes(error.cause?.code)||url.protocol!=='https:'||!url.hostname.endsWith('.vercel.app')||init.signal?.aborted)throw error;
  }
  // Only a pre-connection DNS failure is retried. TLS still verifies the original hostname.
  const address=await resolvePublic(url.hostname);
  return new Promise((resolve,reject)=>{
    const request=https.request(url,{method:init.method??'GET',headers:Object.fromEntries(new Headers(init.headers)),signal:init.signal,lookup:(hostname,options,callback)=>{
      if(hostname!==url.hostname)return lookup(hostname,options,callback);
      if(options.all)callback(null,[{address,family:4}]);else callback(null,address,4);
    }},response=>{
      let size=0;const chunks=[];response.on('data',chunk=>{size+=chunk.length;if(size>1048576){request.destroy(new Error('Gateway response exceeds limit'));return;}chunks.push(chunk);});
      response.on('error',reject);response.on('end',()=>{const status=response.statusCode??502;const headers=new Headers();for(const [name,value] of Object.entries(response.headers))if(value!==undefined)headers.set(name,Array.isArray(value)?value.join(', '):value);resolve(new Response([204,205,304].includes(status)?null:Buffer.concat(chunks),{status,headers}));});
    });request.setTimeout(15000,()=>request.destroy(new Error('Gateway timeout')));request.on('error',reject);if(init.body)request.write(init.body);request.end();
  });
}

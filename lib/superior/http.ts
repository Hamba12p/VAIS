export class GatewayError extends Error {
  constructor(public status:number,message:string) {super(message);}
}
export async function boundedBytes(request:Request,maxBytes=65536):Promise<Uint8Array> {
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new GatewayError(415,'Use application/json.');
  const declared=Number(request.headers.get('content-length')??0);
  if(declared>maxBytes) throw new GatewayError(413,'Payload too large.');
  if(!request.body) throw new GatewayError(400,'Missing JSON body.');
  const reader=request.body.getReader();let timer:ReturnType<typeof setTimeout>|undefined;
  const read=async()=>{
    const chunks:Uint8Array[]=[];let size=0;
    while(true) {const part=await reader.read();if(part.done) break;size+=part.value.byteLength;if(size>maxBytes) throw new GatewayError(413,'Payload too large.');chunks.push(part.value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return bytes;
  };
  try {return await Promise.race([read(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new GatewayError(408,'Request body timed out.')),10000);})]);}
  finally {clearTimeout(timer);await reader.cancel().catch(()=>{});}
}
export async function boundedJson(request:Request,maxBytes=65536):Promise<unknown> {
  const bytes=await boundedBytes(request,maxBytes);
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new GatewayError(400,'Malformed JSON.');}
}
export function allowedOrigin(origin:string|null) {
  if(!origin) return true;
  try {return Boolean(process.env.SUPERIOR_URL && origin===new URL(process.env.SUPERIOR_URL).origin);} catch {return false;}
}

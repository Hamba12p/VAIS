import { GatewayError } from './http';
export const versions=['2026-07-28','2025-11-25','2025-06-18','2025-03-26'] as const;
export type RpcRequest={jsonrpc:'2.0';id?:string|number;method:string;params?:Record<string,unknown>};
export class ProtocolError extends GatewayError {
  constructor(public rpcCode:number,message:string,public data?:unknown,status=400){super(status,message);}
}
function decodeHeader(value:string|null) {
  if(value?.startsWith('=?base64?') && value.endsWith('?=')) {
    const encoded=value.slice(9,-2);const bytes=Buffer.from(encoded,'base64');
    if(bytes.toString('base64')!==encoded) throw new ProtocolError(-32020,'Malformed metadata header.');
    try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw new ProtocolError(-32020,'Malformed metadata header.');}
  }
  return value;
}
export function validateRpc(body:unknown,headers:Headers) {
  if(!body || typeof body!=='object' || Array.isArray(body)) throw new ProtocolError(-32600,'Invalid JSON-RPC request.');
  const request=body as RpcRequest;
  if(typeof request.id==='string' && request.id.length>128) throw new ProtocolError(-32600,'Request ID is too long.');
  if(request.jsonrpc!=='2.0' || typeof request.method!=='string' || request.method.length>100 || (request.id!==undefined && typeof request.id!=='string' && !(typeof request.id==='number' && Number.isSafeInteger(request.id)))) throw new ProtocolError(-32600,'Invalid JSON-RPC request.');
  if(request.params!==undefined && (!request.params || typeof request.params!=='object' || Array.isArray(request.params))) throw new ProtocolError(-32602,'Invalid request parameters.');
  const meta=request.params?._meta as Record<string,unknown>|undefined;
  const headerVersion=headers.get('mcp-protocol-version');
  const bodyVersion=meta?.['io.modelcontextprotocol/protocolVersion'];
  const version=headerVersion??(typeof bodyVersion==='string'?bodyVersion:'2025-03-26');
  if(!versions.includes(version as typeof versions[number])) throw new ProtocolError(-32022,'Unsupported protocol version.',{supported:versions});
  const modern=version==='2026-07-28';
  if(modern && request.id!==undefined) {
    const info=meta?.['io.modelcontextprotocol/clientInfo'] as Record<string,unknown>|undefined;
    const capabilities=meta?.['io.modelcontextprotocol/clientCapabilities'];
    if(headerVersion!==bodyVersion || headers.get('mcp-method')!==request.method || (request.method==='tools/call' && decodeHeader(headers.get('mcp-name'))!==request.params?.name)) throw new ProtocolError(-32020,'Metadata headers do not match the request.');
    if(!info || typeof info.name!=='string' || typeof info.version!=='string' || !capabilities || typeof capabilities!=='object' || Array.isArray(capabilities)) throw new ProtocolError(-32602,'Required client metadata is missing.');
  }
  return {request,modern,version};
}

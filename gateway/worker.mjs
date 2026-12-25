import { DurableObject } from 'cloudflare:workers';
const origins = new Set(['https://manuelalvarez.dev','https://manu-alvarez.github.io']);
const genres = new Set(['trap','boombap','drill','lofi','breakbeat','jungle','dnb']);
const paths = new Set(['/api/status','/api/generate-pattern']);
const enc = new TextEncoder();
function json(body, status=200) { return Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}}); }
function cors(origin,response) { const h=new Headers(response.headers); h.set('Access-Control-Allow-Origin',origin); h.set('Vary','Origin'); return new Response(response.body,{status:response.status,headers:h}); }
async function validToken(req, secret) {
  const actual=req.headers.get('Authorization')||'';
  if(!secret || actual.length !== secret.length+7) return false;
  const a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(actual)));
  const b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('Bearer '+secret)));
  let diff=0; for(let i=0;i<a.length;i++) diff|=a[i]^b[i]; return diff===0;
}
async function body(req) {
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||'')) throw Error('content type');
  const reader=req.body?.getReader(); if(!reader) throw Error('missing body');
  let bytes=0, pieces=[];
  try {while(true){const {done,value}=await reader.read();if(done)break; bytes+=value.byteLength; if(bytes>4096)throw Error('too big');pieces.push(value);}}
  finally {await reader.cancel().catch(()=>{});}
  const data=new Uint8Array(bytes);let offset=0;for(const p of pieces){data.set(p,offset);offset+=p.length;}
  const parsed=JSON.parse(new TextDecoder().decode(data));
  if(!parsed||typeof parsed.prompt!=='string'||parsed.prompt.trim().length<1||parsed.prompt.length>600||!genres.has(parsed.genre)||!Number.isInteger(parsed.bpm)||parsed.bpm<30||parsed.bpm>300)throw Error('invalid body');
  return {prompt:parsed.prompt,genre:parsed.genre,bpm:parsed.bpm};
}
export default {async fetch(req,env){
  const url=new URL(req.url), path=url.pathname, origin=req.headers.get('Origin');
  if(path==='/internal/connect'){
    if(req.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!(await validToken(req,env.FOZ_RELAY_TOKEN)))return json({error:'No autorizado'},403);
    return env.GATE.get(env.GATE.idFromName('foz')).fetch(req);
  }
  if(!paths.has(path))return json({error:'No disponible'},404);
  if(!origins.has(origin))return json({error:'Origen no autorizado'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
  if(path==='/api/status' && req.method==='GET')return cors(origin,await env.GATE.get(env.GATE.idFromName('foz')).fetch(new Request(new URL('/api/status',url))));
  if(path==='/api/generate-pattern' && req.method==='POST'){
    try{const data=await body(req);return cors(origin,await env.GATE.get(env.GATE.idFromName('foz')).fetch(new Request(new URL(path,url),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})));}catch{return cors(origin,json({error:'Datos musicales inválidos'},400));}
  }
  return cors(origin,json({error:'Método no permitido'},405));
}};
export class RhythmGate extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.pending=null;this.lastFinished=0;}
  socket(){return this.ctx.getWebSockets('relay').find(s=>s.readyState===1);}
  async fetch(req){
    const path=new URL(req.url).pathname;
    if(path==='/internal/connect'){
      for(const old of this.ctx.getWebSockets('relay'))old.close(1000,'Relay replaced');
      const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server,['relay']);return new Response(null,{status:101,webSocket:client});
    }
    const ws=this.socket();
    if(path==='/api/status')return ws?json({bridgeVersion:'public-local-1',localModels:[{name:'foz-local-auto'}]}):json({error:'IA local no disponible'},503);
    if(path!=='/api/generate-pattern')return json({error:'No disponible'},404);
    if(!ws)return json({error:'IA local no disponible'},503);
    if(this.pending||Date.now()-this.lastFinished<1000)return json({error:'Generación en curso; reintenta en unos segundos'},429);
    const data=await req.json();
    if(this.pending)return json({error:'Generación en curso'},429);
    const id=crypto.randomUUID();
    return new Promise(resolve=>{
      const timer=setTimeout(()=>this.finish(json({error:'Tiempo de respuesta agotado'},504)),59000);
      this.pending={id,ws,timer,resolve};
      try{ws.send(JSON.stringify({id,payload:data}));}catch{this.finish(json({error:'IA local no disponible'},503));}
    });
  }
  finish(response){const p=this.pending;if(!p)return;this.pending=null;this.lastFinished=Date.now();clearTimeout(p.timer);p.resolve(response);}
  webSocketMessage(ws,msg){
    if(typeof msg!=='string'||msg.length>16000||!this.pending||this.pending.ws!==ws)return;
    try{const d=JSON.parse(msg);if(d.id!==this.pending.id)return;this.finish(d.ok===true&&d.result&&typeof d.result==='object'?json(d.result):json({error:'IA local no disponible'},503));}catch{}
  }
  webSocketClose(ws){if(this.pending?.ws===ws)this.finish(json({error:'IA local desconectada'},503));}
  webSocketError(ws){this.webSocketClose(ws);}
}

'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const model = 'deepseek/deepseek-v4.1-flash-1214';
const endpoint = 'https://personal-ai-gateway.manuelalvarezdianez.workers.dev/v1';
const standard = 'https://foz-rhythm-local.manuelalvarezdianez.workers.dev';
const sessionKey = 'msb.personal.ai.session.v1';
const mockToken = 'test-session-not-a-real-credential';
const fixture = {genre:'trap',suggestedBpm:120,swing:0.1,tracks:{kick:[1,0,0,0]},velocities:{kick:[0.8,0.8,0.8,0.8]}};
const ok = (body,status=200) => ({ok:status>=200&&status<300,status,json:async()=>body,text:async()=>JSON.stringify(body)});
const catalog = () => ok({object:'list',data:[{id:model}]});
const completion = (body=fixture,finish='stop') => ok({choices:[{finish_reason:finish,message:{content:JSON.stringify(body)}}]});
function init({token=mockToken,origin='https://manuelalvarez.dev',onFetch}={}) {
  const calls = [];
  const storage = new Map(token ? [[sessionKey,token]] : []);
  const ctx = {window:{FOZ_PUBLIC_API:standard}, location:{origin}, localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,val)=>storage.set(key,val)},AbortController,setTimeout,clearTimeout,console:{warn:()=>{}},
    fetch:async(url,options)=>{calls.push({url,options});return onFetch(url,options,calls.length);}};
  vm.createContext(ctx);
  for (const file of ['constants.js','ai-assistant.js']) vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../web/js',file),'utf8'),ctx,{filename:file});
  return {ai:ctx.window.fozAIAssistant,calls,storage};
}
test('Public and paired standard modes remain on FoZ public service; no personal credential',async()=>{
  for (const token of [null,mockToken]) {
    const {ai,calls} = init({token,onFetch:(url)=>url.endsWith('status')?ok({bridgeVersion:'test',localModels:[{name:'foz-local-auto'}]}):ok(fixture)});
    await ai.generatePattern('test', 'trap',120);
    assert.deepEqual(calls.map(c=>c.url),[standard+'/api/status',standard+'/api/generate-pattern']);
    assert.ok(calls.every(c=>!c.options.headers?.Authorization));
  }
});
test('Personal mode with exact model, authenticated catalog then completion, output normalizes 16 canonical tracks',async()=>{
 const {ai,calls} = init({onFetch:(url)=>url.endsWith('/models')?catalog():completion()});
 const output = await ai.generatePattern('prueba sintética','trap',120,'personal');
 assert.deepEqual(calls.map(c=>c.url),[endpoint+'/models',endpoint+'/chat/completions']);
 assert.ok(calls.every(c=>c.options.headers.Authorization==='Bearer '+mockToken && c.options.credentials==='omit' && c.options.redirect==='error'));
 const body=JSON.parse(calls[1].options.body);
 assert.equal(body.model,model);assert.equal(body.stream,false);assert.equal(body.messages[1].role,'user');
 assert.equal(body.messages[1].content,'Género: trap. Tempo actual: 120 BPM. Instrucción del productor: prueba sintética');
 assert.equal(output.providerId,'deepseek-personal');assert.equal(Object.keys(output.tracks).length,16);
 assert.equal(output.tracks.kick[0],true); assert.equal(output.tracks.kick.length,16);
});
test('Unpaired, alternate-origin and connections-disabled requests never hit remote gateway',async()=>{
 for(const config of [{token:null},{origin:'https://manu-alvarez.github.io'},{disabled:true}]) {
   const {ai,calls}=init({...config,onFetch:()=>{throw Error('unexpected network');}});
   if(config.disabled) ai.setConnectionsEnabled(false);
   await assert.rejects(ai.generatePattern('test','trap',120,'personal'));
   assert.equal(calls.length,0);
 }
});
test('Rejected or unavailable personal session does not send any prompt or fall back',async()=>{
 for(const [response,error] of [[ok({},401),/Sesión personal no válida/],[ok({data:[]}),/catálogo personal/]]) {
   const {ai,calls}=init({onFetch:()=>response});
   await assert.rejects(ai.generatePattern('test','trap',120,'personal'),error);
   assert.deepEqual(calls.map(c=>c.url),[endpoint+'/models']);
 }
});
test('Expiry during catalog check prevents prompt transmission',async()=>{
 let storage;
 const ctx=init({onFetch:()=>{storage.delete(sessionKey);return catalog();}});
 storage=ctx.storage;
 await assert.rejects(ctx.ai.generatePattern('test','trap',120,'personal'),/sesión de IA personal ha cambiado/);
 assert.equal(ctx.calls.length,1);
});
test('Quota, malformed pattern, partial completion and invalid steps are explicit errors without fallback',async()=>{
 const cases=[[ok({},429),/Cuota gratuita/],[completion({tracks:{}}),/pasos inválidos/],[completion(fixture,'length'),/incompleta/],[completion({tracks:{kick:[1,0,'1',0]}}),/pasos inválidos/]];
 for(const [response,error] of cases){
   const {ai,calls}=init({onFetch:(url)=>url.endsWith('/models')?catalog():response});
   await assert.rejects(ai.generatePattern('test','trap',120,'personal'),error);
   assert.deepEqual(calls.map(c=>c.url),[endpoint+'/models',endpoint+'/chat/completions']);
   assert.equal(ai.lastGeneratedResult,null);
 }
});

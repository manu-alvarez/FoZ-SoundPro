const fs=require('node:fs');const vm=require('node:vm');const assert=require('node:assert/strict');
const messages=[];let releases=0;let press=0;let up=0;let calls=0;
const win={fozSynth:{releaseKeys(){releases++},press(){press++},up(){up++},changeBend(){},changeMod(){},stop(){}},fozPads:{hit(){calls++}}};
const box={window:win,FoZMix:{finite:(x,min,max,f)=>Number.isFinite(x)?Math.max(min,Math.min(max,x)):f},navigator:{},Event:class{constructor(type,options){this.type=type;this.options=options}},Map,console};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../web/js/studio-live.js'),'utf8'),box);
const live=win.fozLive;live.render=()=>{};live.persist=()=>{};live.say=x=>messages.push(x);live.s={cc:{}};
let n=0;let rangeEvents=0;const button={click(){n++},closest(){return null},disabled:false};const range={min:'0',max:'100',value:0,dispatchEvent(){rangeEvents++},disabled:false};
live.resolve=m=>m.kind==='range'?range:button;
function midi(status,a,b,orig='deviceA'){live.message([status,a,b],orig)}
function mapping(cc,kind='button'){live.s.cc['0:'+cc]={kind}}
async function run(){
 mapping(10);midi(0xb0,10,127);midi(0xb0,10,127);midi(0xb0,10,90);assert.equal(n,1,'held CC one edge');console.log('PASS held CC single toggle');
 midi(0xb0,10,63);midi(0xb0,10,64);assert.equal(n,2);console.log('PASS threshold re-arm');
 midi(0xb0,10,127,'deviceB');assert.equal(n,3);console.log('PASS controller state isolated');
 mapping(11,'range');midi(0xb0,11,0);midi(0xb0,11,64);midi(0xb0,11,127);assert.equal(rangeEvents,3);assert.equal(range.value,100);console.log('PASS continuous slider unchanged');
 live.learning=true;live.target={kind:'button'};midi(0xb0,12,127);midi(0xb0,12,127);assert.equal(n,3);midi(0xb0,12,0);midi(0xb0,12,127);assert.equal(n,4);console.log('PASS mapping held gesture does not auto-trigger');
 button.disabled=true;mapping(13);midi(0xb0,13,127);assert.equal(n,4);button.disabled=false;console.log('PASS disabled mapped button');
 live.message([0x90,60],'deviceA');assert.equal(press,0);midi(0x90,60,90);midi(0x80,60,0);assert.equal(press,1);assert.equal(up,1);console.log('PASS malformed message ignored and existing note event delegation');
 // Synthetic port event lifecycle only; no physical access or sound.
 class Port{constructor(id,state){this.id=id;this.state=state;this.listeners=new Set()}addEventListener(_,h){this.listeners.add(h)}removeEventListener(_,h){this.listeners.delete(h)}}
 const active=new Port('x','connected'),inactive=new Port('y','disconnected');let stateHandlers=new Set();let requests=0;let resolveAccess;
 const access={inputs:new Map([['x',active],['y',inactive]]),addEventListener(_,h){stateHandlers.add(h)},removeEventListener(_,h){stateHandlers.delete(h)}};
 box.navigator.requestMIDIAccess=()=>{requests++;return new Promise(r=>resolveAccess=r)};
 const first=live.midiConnect(),second=live.midiConnect();assert.equal(requests,1);resolveAccess(access);await first;await second;assert.equal(active.listeners.size,1);assert.equal(inactive.listeners.size,0);assert.equal(stateHandlers.size,1);console.log('PASS no duplicate permission request; disconnected inputs ignored');
 live.learning=true;live.target={kind:'button'};live.midiDisconnect();assert.equal(active.listeners.size,0);assert.equal(stateHandlers.size,0);assert.equal(live.inputs.size,0);assert.equal(live.midi,null);assert.equal(live.learning,false);assert.equal(live.target,null);assert.equal(live.ccPressed.size,0);assert.ok(live.s.cc['0:12']);assert.ok(releases>=2);console.log('PASS explicit disconnect clears handlers, releases keys, preserves mappings');
}
run().catch(e=>{console.error(e);process.exitCode=1});

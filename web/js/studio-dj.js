/* Two local decks. Buffer sources always run forwards; reverse uses reversed PCM. */
(() => {
  const {finite}=FoZMix, audio=()=>window.fozAudioEngine;
  const el=(tag,text="",className="")=>Object.assign(document.createElement(tag),{textContent:text,className});
  const mod=(a,b)=>((a%b)+b)%b;
  const initial=()=>({version:1, title:"", stored:false,bpm:0,grid:0,pitch:0,range:8,cues:Array(8).fill(null),loopBeats:4,trim:1,eq:[0,0,0],kills:[false,false,false],filter:0,echo:0,slip:false});
  function state(s){
    const a=initial();s||={};
    for(const k of ["bpm","grid","pitch","trim","filter","echo"])a[k]=finite(s[k],{bpm:0,grid:0,pitch:-.5,trim:0,filter:-1,echo:0}[k],{bpm:300,grid:3600,pitch:.5,trim:1.6,filter:1,echo:.65}[k],a[k]);
    a.cues=a.cues.map((_,i)=>typeof s.cues?.[i]?.time==="number"&&s.cues[i].time>=0&&s.cues[i].time<=3600?{time:s.cues[i].time,label:String(s.cues[i].label||"").slice(0,20)}:null);
    a.range=[8,16,50].includes(s.range)?s.range:8;
    a.loopBeats=[.125,.25,.5,1,2,4,8,16].includes(s.loopBeats)?s.loopBeats:4;
    a.eq=a.eq.map((v,i)=>finite(s.eq?.[i],-15,12,v));a.kills=a.kills.map((_,i)=>!!s.kills?.[i]);a.slip=!!s.slip;
    a.title=typeof s.title==="string"?s.title.slice(0,180):"";a.stored=!!s.stored;
    return a;
  }
  class Deck{
    constructor(owner,id){this.owner=owner;this.id=id;this.change=0;this.reset();}
    reset(){
      this.stop();this.worker?.terminate();this.buffer=null;this.reversed=null;this.analysis=null;this.position=0;
      this.loop=null;this.scratch=null;this.cuePoint=0;this.loopIn=null;this.change++;
    }
    get ctx(){return audio()?.ctx;}
    get bpm(){return this.s.bpm||this.owner.project.bpm||90;}
    get beat(){return 60/this.bpm;}
    async prepare(){
      await audio().init();
      if(this.g)return;
      const c=this.ctx, gain=v=>{const n=c.createGain();n.gain.value=v;return n;};
      const make=(type,f)=>{const n=c.createBiquadFilter();n.type=type;n.frequency.value=f;return n;};
      const input=gain(1),trim=gain(1),lp=make("lowpass",20000),hp=make("highpass",20),cross=gain(1);
      const eq=[make("lowshelf",220),make("peaking",1100),make("highshelf",5200)];
      const pfl=gain(this.pflOn?.75:0);hp.connect(pfl);pfl.connect(audio().studioOutput.cue);
      const tap=gain(0),d=c.createDelay(2),fb=gain(.36),wet=gain(.75),echoReturn=gain(1);
      const nodes=[input,trim,...eq,lp,hp,cross,audio().channel("deck"+this.id)];
      nodes.slice(0,-1).forEach((n,i)=>n.connect(nodes[i+1]));
      hp.connect(tap);tap.connect(d);d.connect(fb);fb.connect(d);d.connect(wet);wet.connect(echoReturn);echoReturn.connect(cross);
      this.g={input,trim,eq,lp,hp,cross,pfl,tap,d,fb,echoReturn,echoMuteUntil:0};this.apply();
    }
    apply(){
      if(!this.g)return;
      const {trim,eq,lp,hp,tap,d,cross,echoReturn}=this.g,s=this.s,t=this.ctx.currentTime;
      const set=(p,v)=>p.setTargetAtTime(v,t,.012);
      set(trim.gain,s.trim);eq.forEach((f,i)=>set(f.gain,s.kills[i]?-40:s.eq[i]));
      set(lp.frequency,s.filter<0?18000*2**(s.filter*7):this.ctx.sampleRate*.49);
      set(hp.frequency,s.filter>0?20*2**(s.filter*9):20);
      set(tap.gain,s.echo);set(d.delayTime,this.beat/2);
      if(t>=this.g.echoMuteUntil)set(echoReturn.gain,1);
      const x=this.owner.cross();set(cross.gain,this.id==="A"?x[0]:x[1]);
    }
    urlKey(){return "deck:"+this.owner.project.id+":"+this.id;}
    async loadFile(file){
      if(!file)return;
      if(file.size>140*1024*1024){this.say("El archivo supera 140 MB. Recórtalo o comprímelo antes de cargarlo.");return;}
      this.say("Decodificando audio local…");
      const key=this.urlKey(),revision=++this.change;
      try{
        await this.prepare();
        const data=await file.arrayBuffer();
        const buffer=await this.ctx.decodeAudioData(data);
        if(revision!==this.change)return;
        if(!this.install(buffer,file.name))return;
        try{
          await fozStudioStore.put(key,file);
          if(this.urlKey()===key&&this.buffer===buffer){this.s.stored=true;this.owner.save();}
        }catch(e){this.say("Audio listo solo en esta sesión; no se pudo guardar en el navegador.");}
      }catch(e){if(revision===this.change)this.say("No se pudo abrir la pista: "+e.message);}
    }
    install(buffer,name){
      if(buffer.length*buffer.numberOfChannels*4>175e6){
        this.say("La pista decodificada es demasiado grande para los platos. Prueba un tramo más corto.");return false;
      }
      this.reset();this.buffer=buffer;
      this.s.title=String(name).slice(0,180);this.s.stored=false;this.s.cues=initial().cues;this.s.grid=0;this.s.bpm=0;
      this.owner.save();this.analyze();this.redraw();return true;
    }
    async restore(){
      if(!this.s.stored)return;
      const key=this.urlKey(),rev=this.change;
      try {
        const file=await fozStudioStore.get(key);
        if(!file){if(rev===this.change)this.say("No está el audio en este navegador. Carga la pista local de nuevo.");return;}
        await this.prepare();
        const buf=await this.ctx.decodeAudioData(await file.arrayBuffer());
        if(rev!==this.change)return;
        if(buf.length*buf.numberOfChannels*4>175e6)throw Error("La pista guardada excede el presupuesto de memoria.");
        this.buffer=buf;this.analyze();this.redraw();
      }catch(e){if(rev===this.change)this.say(e.message);}
    }
    analyze(){
      const b=this.buffer;if(!b)return;
      this.worker?.terminate();
      if(!window.Worker){this.say("Audio listo · análisis automático no disponible.");return;}
      try{
        this.say("Analizando tempo y tonalidad…");
        const worker=new Worker(new URL("workers/track-analysis.js",document.baseURI));
        this.worker=worker;
        const skip=Math.max(1,Math.floor(b.sampleRate/11025)),length=Math.ceil(b.length/skip);
        const pcm=new Float32Array(length),l=b.getChannelData(0),r=b.numberOfChannels>1?b.getChannelData(1):l;
        for(let i=0;i<length;i++){let s=0,n=0;for(let j=i*skip;j<Math.min(l.length,(i+1)*skip);j++){s+=(l[j]+r[j])*.5;n++;}pcm[i]=s/Math.max(1,n);}
        worker.onmessage=({data})=>{
          if(this.worker!==worker)return;worker.terminate();this.worker=null;
          this.analysis=data;
          if(!this.s.bpm){this.s.bpm=data.bpm;this.s.grid=data.grid;this.owner.save();}
          this.say(data.bpm?"Análisis estimado · ajusta la rejilla si hace falta.":"Tempo no detectado · introdúcelo a mano.");
          this.redraw();
        };
        worker.onerror=()=>{worker.terminate();this.worker=null;this.say("Audio listo · análisis no disponible en este contexto.");};
        worker.postMessage({samples:pcm,rate:b.sampleRate/skip},[pcm.buffer]);
      }catch{this.say("Audio listo · análisis no disponible en este contexto.");}
    }
    say(t){if(this.status)this.status.textContent=t;}
    at(t=this.ctx?.currentTime||0){
      if(!this.voice)return this.position;
      const s=this.voice;let offset=s.from+Math.max(0,t-s.t)*s.rate;
      if(this.loop&&s.rate>0&&offset>=this.loop.end)offset=this.loop.start+mod(offset-this.loop.start,this.loop.end-this.loop.start);
      return finite(offset,0,this.buffer?.duration||0);
    }
    stop(when=this.ctx?.currentTime||0){
      const voice=this.voice;if(!voice)return;
      this.position=this.at(when);this.voice=null;
      try{voice.g.gain.cancelScheduledValues(when);voice.g.gain.setTargetAtTime(0,when,.003);voice.node.stop(when+.015);}catch{}
    }
    panic(){
      this.stop();
      if(this.g){
        const {fb,echoReturn}=this.g,t=this.ctx.currentTime;
        echoReturn.gain.setTargetAtTime(0,t,.004);fb.gain.setTargetAtTime(0,t,.004);
        this.g.echoMuteUntil=t+2;
        fb.gain.setTargetAtTime(.36,t+2,.02);
      }
    }
    reversedBuffer(){
      if(this.reversed)return this.reversed;
      const b=this.buffer,out=this.ctx.createBuffer(b.numberOfChannels,b.length,b.sampleRate);
      for(let i=0;i<b.numberOfChannels;i++){const src=b.getChannelData(i),dst=out.getChannelData(i);for(let j=0;j<src.length;j++)dst[j]=src[src.length-1-j];}
      return this.reversed=out;
    }
    start(pos=this.position,rate=1+this.s.pitch,duration=0,when=this.ctx?.currentTime||0){
      if(!this.buffer||!this.g||audio().panicOn)return;
      const c=this.ctx;
      this.stop(c.currentTime);
      pos=finite(pos,0,Math.max(0,this.buffer.duration-.002));this.position=pos;
      rate=finite(rate,-8,8,0);
      if(Math.abs(rate)<.04)return;
      const backwards=rate<0,node=c.createBufferSource(),g=c.createGain();
      node.buffer=backwards?this.reversedBuffer():this.buffer;node.playbackRate.value=Math.abs(rate);
      if(this.loop&&!this.scratch&&!duration&&!backwards){
        node.loop=true;node.loopStart=this.loop.start;node.loopEnd=this.loop.end;
        if(pos>=this.loop.end)pos=this.loop.start;
      }
      g.gain.value=0;g.gain.setTargetAtTime(1,when,.003);
      node.connect(g);g.connect(this.g.input);
      const voice={node,g,t:when,rate,from:pos};
      node.onended=()=>{
        node.disconnect();g.disconnect();
        if(this.voice===voice){this.position=duration?finite(pos+rate*duration,0,this.buffer.duration):0;this.voice=null;this.redraw();}
      };
      node.start(when,backwards?Math.min(node.buffer.duration-.001,Math.max(0,node.buffer.duration-pos)):pos);
      if(duration){g.gain.setTargetAtTime(0,when+Math.max(0,duration-.012),.003);node.stop(when+duration);}
      this.voice=voice;this.redraw();
    }
    seek(pos){this.position=finite(pos,0,this.buffer?.duration||0);if(this.voice)this.start(this.position);this.redraw();}
    jog(amount){if(this.voice)this.start(this.at(),(1+this.s.pitch)*(1+amount),.16);else this.seek(this.position+amount*this.beat);}
    flipLoop(start,end){
      if(!this.buffer)return;
      const pos=this.at(),active=!!this.voice;
      start=finite(start,0,this.buffer.duration);end=finite(end,0,this.buffer.duration);
      this.loop=end-start>.025?{start,end}:null;
      if(active)this.start(this.loop?this.loop.start:pos);
      this.redraw();
    }
    autoLoop(beats=this.s.loopBeats){
      const current=this.at(),anchor=this.s.grid;
      const start=Math.max(0,Math.round((current-anchor)/this.beat)*this.beat+anchor);
      this.flipLoop(start,start+beats*this.beat);
    }
    sync(){
      const other=this.owner.decks[this.id==="A"?"B":"A"];
      const target=other.voice?other.bpm*(1+other.s.pitch):this.owner.project.bpm;
      this.s.pitch=finite(target/this.bpm-1,-this.s.range/100,this.s.range/100,0);
      if(this.voice){
        const phase=other.voice?mod((other.at()-other.s.grid)/other.beat,1):0;
        const bar=Math.floor((this.at()-this.s.grid)/this.beat);
        this.start(this.s.grid+(bar+phase)*this.beat);
      }
      this.apply();this.owner.save();this.redraw();
    }
    redraw(){
      if(!this.title)return;
      this.title.textContent=this.s.title||"Sin pista";
      this.bpmInput.value=this.s.bpm||"";
      this.readout.textContent=`${this.s.bpm?this.s.bpm.toFixed(1)+" BPM":"Tempo manual"} · ${this.analysis?.key||"tonalidad sin estimar"} · Pitch ${(100*this.s.pitch).toFixed(1)} %`;
      this.pitchInput.value=this.s.pitch*100;
      this.cueBtns.forEach((btn,i)=>{
        const cue=this.s.cues[i];btn.setAttribute("aria-pressed",String(!!cue));btn.title=cue?cue.label+" · "+cue.time.toFixed(2)+" s (Shift para borrar)":"Guardar un punto Hot Cue";
      });
      this.play.textContent=this.voice&&!this.scratch?"PAUSA":"PLAY";
    }
    canvasSize(canvas){
      const box=canvas.getBoundingClientRect(),r=Math.min(2,devicePixelRatio||1),w=Math.round(box.width*r),h=Math.round(box.height*r);
      if(w>0&&h>0&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;}
      return canvas.getContext("2d");
    }
    paint(){
      if(!this.platter)return;
      const pos=this.at(),angle=pos*2*Math.PI*33.333/60;
      const a=this.canvasSize(this.platter),w=this.platter.width,h=this.platter.height,R=.45*Math.min(w,h);
      a.clearRect(0,0,w,h);a.save();a.translate(w/2,h/2);a.rotate(angle);
      const gradient=a.createRadialGradient(0,0,.2*R,0,0,R);gradient.addColorStop(0,"#29374c");gradient.addColorStop(.8,"#0b1321");gradient.addColorStop(1,"#243c58");
      a.fillStyle=gradient;a.beginPath();a.arc(0,0,R,0,Math.PI*2);a.fill();
      a.strokeStyle="#47536b";for(let i=1;i<=16;i++){a.beginPath();a.arc(0,0,R*(.37+i*.037),0,Math.PI*2);a.stroke();}
      a.fillStyle=this.id==="A"?"#42ead7":"#ffcb78";a.beginPath();a.arc(0,0,R*.32,0,Math.PI*2);a.fill();
      a.fillRect(-2,-R*.87,4,R*.32);a.fillStyle="#101621";a.beginPath();a.arc(0,0,R*.055,0,Math.PI*2);a.fill();a.restore();
      const x=this.canvasSize(this.wave),ww=this.wave.width,hh=this.wave.height;
      x.fillStyle="#091221";x.fillRect(0,0,ww,hh);
      const data=this.analysis?.overview,b=this.buffer;
      if(!b)return;
      if(data){
        for(let px=0;px<ww;px+=2){
          const j=Math.min(511,Math.floor(px*512/ww))*3;
          for(const [band,color] of [[0,"#fa8456"],[1,"#9fdda6"],[2,"#5daaff"]]){
            const ph=hh*Math.min(1,data[j+band]*3)*.44;
            x.fillStyle=color;x.fillRect(px,hh/2-ph,2,ph*2);
          }
        }
      }
      if(this.loop){x.fillStyle="#65ead044";x.fillRect(ww*this.loop.start/b.duration,0,ww*(this.loop.end-this.loop.start)/b.duration,hh);}
      this.s.cues.forEach((q,i)=>{if(!q)return;x.fillStyle=["#42ead7","#ffcb78","#fa94b0","#a9a0ff"][i%4];x.fillRect(ww*q.time/b.duration,0,2,hh);});
      x.fillStyle="#ffffff";x.fillRect(ww*pos/b.duration,0,2,hh);
      this.time.textContent=`${Math.floor(pos/60)}:${String(Math.floor(pos%60)).padStart(2,"0")} · Fase ${Math.round(mod((pos-this.s.grid)/this.beat,1)*100)} %`;
    }
    mount(parent){
      const card=el("section","","pro-rack dj-card"), line=(p=card)=>{const d=el("div","","pro-toggle-row");p.append(d);return d;};
      const button=(p,n,fn)=>{const b=el("button",n,"pro-toggle");b.onclick=fn;p.append(b);return b;};
      const slider=(p,n,min,max,step,v,fn)=>{const wrap=el("label","","pro-range"),o=el("output",String(v)),i=el("input");
        Object.assign(i,{type:"range",min,max,step,value:v});i.setAttribute("aria-label",n+" "+this.id);
        i.oninput=()=>{o.value=i.value;fn(Number(i.value));this.owner.save();};wrap.append(el("span",n),i,o);p.append(wrap);return i;};
      card.append(el("h3","Deck "+this.id));
      this.title=el("strong");this.readout=el("p");this.status=el("p");this.status.role="status";card.append(this.title,this.readout,this.status);
      const inLine=line(),file=el("input");file.type="file";file.accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a";file.setAttribute("aria-label","Pista local Deck "+this.id);
      file.onchange=()=>{this.loadFile(file.files[0]);file.value="";};card.ondragover=e=>e.preventDefault();
      card.ondrop=e=>{e.preventDefault();this.loadFile(e.dataTransfer.files[0]);};inLine.append(file);
      button(inLine,"Base activa",async()=>{const b=window.fozBaseLibrary.getActive();
        if(!b){this.say("Elige primero un audio en Bases.");return;}try{await this.prepare();this.install(b.buffer,b.name);}catch(e){this.say(e.message);}
      });
      button(inLine,"Beat actual",async()=>{try{this.say("Preparando el beat…");await this.prepare();
        const blob=await audio().exportPatternToWavBlob(this.owner.project,1);
        this.install(await this.ctx.decodeAudioData(await blob.arrayBuffer()),"Beat · "+this.owner.project.name);
      }catch(e){this.say(e.message);}});
      button(inLine,"Clip Looper",async()=>{try{
        await this.prepare();const looper=window.fozClipLooper;
        await looper.prepare(this.ctx);
        const c=looper.slots.find(c=>c?.buffer&&!c.muted);
        if(!c){this.say("Carga un clip en Looper primero.");return;}this.install(c.buffer,c.label||"Clip del Looper");
      }catch(e){this.say(e.message);}});
      button(inLine,"Retirar",async()=>{this.reset();Object.assign(this.s,initial());this.owner.save();this.redraw();this.say("Pista retirada.");
        try{await fozStudioStore.remove(this.urlKey());}catch(e){this.say("Pista descargada; el navegador no pudo limpiar el archivo guardado.");}});
      this.platter=el("canvas","","dj-platter");this.platter.setAttribute("aria-label","Plato táctil Deck "+this.id);
      this.wave=el("canvas","","dj-wave");this.wave.setAttribute("aria-label","Forma de onda Deck "+this.id);
      this.wave.onpointerdown=e=>{const r=this.wave.getBoundingClientRect();this.seek((e.clientX-r.left)/r.width*(this.buffer?.duration||0));};
      this.time=el("output","0:00");card.append(this.platter,this.wave,this.time);
      const angle=e=>{const r=this.platter.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2);};
      this.platter.onpointerdown=e=>{
        if(!this.buffer||this.scratch||audio().panicOn)return;
        this.platter.setPointerCapture(e.pointerId);
        this.scratch={id:e.pointerId,angle:angle(e),at:this.at(),time:performance.now(),playing:!!this.voice,start:this.ctx.currentTime};
        this.stop();
      };
      this.platter.onpointermove=e=>{
        const s=this.scratch;if(!s||s.id!==e.pointerId)return;
        const a=angle(e),now=performance.now(),delta=mod(a-s.angle+Math.PI,2*Math.PI)-Math.PI;
        const seconds=delta*1.8/(2*Math.PI),dt=Math.max(.012,(now-s.time)/1000);
        const rate=finite(seconds/dt,-8,8,0);
        s.angle=a;s.time=now;s.at=finite(s.at+seconds,0,this.buffer.duration-.002);
        this.start(s.at,rate,.055);
      };
      const release=e=>{
        const s=this.scratch;if(!s||s.id!==e.pointerId)return;
        const old=this.position;this.stop();this.scratch=null;
        const pos=this.s.slip&&s.playing?s.at+(this.ctx.currentTime-s.start)*(1+this.s.pitch):s.at;
        this.position=finite(pos,0,this.buffer?.duration||old);
        if(s.playing)this.start();this.redraw();
      };
      this.platter.onpointerup=release;this.platter.onpointercancel=release;
      const transport=line();
      button(transport,"PFL",async e=>{
        const target=e.currentTarget;
        try{
          await this.prepare();this.pflOn=!this.pflOn;
          this.g.pfl.gain.setTargetAtTime(this.pflOn?.75:0,this.ctx.currentTime,.01);
          target.setAttribute("aria-pressed",String(this.pflOn));
          this.say(this.pflOn?"Pre-escucha activada. Oirás el canal por la derecha al activar salida dividida.":"Pre-escucha desactivada.");
        }catch(e){this.say(e.message);}
      }).setAttribute("aria-pressed",String(!!this.pflOn));
      this.play=button(transport,"PLAY",async()=>{
        if(this.voice){this.stop();this.redraw();return;}
        if(!this.buffer)await this.restore();if(this.buffer)this.start();else this.say("Carga un audio para tocar el plato.");
      });
      button(transport,"CUE",()=>{const pos=this.at();if(this.voice){this.stop();this.seek(this.cuePoint);}else{this.cuePoint=pos;this.say("Cue fijado en "+pos.toFixed(2)+" s.");}this.redraw();});
      button(transport,"SYNC",()=>this.sync());
      for(const delta of [-.08,.08])button(transport,delta<0?"Nudge −":"Nudge +",()=>{if(!this.voice){this.seek(this.at()+delta*this.beat);return;}
        const n=this.voice.node,t=this.ctx.currentTime;n.playbackRate.setTargetAtTime(1+this.s.pitch+delta,t,.01);n.playbackRate.setTargetAtTime(1+this.s.pitch,t+.15,.02);});
      const pitch=line(),select=el("select");select.setAttribute("aria-label","Rango de pitch");
      [8,16,50].forEach(v=>select.add(new Option("±"+v+" %",v,false,v===this.s.range)));
      select.onchange=()=>{this.s.range=Number(select.value);this.pitchInput.min=-this.s.range;this.pitchInput.max=this.s.range;
        this.s.pitch=finite(this.s.pitch,-this.s.range/100,this.s.range/100);this.owner.save();this.redraw();};
      pitch.append(select);button(pitch,"Reset pitch",()=>{this.s.pitch=0;if(this.voice)this.start(this.at());this.owner.save();this.redraw();});
      button(pitch,"Slip",e=>{this.s.slip=!this.s.slip;e.currentTarget.setAttribute("aria-pressed",String(this.s.slip));this.owner.save();}).setAttribute("aria-pressed",String(this.s.slip));
      this.pitchInput=slider(card,"Pitch",-this.s.range,this.s.range,.1,this.s.pitch*100,v=>{this.s.pitch=v/100;if(this.voice)this.start(this.at());});
      const grid=line();this.bpmInput=el("input");Object.assign(this.bpmInput,{type:"number",min:30,max:300,step:.1,placeholder:"BPM"});
      this.bpmInput.setAttribute("aria-label","Tempo Deck "+this.id);
      this.bpmInput.onchange=()=>{this.s.bpm=finite(Number(this.bpmInput.value),30,300,90);this.apply();this.owner.save();this.redraw();};
      grid.append(this.bpmInput);const taps=[];
      button(grid,"Tap",()=>{const now=performance.now();if(taps.length&&now-taps.at(-1)>2000)taps.length=0;taps.push(now);if(taps.length>5)taps.shift();
        if(taps.length>1){this.s.bpm=finite(60000*(taps.length-1)/(now-taps[0]),30,300,90);this.apply();this.owner.save();this.redraw();}});
      for(const [n,k] of [["÷2",.5],["×2",2]])button(grid,n,()=>{this.s.bpm=finite(this.bpm*k,30,300,90);this.apply();this.owner.save();this.redraw();});
      button(grid,"Fijar downbeat",()=>{this.s.grid=this.at();this.owner.save();this.say("Inicio de la rejilla: "+this.s.grid.toFixed(2)+" s.");});
      for(const k of [-.01,.01])button(grid,k<0?"Rejilla −":"Rejilla +",()=>{this.s.grid=Math.max(0,this.s.grid+k);this.owner.save();this.say("Inicio de la rejilla: "+this.s.grid.toFixed(2)+" s.");});
      const cues=line();this.cueBtns=this.s.cues.map((_,i)=>button(cues,"● "+(i+1),e=>{
        if(e.shiftKey)this.s.cues[i]=null;
        else if(this.s.cues[i])this.seek(this.s.cues[i].time);
        else this.s.cues[i]={time:this.at(),label:"Cue "+(i+1)};
        this.owner.save();this.redraw();
      }));
      const loops=line(),size=el("select");size.setAttribute("aria-label","Duración de loop");
      for(const n of [.125,.25,.5,1,2,4,8,16])size.add(new Option((n<1?"1/"+(1/n):n)+" beats",n,false,n===this.s.loopBeats));
      size.onchange=()=>{this.s.loopBeats=Number(size.value);this.owner.save();};
      loops.append(size);button(loops,"Auto loop",()=>this.autoLoop());
      button(loops,"In",()=>{this.loopIn=this.at();this.say("Loop In · "+this.loopIn.toFixed(2)+" s");});
      button(loops,"Out",()=>{if(this.loopIn!=null)this.flipLoop(this.loopIn,this.at());});
      button(loops,"Salir loop",()=>{const p=this.at();this.loop=null;if(this.voice)this.start(p);else this.seek(p);});
      for(const [n,k] of [["Loop ÷2",.5],["Loop ×2",2]])button(loops,n,()=>{if(this.loop)this.flipLoop(this.loop.start,this.loop.start+(this.loop.end-this.loop.start)*k);});
      const fx=el("details");fx.append(el("summary","Filtro, EQ y Eco"));
      slider(fx,"Trim",0,1.6,.01,this.s.trim,v=>{this.s.trim=v;this.apply();});
      slider(fx,"LP ↔ HP",-1,1,.01,this.s.filter,v=>{this.s.filter=v;this.apply();});
      slider(fx,"Eco",0,.65,.01,this.s.echo,v=>{this.s.echo=v;this.apply();});
      ["Graves","Medios","Agudos"].forEach((n,i)=>{slider(fx,n,-15,12,.5,this.s.eq[i],v=>{this.s.eq[i]=v;this.apply();});
        button(fx,"Atenuar "+n.toLowerCase(),e=>{this.s.kills[i]=!this.s.kills[i];e.currentTarget.setAttribute("aria-pressed",String(this.s.kills[i]));this.apply();this.owner.save();}).setAttribute("aria-pressed",String(this.s.kills[i]));});
      card.append(fx);parent.append(card);this.redraw();
    }
  }
  class DJ{
    constructor(){this.decks={A:new Deck(this,"A"),B:new Deck(this,"B")};}
    mount(panel,save){this.panel=panel;this.persist=save;
      document.addEventListener("foz-frame",e=>{if(panel.classList.contains("active")&&e.detail-(this.last||0)>32){this.last=e.detail;Object.values(this.decks).forEach(d=>d.paint());}});
      window.addEventListener("foz-panic",()=>Object.values(this.decks).forEach(d=>d.panic()));
    }
    use(project){
      if(this.project===project)return;this.project=project;project.studio||={};
      const d=project.studio.dj||{};
      this.s=project.studio.dj={version:1,a:state(d.a),b:state(d.b),x:finite(d.x,-1,1,0),curve:["smooth","linear","cut"].includes(d.curve)?d.curve:"smooth",reverse:!!d.reverse};
      Object.entries(this.decks).forEach(([id,deck])=>{deck.reset();deck.s=this.s[id.toLowerCase()];deck.apply();});
      this.render();
    }
    save(){this.persist?.();}
    cross(){
      let p=(this.s.x+1)*.5;if(this.s.reverse)p=1-p;
      if(this.s.curve==="linear")return [1-p,p];
      if(this.s.curve==="cut")return [Math.min(1,(1-p)*9),Math.min(1,p*9)];
      return [Math.cos(p*Math.PI/2),Math.sin(p*Math.PI/2)];
    }
    render(){
      const panel=this.panel;
      panel.replaceChildren(el("h2","DJ Decks"),el("p","Dos platos, scratch táctil bidireccional y mezcla local. No sube tus pistas a Internet."));
      const bar=el("div","","pro-rack pro-toggle-row"),cross=el("input"),mode=el("select"),rev=el("button","Hamster","pro-toggle");
      Object.assign(cross,{type:"range",min:-1,max:1,step:.01,value:this.s.x});cross.setAttribute("aria-label","Crossfader A ↔ B");
      mode.setAttribute("aria-label","Curva del crossfader");
      [["smooth","Smooth"],["linear","Linear"],["cut","Scratch Cut"]].forEach(([v,l])=>mode.add(new Option(l,v,false,this.s.curve===v)));
      const redraw=()=>{Object.values(this.decks).forEach(d=>d.apply());this.save();};
      cross.oninput=()=>{this.s.x=Number(cross.value);redraw();};
      mode.onchange=()=>{this.s.curve=mode.value;redraw();};
      rev.setAttribute("aria-pressed",String(this.s.reverse));
      rev.onclick=()=>{this.s.reverse=!this.s.reverse;rev.setAttribute("aria-pressed",String(this.s.reverse));redraw();};
      const split=el("button","Salida dividida","pro-toggle");split.setAttribute("aria-pressed",String(!!this.split));
      split.onclick=async()=>{try{await audio().init();this.split=!this.split;audio().setStudioSplit(this.split);split.setAttribute("aria-pressed",String(this.split));}
        catch(e){this.decks.A.say(e.message);}};
      bar.append(el("strong","A"),cross,el("strong","B"),mode,rev,split,el("small","L: mezcla · R: PFL. Para cable divisor de auriculares."));panel.append(bar);
      const decks=el("div","","dj-grid");Object.values(this.decks).forEach(d=>d.mount(decks));panel.append(decks);
    }
  }
  window.fozDJ=new DJ();
})();

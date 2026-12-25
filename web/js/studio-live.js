/* Mixtape (post-master, local PCM), MIDI Learn and inter-module resampling. */
(() => {
  const {finite}=FoZMix;
  const engine=()=>window.fozAudioEngine;
  const el=(tag,label="",cls="")=>Object.assign(document.createElement(tag),{textContent:label,className:cls});
  function wavHeader(frames,rate,bits){
    const byte=bits/8,length=frames*byte*2,a=new DataView(new ArrayBuffer(44));
    for(const [offset,str] of [[0,"RIFF"],[8,"WAVE"],[12,"fmt "],[36,"data"]])
      [...str].forEach((v,i)=>a.setUint8(offset+i,v.charCodeAt(0)));
    a.setUint32(4,36+length,true);a.setUint32(16,16,true);a.setUint16(20,1,true);a.setUint16(22,2,true);
    a.setUint32(24,rate,true);a.setUint32(28,rate*2*byte,true);a.setUint16(32,2*byte,true);
    a.setUint16(34,bits,true);a.setUint32(40,length,true);return a.buffer;
  }
  function pcm(left,right,frames,bits){
    const size=bits/8,buffer=new ArrayBuffer(frames*size*2),view=new DataView(buffer);
    for(let i=0;i<frames;i++)for(let ch=0;ch<2;ch++){
      const v=finite((ch?right:left)[i],-1,1,0),at=(2*i+ch)*size;
      if(bits===16)view.setInt16(at,Math.round(v*(v<0?32768:32767)),true);
      else {
        const s=Math.round(v*(v<0?8388608:8388607));view.setUint8(at,s);view.setUint8(at+1,s>>8);view.setUint8(at+2,s>>16);
      }
    }
    return new Blob([buffer]);
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  class Live {
    constructor(){this.pending=null;this.rec=null;this.midi=null;this.midiConnecting=false;this.midiSync=null;this.ccPressed=new Map();this.learning=false;this.target=null;this.inputs=new Map();}
    mount(panel,save){
      this.panel=panel;this.persist=save;
      document.addEventListener("click",e=>this.captureMapping(e),true);
      document.addEventListener("foz-frame",e=>{
        if(e.detail-(this.lastUI||0)<250)return;this.lastUI=e.detail;
        if(this.rec&&this.elapsed){
          const sec=this.rec.frames/this.rec.rate;
          this.elapsed.textContent=Math.floor(sec/60)+":"+String(Math.floor(sec%60)).padStart(2,"0")+" · "+(this.rec.frames*(this.rec.bits/8)*2/1048576).toFixed(1)+" MB";
        }
      });
      window.addEventListener("foz-panic",()=>this.stopCapture());
    }
    use(project){
      if(this.project===project)return;
      if(this.rec)this.stopCapture();
      this.learning=false;this.target=null;this.ccPressed.clear();this.project=project;project.studio||={};
      const value=project.studio.live||{};
      const cc={};for(const [k,v] of Object.entries(value.cc||{}).slice(0,128))
        if(/^\d{1,2}:\d{1,3}$/.test(k)&&v&&typeof v.panel==="string"&&typeof v.label==="string"&&typeof v.kind==="string")
          cc[k]={panel:v.panel.slice(0,80),label:v.label.slice(0,120),kind:v.kind,index:Math.round(finite(v.index,0,1800,0))};
      this.s=project.studio.live={version:1,cc,
        takes:Array.isArray(value.takes)?value.takes.filter(x=>typeof x==="string"&&/^mix-[0-9a-f-]{36}$/.test(x)).slice(0,15):[]};
      const s=this.s,key="takes:"+project.id;
      fozStudioStore.get(key).then(index=>{
        if(this.s!==s||!Array.isArray(index))return;
        s.takes=[...new Set([...s.takes,...index])].slice(0,15);this.render();
      }).catch(()=>{});
      this.render();
    }
    say(s){if(this.status)this.status.textContent=s;}
    async start(bits){
      if(this.rec||this.pending||!this.project)return;
      if(this.s.takes.length>=15){this.say("Conserva hasta 15 mixtapes por proyecto. Descarga y borra alguna para grabar otra.");return;}
      if(engine().panicOn){this.say("Reactiva el audio antes de grabar.");return;}
      this.pending={project:this.project};const start=this.pending;
      try{
        const a=engine();await a.init();const c=a.ctx;
        const storage=await fozStudioStore.estimate();
        if(storage?.quota&&storage.quota-storage.usage<12*1024*1024)throw Error("Falta espacio disponible para la grabación. Descarga y elimina otras tomas.");
        if(this.pending!==start||this.project!==start.project||a.panicOn)return;
        const id="mix-"+crypto.randomUUID?.();
        if(id.endsWith("undefined"))throw Error("La grabación persistente necesita HTTPS o localhost.");
        const rec={id,rate:c.sampleRate,bits,frames:0,chunks:0,queue:Promise.resolve(),state:this.s,project:this.project,closed:false,mode:"AudioWorklet",
          time:Date.now()};
        const from=a.studioMaster.gate;
        let node;
        try{
          if(!c.audioWorklet)throw Error("AudioWorklet no disponible");
          this.worklet ||= c.audioWorklet.addModule(new URL("workers/mixtape-capture.js?v=1.7.1",document.baseURI));
          await this.worklet;node=new AudioWorkletNode(c,"foz-mixtape-capture",{outputChannelCount:[1]});
          node.port.onmessage=({data})=>{if(data==="stopped")rec.ack?.();else this.chunk(rec,data);};
        }catch{
          this.worklet=null;
          if(!c.createScriptProcessor)throw Error("Este navegador no permite capturar audio PCM.");
          rec.mode="ScriptProcessor";
          node=c.createScriptProcessor(4096,2,1);
          let l=new Float32Array(c.sampleRate),r=new Float32Array(c.sampleRate),at=0;
          const flush=()=>{if(at)this.chunk(rec,{left:l,right:r,frames:at});l=new Float32Array(c.sampleRate);r=new Float32Array(c.sampleRate);at=0;};
          node.onaudioprocess=e=>{
            const left=e.inputBuffer.getChannelData(0),right=e.inputBuffer.getChannelData(1);
            for(let i=0;i<left.length;i++){l[at]=left[i];r[at]=right[i];if(++at===l.length)flush();}
          };
          rec.flush=flush;
        }
        if(this.pending!==start||this.project!==start.project||a.panicOn){node.disconnect();node.port?.close();return;}
        const sink=c.createGain();sink.gain.value=0;
        Object.assign(rec,{node,sink,from});this.rec=rec;
        from.connect(node);node.connect(sink);sink.connect(c.destination);
        this.render();this.say("Grabando la salida principal · "+rec.mode+" · no incluye PFL.");
      }catch(e){this.say(e.message);}
      finally{if(this.pending===start)this.pending=null;}
    }
    chunk(r,data){
      if(r.closed||!data?.frames||r.error)return;
      const i=r.chunks++,b=pcm(data.left,data.right,data.frames,r.bits);r.frames+=data.frames;
      r.queue=r.queue.then(()=>fozStudioStore.put(r.id+":"+i,b)).catch(e=>{r.error=e;this.stopCapture();});
      if(r.frames>=r.rate*600)this.stopCapture();
    }
    async stopCapture(){
      this.pending=null;
      const r=this.rec;if(!r||r.stopping)return;r.stopping=true;
      try{
        if(r.node.port){
          await Promise.race([new Promise(resolve=>{r.ack=resolve;r.node.port.postMessage("stop");}),new Promise(resolve=>setTimeout(resolve,300))]);
        } else r.flush?.();
      }finally{
        r.closed=true;r.from.disconnect(r.node);r.node.disconnect();r.node.port?.close();r.sink.disconnect();
        this.rec=null;
      }
      await r.queue;
      if(!r.error&&r.frames){
        try{
          await fozStudioStore.put(r.id,{chunks:r.chunks,frames:r.frames,rate:r.rate,bits:r.bits,time:r.time});
          r.state.takes.unshift(r.id);
          await fozStudioStore.put("takes:"+r.project.id,r.state.takes);
          if(this.project===r.project)this.persist();
          if(this.project===r.project){this.render();this.say("Mixtape guardada en este navegador. Ya puedes descargar el WAV.");}
        }catch(e){r.error=e;}
      }
      if(r.error){
        await Promise.allSettled(Array.from({length:r.chunks},(_,i)=>fozStudioStore.remove(r.id+":"+i)));
        this.render();this.say("No se pudo guardar la mixtape: "+r.error.message);
      }else if(!r.frames)this.render();
    }
    async export(id){
      try{
        const r=await fozStudioStore.get(id);
        if(!r)throw Error("Esta toma no está en este navegador.");
        const parts=[wavHeader(r.frames,r.rate,r.bits)];
        for(let i=0;i<r.chunks;i++){
          const chunk=await fozStudioStore.get(id+":"+i);
          if(!chunk)throw Error("Falta un fragmento de la toma.");
          parts.push(chunk);
        }
        download(new Blob(parts,{type:"audio/wav"}),"FoZ-Mixtape-"+new Date(r.time).toISOString().slice(0,19).replaceAll(":","-")+".wav");
      }catch(e){this.say(e.message);}
    }
    async remove(id){
      try{
        const r=await fozStudioStore.get(id);
        for(let i=0;i<(r?.chunks||0);i++)await fozStudioStore.remove(id+":"+i);
        await fozStudioStore.remove(id);this.s.takes=this.s.takes.filter(i=>i!==id);await fozStudioStore.put("takes:"+this.project.id,this.s.takes);this.persist();this.render();
      }catch(e){this.say(e.message);}
    }
    detachMidiInputs(){
      this.inputs.forEach((handler,input)=>input.removeEventListener("midimessage",handler));
      this.inputs.clear();this.ccPressed.clear();
    }
    async midiConnect(){
      if(this.midi||this.midiConnecting)return;
      if(!navigator.requestMIDIAccess){this.say("Web MIDI no está disponible en este navegador. Usa teclado o controles táctiles.");return;}
      this.midiConnecting=true;this.render();
      try{
        this.midi=await navigator.requestMIDIAccess({sysex:false});
        this.midiSync=()=>{
          this.detachMidiInputs();
          for(const input of this.midi.inputs.values()){
            if(input.state==="disconnected")continue;
            const handle=e=>this.message(e.data,input.id);input.addEventListener("midimessage",handle);this.inputs.set(input,handle);
          }
          window.fozSynth?.releaseKeys();this.render();this.say(this.inputs.size+" entrada(s) MIDI disponibles.");
        };
        this.midi.addEventListener("statechange",this.midiSync);this.midiSync();
      }catch(e){
        this.midiDisconnect(false);this.say("No se pudo conectar MIDI: "+e.message);
      }finally{this.midiConnecting=false;this.render();}
    }
    midiDisconnect(notify=true){
      if(this.midi&&this.midiSync)this.midi.removeEventListener("statechange",this.midiSync);
      this.detachMidiInputs();this.midi=null;this.midiSync=null;
      this.learning=false;this.target=null;window.fozSynth?.releaseKeys();
      if(notify){this.render();this.say("Entradas MIDI desconectadas de esta sesión. Las asignaciones se conservan.");}
    }
    identity(n){
      const p=n.closest(".studio-tab-panel,.transport-bar"),panel=p?.id|| (p?"transport":"");
      if(!p||panel==="tab-live")return null;
      const kind=n.matches("input[type=range]")?"range":n.matches("button")?"button":"";
      const label=(n.getAttribute("aria-label")||n.title||n.textContent||"").trim().slice(0,120);
      if(!kind)return null;
      const peers=[...p.querySelectorAll(kind==="range"?"input[type=range]":"button")];
      return {panel,kind,label,index:peers.indexOf(n)};
    }
    captureMapping(e){
      if(!this.learning)return;
      const n=e.target.closest?.("input[type=range],button");
      const map=n&&this.identity(n);if(!map)return;
      if(map.kind==="button"&&!n.matches(".pad, .dj-card .pro-toggle, #tab-mixer button[aria-pressed]"))return;
      if(map.kind==="button"&&/^(Retirar|Base activa|Beat actual|Clip Looper|Capturar|Cambiar|Borrar|Renombrar)/.test(map.label))return;
      if(n.disabled)return;
      e.preventDefault();e.stopImmediatePropagation();
      this.target=map;this.say("Mueve un fader o pulsa un pad del controlador para asignarlo.");
      this.learnStatus?.replaceChildren(el("span","Control elegido: "+(map.label||map.kind)));
    }
    resolve(map){
      const p=map.panel==="transport"?document.querySelector(".transport-bar"):document.getElementById(map.panel);
      if(!p)return null;
      const nodes=[...p.querySelectorAll(map.kind==="range"?"input[type=range]":"button")];
      const byIndex=nodes[map.index];
      const label=n=>(n?.getAttribute("aria-label")||n?.title||n?.textContent||"").trim().slice(0,120);
      if(byIndex&&label(byIndex)===map.label)return byIndex;
      return nodes.find(n=>label(n)===map.label)||null;
    }
    message(data,origin){
      if(!data||data.length<2)return;
      const [status,a,b=0]=data,ch=status&15,type=status&240,id="midi:"+origin+":"+ch+":"+a;
      if(![128,144,176,224].includes(type)||data.length<3||a>127||b>127)return;
      const cc=type===176,noteOn=type===144&&b>0,noteOff=type===128||(type===144&&!b);
      const key=(cc?0:16)+ch+":"+a;
      // A held CC fires a mapped button once, on the low→high threshold edge.
      // Keep state per controller/input + channel + CC; continuous sliders are unchanged.
      const ccRise=cc&&b>=64&&!this.ccPressed.get(id);
      if(cc){if(b>=64)this.ccPressed.set(id,true);else this.ccPressed.delete(id);}
      if(this.learning&&this.target&&(cc||noteOn)){
        this.s.cc[key]=this.target;this.target=null;this.learning=false;this.persist();this.render();this.say("Control MIDI guardado.");return;
      }
      const hit=this.s?.cc[key],node=hit&&this.resolve(hit);
      if(node&&((cc&&hit.kind==="range")||noteOn||cc)){
        if(node.disabled)return;
        if(hit.kind==="range"){
          const min=Number(node.min),max=Number(node.max);
          node.value=min+(max-min)*b/127;
          node.dispatchEvent(new Event("input",{bubbles:true}));
        } else if(noteOn||ccRise){
          // Existing pads have a public trigger path (native controls use pointer events).
          if(node.closest("#tab-pads")&&node.dataset.voice)window.fozPads?.hit(node.dataset.voice);
          else node.click();
        }
        return;
      }
      if(noteOn)window.fozSynth?.press(id,a,b/127);
      if(noteOff)window.fozSynth?.up(id);
      if(type===224)window.fozSynth?.changeBend(((a+b*128)-8192)/8192*200);
      if(cc&&a===1)window.fozSynth?.changeMod(b/127*65);
      if(cc&&(a===120||a===123))window.fozSynth?.stop();
    }
    async resample(source,destination){
      try{
        const a=engine();await a.init();const project=this.project;
        let buffer,name;
        if(source==="synth"){
          const first=project.studio.synth.notes[0];
          if(!first){this.say("Dibuja o genera notas en el Piano Roll primero.");return;}
          if(project.stepsCount*15/project.bpm>12){this.say("Acorta el patrón de Synth a menos de 12 segundos para convertirlo en sample.");return;}
          const wav=await a.exportPatternToWavBlob(project,1,{beat:false,synth:true,studioMix:false});
          buffer=await a.ctx.decodeAudioData(await wav.arrayBuffer());name="FoZ Synth";
        }else if(source==="looper"){
          const looper=window.fozClipLooper;await looper.prepare(a.ctx);
          const clip=looper.slots.find(c=>c?.buffer&&!c.muted);
          if(!clip){this.say("Carga un clip de Looper no silenciado.");return;}
          buffer=clip.buffer;name="FoZ Looper";
        }else{
          const d=fozDJ.decks[source];if(!d?.buffer){this.say("Carga primero una pista en ese plato.");return;}
          const {sampleRate,numberOfChannels,length}=d.buffer;
          const from=Math.floor((d.loop?.start??d.at())*sampleRate),to=Math.min(length,Math.floor((d.loop?.end??(d.at()+d.beat*4))*sampleRate));
          if(to<=from){this.say("No queda audio en esa posición.");return;}
          buffer=a.ctx.createBuffer(numberOfChannels,to-from,sampleRate);
          for(let c=0;c<numberOfChannels;c++)buffer.copyToChannel(d.buffer.getChannelData(c).subarray(from,to),c);
          name="FoZ Deck "+source;
        }
        if(this.project!==project)return;
        if(destination.startsWith("deck")){
          const deck=fozDJ.decks[destination.at(-1)];await deck.prepare();deck.install(buffer,name);this.say("Audio enviado a "+destination+".");return;
        }
        if(buffer.duration>15){this.say("Los pads admiten hasta 15 s. Envía un corte más corto o usa un deck.");return;}
        if(window.fozSampler.samples.has(destination)&&!confirm("¿Sustituir la muestra personal de este pad?"))return;
        const blob=a._audioBufferToWavBlob(buffer);
        const info=await window.fozSampler.loadSample(destination,new File([blob],name+".wav",{type:"audio/wav"}));
        window.dispatchEvent(new Event("foz-resample-saved"));
        this.say(info.saved?"Muestra enviada al pad y guardada.":"Muestra enviada al pad, solo durante esta sesión.");
      }catch(e){this.say(e.message);}
    }
    render(){
      const p=this.panel;if(!p)return;
      const b=(parent,label,fn)=>{const a=el("button",label,"pro-toggle");a.onclick=fn;parent.append(a);return a;};
      p.replaceChildren(el("h2","Directo y sampler"),el("p","Graba el master tal como lo oyes, conecta un controlador y convierte frases en muestras."));
      this.status=el("p","");this.status.role="status";p.append(this.status);
      const rec=el("section","","pro-rack"),bar=el("div","","pro-toggle-row"),depth=el("select");depth.setAttribute("aria-label","Profundidad WAV");
      depth.add(new Option("WAV PCM 16 bits",16));depth.add(new Option("WAV PCM 24 bits",24));
      rec.append(el("h3","Mixtape Recorder"));
      this.elapsed=el("output",this.rec?"Grabando…":"Máximo 10 min por toma");
      if(this.rec)b(bar,"■ Guardar mixtape",()=>this.stopCapture());else {bar.append(depth);b(bar,"● Grabar master",()=>this.start(Number(depth.value)));}
      bar.append(this.elapsed);rec.append(bar);
      this.s.takes.forEach((id,i)=>{
        const row=el("div","","pro-toggle-row"),name=el("span","Mixtape "+(i+1));row.append(name);
        fozStudioStore.get(id).then(r=>{if(r)name.textContent=new Date(r.time).toLocaleString()+(r.bits===24?" · 24 bits":" · 16 bits");else name.textContent="Archivo no disponible en este navegador";}).catch(()=>{});
        b(row,"Descargar WAV",()=>this.export(id));b(row,"Borrar",()=>{if(confirm("¿Borrar esta toma local?"))this.remove(id);});rec.append(row);
      });p.append(rec);
      const midi=el("section","","pro-rack"),mc=el("div","","pro-toggle-row");
      midi.append(el("h3","MIDI Learn"));
      if(this.midi){
        mc.append(el("span",this.inputs.size+" entrada(s) MIDI activa(s)"));
        b(mc,"Desconectar MIDI",()=>this.midiDisconnect());
      }else b(mc,this.midiConnecting?"Conectando MIDI…":"Conectar controlador",()=>this.midiConnect()).disabled=this.midiConnecting;
      b(mc,this.learning?"Cancelar aprendizaje":"Aprender control MIDI",()=>{
        this.learning=!this.learning;this.target=null;this.render();
        if(this.learning)this.say("Abre el módulo, elige el control con un toque y mueve un control físico.");
      }).disabled=!this.inputs.size;
      b(mc,"Borrar asignaciones",()=>{if(Object.keys(this.s.cc).length&&confirm("¿Borrar las asignaciones MIDI de este proyecto?")){this.s.cc={};this.persist();this.render();}});
      this.learnStatus=el("small",Object.keys(this.s.cc).length+" asignaciones en este proyecto");
      mc.append(this.learnStatus);midi.append(mc);p.append(midi);
      const sampler=el("section","","pro-rack"),sb=el("div","","pro-toggle-row"),from=el("select"),to=el("select");
      from.setAttribute("aria-label","Origen del resample");to.setAttribute("aria-label","Destino del resample");
      sampler.append(el("h3","Enviar audio a pad o deck"));
      for(const [id,n] of [["synth","Frase de Synth"],["looper","Primer clip del Looper"],["A","Loop o 4 pulsos del Deck A"],["B","Loop o 4 pulsos del Deck B"]])from.add(new Option(n,id));
      for(const v of window.fozProjectManager.getTrackDefs())to.add(new Option("Pad · "+v.name,v.id));
      for(const id of ["deckA","deckB"])to.add(new Option(id,id));
      sb.append(from,to);b(sb,"Enviar muestra",()=>this.resample(from.value,to.value));sampler.append(sb);p.append(sampler);
    }
  }
  window.FoZLive={pcm,wavHeader};window.fozLive=new Live();
})();

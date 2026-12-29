/* Twelve clip decks. Every repeat uses the same step times as the sequencer. */
class FoZClipLooper {
  constructor() {
    this.project = null;
    this.generation = 0;
    this.slots = Array(12).fill(null);
    this.voices = new Map();
    this.stoppedSlots = new Set(); // Session transport, separate from persisted mute.
    this.recordings = new Map();
    this.libraryAudio = new Map();
    this.previewPlayer = null;
    this.bar = 0;
  }
  open() {
    if (!this.db) this.db = new Promise((resolve, reject) => {
      const req = indexedDB.open("foz-clip-looper", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("projects");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(err => { this.db = null; throw err; });
    return this.db;
  }
  async store(projectId, slots) {
    const db = await this.open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("projects", "readwrite");
      tx.objectStore("projects").put(
        slots.map(s => s ? {name:s.name, file:s.file, bars:s.bars, gain:s.gain, muted:s.muted, fx:s.fx || "clean"} : null), projectId);
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }
  async load(projectId) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const q = db.transaction("projects").objectStore("projects").get(projectId);
      q.onsuccess = () => resolve(q.result || []);
      q.onerror = () => reject(q.error);
    });
  }
  setProject(project) {
    this.cancelCapture();
    this.stop();
    this.project = project;
    this.stoppedSlots.clear();
    const cutter=document.getElementById("loop-slicer");
    if(cutter) cutter.hidden=true;
    this.slots = Array(12).fill(null);
    const generation = ++this.generation;
    this.ready = this.load(project.id).then(stored => {
      if (generation !== this.generation) return;
      this.slots = this.slots.map((_,i) => stored[i] || null);
      this.render();
    }).catch(() => this.say("No se pudo acceder al almacenamiento local de clips."));
    this.render();
  }
  say(text) {
    const status = document.getElementById("looper-status");
    if (status) status.textContent = text;
  }
  async prepare(ctx) {
    await this.ready;
    await Promise.all(this.slots.map(async clip => {
      if (clip && !clip.buffer) clip.buffer = await ctx.decodeAudioData(await clip.file.arrayBuffer());
    }));
  }
  async replace(index, file, name, bars) {
    const project = this.project;
    await this.ready;
    if (this.project !== project) throw new Error("Cambió el proyecto; vuelve a elegir el clip.");
    if (!file || file.size > 12 * 1024 * 1024) throw new Error("Límite de 12 MB por clip.");
    const audio = window.fozAudioEngine;
    await audio.init();
    const buffer = await audio.ctx.decodeAudioData(await file.arrayBuffer());
    if (buffer.duration < .12 || buffer.duration > 32) throw new Error("El clip debe durar entre 0,12 y 32 segundos.");
    if (this.project !== project) throw new Error("Cambió el proyecto; no se guardó el clip.");
    const prev = this.slots[index];
    this.halt(index);
    this.stoppedSlots.delete(index);
    this.slots[index] = {buffer, file, name, bars: bars || prev?.bars || 2, gain:prev?.gain ?? .62, muted:false, fx:prev?.fx || "clean"};
    await this.persist(project);
  }
  async persist(project = this.project) {
    try {
      await this.store(project.id, this.slots);
      this.say("Clips guardados en este navegador.");
    } catch { this.say("Sin espacio o permiso de almacenamiento: los cambios quedan solo en esta sesión."); }
    this.render();
  }
  cancelCapture() {
    const take=this.capture;
    if (!take) return;
    this.capture=null;
    clearTimeout(take.timer);
    if (take.recorder?.state==="recording") take.recorder.stop();
    take.stream?.getTracks().forEach(track=>track.stop());
  }
  updateRecordButtons() {
    document.querySelectorAll("[data-loop-rec]").forEach(button=>{
      const take=this.capture, active=take?.index===Number(button.dataset.loopRec);
      button.disabled=Boolean(take && (!active || take.finishing));
      button.setAttribute("aria-pressed",String(Boolean(active)));
      button.textContent=active ? (take.finishing ? "Guardando…" : take.recorder ? "■ Cerrar loop" : "Micrófono…") :
        (this.slots[Number(button.dataset.loopRec)] ? "● Regrabar" : "● Grabar");
    });
  }
  finishCapture() {
    const take=this.capture;
    if (!take || take.finishing) return;
    if (!take.recorder) {
      this.cancelCapture();
      this.updateRecordButtons();
      this.say("Grabación cancelada.");
      return;
    }
    take.finishing=true;
    clearTimeout(take.timer);
    this.updateRecordButtons();
    take.recorder.stop();
  }
  async startCapture(index) {
    if (this.capture) return;
    if (typeof MediaRecorder!=="function" || !navigator.mediaDevices?.getUserMedia) {
      this.say("Grabación no disponible: abre FoZ por HTTPS en un navegador con micrófono.");
      return;
    }
    const take={index,project:this.project,chunks:[],finishing:false};
    this.capture=take;
    this.updateRecordButtons();
    this.stopPreview();
    this.say("Abriendo micrófono…");
    const audio=window.fozAudioEngine;
    try {
      const wake=audio.init().then(()=>null,error=>error);
      const mic=navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      const stream=await mic;
      take.stream=stream;
      if (this.capture!==take) { stream.getTracks().forEach(track=>track.stop()); return; }
      const audioError=await wake;
      if(audioError) throw audioError;
      if (this.capture!==take) return;
      const recorder=take.recorder=new MediaRecorder(stream);
      recorder.ondataavailable=event=>{ if(event.data.size) take.chunks.push(event.data); };
      recorder.onerror=()=>{
        if(this.capture!==take) return;
        this.cancelCapture();
        this.updateRecordButtons();
        this.say("Falló la grabación. La toma anterior sigue en su pista.");
      };
      recorder.onstop=async ()=>{
        stream.getTracks().forEach(track=>track.stop());
        clearTimeout(take.timer);
        if(this.capture!==take) return;
        take.finishing=true;
        this.updateRecordButtons();
        try {
          const file=new Blob(take.chunks,{type:recorder.mimeType || take.chunks[0]?.type});
          const elapsed=(performance.now()-take.started)/1000;
          const barSeconds=240/(take.project.bpm || 90);
          const bars=[1,2,4,8].reduce((best,n)=>Math.abs(n-elapsed/barSeconds)<Math.abs(best-elapsed/barSeconds) ? n : best,1);
          await this.replace(index,file,"Toma de micrófono · "+(index+1),bars);
          if(this.capture!==take) return;
          const seq=window.fozSequencer;
          if(seq?.isPlaying) this.slots[index].barOffset=this.bar;
          if(seq && !seq.isPlaying) await seq.start();
        } catch(e) {
          if(this.capture===take) this.say(e.message || "No se pudo grabar la toma.");
        } finally {
          if(this.capture===take) { this.capture=null; this.updateRecordButtons(); }
        }
      };
      take.started=performance.now();
      recorder.start();
      take.timer=setTimeout(()=>{if(this.capture===take)this.finishCapture();},30000);
      this.updateRecordButtons();
      this.say("Grabando pista "+(index+1)+" · Usa auriculares para no grabar los altavoces.");
    } catch(e) {
      if(this.capture!==take) return;
      this.cancelCapture();
      this.updateRecordButtons();
      this.say(e.name==="NotAllowedError" ? "Activa el permiso de micrófono y vuelve a pulsar Grabar." :
        "No se pudo abrir el micrófono. La toma anterior no se ha cambiado.");
    }
  }
  recordButton(index) {
    const button=document.createElement("button");
    button.type="button"; button.className="btn-action";
    button.dataset.loopRec=String(index);
    button.style.touchAction="manipulation";
    let gesture=null, skipClick=false;
    button.addEventListener("pointerdown",event=>{
      if(event.button!==0) return;
      skipClick=false;
      if(this.capture) return;
      gesture={id:event.pointerId,started:false};
      const current=gesture;
      current.timer=setTimeout(()=>{
        if(gesture!==current) return;
        current.started=true;
        void this.startCapture(index);
      },260);
      button.setPointerCapture?.(event.pointerId);
    });
    const release=(event,cancelled)=>{
      if(!gesture || gesture.id!==event.pointerId) return;
      const held=gesture.started;
      clearTimeout(gesture.timer); gesture=null;
      if(held) {
        skipClick=true;
        if(this.capture?.index===index) cancelled ? (this.cancelCapture(),this.updateRecordButtons(),this.say("Grabación cancelada.")) : this.finishCapture();
      }
    };
    button.addEventListener("pointerup",event=>release(event,false));
    button.addEventListener("pointercancel",event=>release(event,true));
    button.addEventListener("contextmenu",event=>event.preventDefault());
    button.onclick=event=>{
      if(skipClick && event.detail!==0) { skipClick=false; return; }
      if(this.capture?.index===index) this.finishCapture();
      else if(!this.capture) void this.startCapture(index);
    };
    return button;
  }
  async factory(id) {
    if (!this.libraryAudio.has(id)) {
      this.libraryAudio.set(id,this.renderLibraryClip(id).catch(error=>{this.libraryAudio.delete(id);throw error;}));
    }
    return this.libraryAudio.get(id);
  }
  async renderLibraryClip(id) {
    const item = window.fozBreaks.find(b => b.id === id);
    if (!item) throw new Error("Elige un break de la biblioteca.");
    const audio = window.fozAudioEngine;
    await audio.init();
    const ctx = audio.ctx;
    const kit = item.kit || "acoustic";
    if (!this.recordings.has(kit)) this.recordings.set(kit,window.fozSampler.fetchRecordedVoices(kit,ctx)
      .then(entries => new Map(entries)).catch(error => { this.recordings.delete(kit); throw error; }));
    const recorded = await this.recordings.get(kit);
    const rate = 44100;
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const step = 60 / item.bpm / 4;
    const time = Math.ceil(step * 32 * rate) / rate;
    const out = new Offline(2, Math.ceil(time * rate), rate);
    const bus = out.createDynamicsCompressor();
    bus.threshold.value = -13;
    bus.ratio.value = 3;
    bus.connect(out.destination);
    const levels = {kick:.92,snare:.86,hihat_closed:.45,hihat_open:.4,rimshot:.45,shaker:.4,clap:.60};
    for (const [voice,hits] of Object.entries(item.hits)) {
      const recordedVoice = recorded.get(voice);
      if (!recordedVoice) continue;
      for (const [i,v] of hits) {
        const source = out.createBufferSource(), gain = out.createGain();
        source.buffer = recordedVoice.buffer;
        gain.gain.value = levels[voice] * v;
        source.connect(gain); gain.connect(bus);
        source.start((i + (i % 2 ? item.swing * FoZConstants.SWING_FACTOR : 0)) * step);
      }
    }
    return { file:audio._audioBufferToWavBlob(await out.startRendering()), name:item.name, bars:2 };
  }
  makeVoice(ctx, destination, clip, at, bpm, stopAt = Infinity) {
    if (!clip?.buffer || clip.muted) return null;
    const length = clip.bars * 240 / bpm;
    const end = Math.min(at + length, stopAt);
    if (end <= at) return null;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = clip.buffer;
    src.playbackRate.value = clip.buffer.duration / length;
    const fade = Math.min(.008, (end - at) / 3);
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(clip.gain,at+fade);
    gain.gain.setValueAtTime(clip.gain,end-fade);
    gain.gain.linearRampToValueAtTime(0,end);
    src.connect(gain);
    const fx = this.makeEffect(ctx,clip.fx);
    if (fx) { gain.connect(fx); fx.connect(destination); } else gain.connect(destination);
    src.onended = () => { src.disconnect(); gain.disconnect(); fx?.disconnect(); };
    src.start(at); src.stop(end);
    return src;
  }
  makeEffect(ctx, type) {
    if (type === "tape") {
      const fx = ctx.createWaveShaper();
      fx.curve = Float32Array.from({length:257},(_,i)=>Math.tanh((i/128-1)*1.8)*.72);
      return fx;
    }
    if (type === "punch") {
      const fx = ctx.createDynamicsCompressor();
      fx.threshold.value=-19; fx.ratio.value=5; fx.attack.value=.008; fx.release.value=.14;
      return fx;
    }
    if (type === "warm" || type === "air") {
      const fx = ctx.createBiquadFilter();
      fx.type=type==="warm"?"lowpass":"highpass";
      fx.frequency.value=type==="warm"?3400:270;
      fx.Q.value=.7;
      return fx;
    }
    return null;
  }
  stopPreview() {
    if (!this.previewPlayer) return;
    this.previewPlayer.player.pause();
    URL.revokeObjectURL(this.previewPlayer.url);
    this.previewPlayer = null;
  }
  isEnabled(index) { return Boolean(this.slots[index] && !this.slots[index].muted && !this.stoppedSlots.has(index)); }
  deckState(index) {
    const clip=this.slots[index];
    if(!clip)return {key:"empty",label:"Pista libre"};
    if(this.stoppedSlots.has(index))return {key:"stopped",label:clip.muted?"Detenido · mute":"Detenido"};
    if(clip.muted)return {key:"muted",label:"Silenciado"};
    if(!window.fozSequencer?.isPlaying)return {key:"ready",label:"Listo"};
    return this.voices.get(index)?.size ? {key:"playing",label:"Sonando"} : {key:"queued",label:"En cola"};
  }
  updateDeckStates() {
    for (const row of document.querySelectorAll("[data-loop-deck]")) {
      const index=Number(row.dataset.loopDeck), clip=this.slots[index], state=this.deckState(index);
      row.dataset.loopState=state.key;
      const status=row.querySelector(".loop-deck-state");
      if(status && status.textContent!==state.label) status.textContent=state.label;
      if(!clip)continue;
      const play=row.querySelector("[data-loop-play]"), stop=row.querySelector("[data-loop-stop]"), mute=row.querySelector("[data-loop-mute]");
      const running=Boolean(window.fozSequencer?.isPlaying);
      if(play)play.disabled=running && !this.stoppedSlots.has(index);
      if(stop)stop.disabled=this.stoppedSlots.has(index);
      if(mute){mute.setAttribute("aria-pressed",String(clip.muted));mute.textContent=clip.muted?"Unmute":"Mute";}
    }
  }
  async playSlot(index) {
    if(!this.slots[index])return;
    if(window.fozAudioEngine.panicOn) throw new Error("Reactiva el audio antes de reproducir.");
    const seq=window.fozSequencer;
    if(!seq) throw new Error("Transporte no disponible.");
    this.stoppedSlots.delete(index);
    this.slots[index].barOffset=this.bar;
    this.updateDeckStates();
    if(!seq.isPlaying)await seq.start();
    this.updateDeckStates();
  }
  stopSlot(index) {
    if(!this.slots[index])return;
    this.stoppedSlots.add(index);
    this.halt(index);
    this.updateDeckStates();
  }
  async muteSlot(index) {
    const clip=this.slots[index];if(!clip)return;
    clip.muted=!clip.muted;
    if(clip.muted)this.halt(index);
    else clip.barOffset=this.bar;
    await this.persist();
  }
  scheduleBar(at, bpm, audio) {
    const bar = this.bar++;
    this.slots.forEach((clip,i) => {
      if (this.isEnabled(i) && (bar - (clip.barOffset || 0)) % clip.bars === 0) {
        const source = this.makeVoice(audio.ctx,audio.channel("looper"),clip,at,bpm);
        if (!source) return;
        const active = this.voices.get(i) || new Set();
        active.add(source);
        this.voices.set(i,active);
        source.addEventListener("ended",() => {active.delete(source);this.updateDeckStates();},{once:true});
      }
    });
    this.updateDeckStates();
  }
  halt(i) {
    const playing = this.voices.get(i);
    if (!playing) return;
    for (const voice of playing) {
      try { voice.stop(); } catch { /* Already ended. */ }
    }
    this.voices.delete(i);
  }
  stop() { this.voices.forEach((_,i) => this.halt(i)); this.stopPreview(); this.bar = 0; this.slots.forEach(clip=>{if(clip)delete clip.barOffset;}); this.updateDeckStates(); }
  renderOffline(ctx, destination, duration, bpm) {
    this.slots.forEach((clip,index) => {
      if (!this.isEnabled(index) || !clip?.buffer) return;
      for (let t=0; t<duration; t += clip.bars * 240 / bpm) this.makeVoice(ctx,destination,clip,t,bpm,duration);
    });
  }
  async sliceDeck(index) {
    const project=this.project;
    const audio=window.fozAudioEngine;
    await audio.init();
    await this.prepare(audio.ctx);
    const clip=this.slots[index];
    if(project!==this.project || !clip?.buffer) throw new Error("Carga un clip antes de cortarlo.");
    const pane=document.getElementById("loop-slicer");
    const keys=document.getElementById("loop-slice-keys");
    const display=document.getElementById("loop-slice-status");
    const trackPicker=document.getElementById("loop-slice-track");
    const graph=document.getElementById("loop-waveform");
    const assign=document.getElementById("loop-slice-assign");
    const original=clip.buffer, ctx=audio.ctx;
    pane.hidden=false;
    pane.open=true;
    trackPicker.replaceChildren(...window.fozProjectManager.getTrackDefs()
      .map(t=>new Option(t.name,t.id)));
    let selected=0, voice=null;
    const inBounds=()=>project===this.project && clip===this.slots[index];
    const cuts=Array.from({length:9},(_,i)=>Math.floor(original.length*i/8));
    const build=(part,reverse=false)=>{
      const start=cuts[part], end=cuts[part+1];
      const out=ctx.createBuffer(Math.min(2,original.numberOfChannels),end-start,original.sampleRate);
      const fade=Math.min(Math.floor(original.sampleRate*.005),Math.floor(out.length/4));
      for(let ch=0;ch<out.numberOfChannels;ch++){
        const data=original.getChannelData(ch), dest=out.getChannelData(ch);
        for(let i=0;i<dest.length;i++){
          const ramp=fade?Math.min(1,i/fade,(dest.length-1-i)/fade):1;
          dest[i]=data[reverse?end-i-1:start+i]*ramp;
        }
      }
      return out;
    };
    const draw=()=>{
      const g=graph.getContext("2d"), w=graph.width,h=graph.height;
      if(!g)return;
      g.fillStyle="#101624";g.fillRect(0,0,w,h);
      g.fillStyle="#234855";g.fillRect(selected*w/8,0,w/8,h);
      g.strokeStyle="#65e7e2";g.beginPath();
      const left=original.getChannelData(0);
      for(let x=0;x<w;x++){
        const from=Math.floor(x*left.length/w), to=Math.min(left.length,Math.floor((x+1)*left.length/w));
        let min=0,max=0;
        for(let i=from;i<to;i++){min=Math.min(min,left[i]);max=Math.max(max,left[i]);}
        g.moveTo(x,h*.5+min*h*.45);g.lineTo(x,h*.5+max*h*.45);
      }
      g.stroke();g.strokeStyle="#c1ccdf";g.beginPath();
      for(let i=1;i<8;i++){g.moveTo(i*w/8,0);g.lineTo(i*w/8,h);}
      g.stroke();
      display.textContent=clip.name+" · Corte "+(selected+1)+" de 8";
    };
    keys.replaceChildren(...Array.from({length:8},(_,part)=>{
      const button=document.createElement("button");
      button.type="button";button.className="btn-action";button.textContent=String(part+1);
      button.setAttribute("aria-label","Escuchar corte "+(part+1));
      button.onclick=()=>{
        if(!inBounds()){pane.hidden=true;return;}
        if(voice){try{voice.stop();}catch{}}
        selected=part;
        voice=ctx.createBufferSource();
        voice.buffer=build(part,document.getElementById("loop-slice-reverse").checked);
        voice.connect(audio.channel("looper"));voice.start();
        draw();
      };
      return button;
    }));
    assign.onclick=async ()=>{
      assign.disabled=true;
      try{
        if(!inBounds())throw new Error("El clip cambió. Abre otra vez el cortador.");
        const dest=trackPicker.value;
        const reversed=document.getElementById("loop-slice-reverse").checked;
        const blob=audio._audioBufferToWavBlob(build(selected,reversed));
        const file=new File([blob],"Corte "+(selected+1)+" - "+clip.name+(reversed?" (reverse)":"")+".wav",{type:"audio/wav"});
        await window.fozSampler.loadSample(dest,file);
        window.dispatchEvent(new Event("foz-user-samples-ready"));
        display.textContent="Corte "+(selected+1)+" asignado a "+trackPicker.selectedOptions[0].textContent+".";
      } catch(e){display.textContent=e.message;} finally{assign.disabled=false;}
    };
    draw();
  }
  mount() {
    const choices = document.getElementById("looper-library");
    for (const entry of window.fozBreaks) choices.add(new Option(entry.name,entry.id));
    const listen=document.getElementById("looper-listen");
    const add=document.getElementById("looper-add-first");
    document.getElementById("looper-preview-stop").onclick=()=>this.stopPreview();
    choices.onchange=()=>this.stopPreview();
    listen.onclick=async () => {
      this.stopPreview();
      const id=choices.value;
      listen.disabled=true;
      try {
        const {file}=await this.factory(id);
        if(choices.value!==id||window.fozAudioEngine.panicOn) return;
        const url=URL.createObjectURL(file), player=new Audio(url);
        this.previewPlayer={url,player};
        player.volume=.72;
        player.onended=()=>{ if (this.previewPlayer?.player===player) this.stopPreview(); };
        await player.play();
      } catch(e) { this.stopPreview(); this.say(e.message || "No se pudo escuchar el loop."); }
      finally { listen.disabled=false; }
    };
    add.onclick=async () => {
      add.disabled=true;
      const project=this.project;
      try {
        await this.ready;
        const slot=this.slots.findIndex((clip,i)=>!clip && this.capture?.index!==i);
        if(slot<0) throw new Error("Las doce pistas están ocupadas. Libera una o elige qué pista sustituir.");
        const pack=await this.factory(choices.value);
        if(project!==this.project || this.slots[slot] || this.capture?.index===slot) throw new Error("Cambió la pista libre. Vuelve a elegir.");
        this.stopPreview();
        await this.replace(slot,pack.file,pack.name,pack.bars);
      } catch(e) { this.say(e.message); }
      finally { add.disabled=false; }
    };
    this.render();
  }
  render() {
    const host = document.getElementById("looper-decks");
    if (!host) return;
    const openDecks = new Set([...host.querySelectorAll("details[data-loop-options][open]")].map(d=>d.dataset.loopOptions));
    host.replaceChildren();
    for (let i=0;i<this.slots.length;i++) {
      const clip = this.slots[i];
      const row = document.createElement("fieldset");
      row.className = "loop-deck" + (clip ? " occupied" : "");
      row.dataset.loopDeck=String(i);
      const head = document.createElement("legend");
      head.textContent = "Pista " + String(i+1).padStart(2,"0");
      const identity=document.createElement("div");identity.className="loop-identity";
      const name=document.createElement("strong");name.className="loop-name";name.textContent=clip?.name || "Sin clip";name.title=name.textContent;
      const status=document.createElement("span");status.className="loop-deck-state";
      identity.append(name,status);row.append(head,identity);
      if(clip){
        const transport=document.createElement("div");transport.className="loop-transport";transport.setAttribute("role","group");transport.setAttribute("aria-label","Transporte de pista "+(i+1));
        const control=(key,label,aria,action)=>{
          const button=document.createElement("button");button.type="button";button.className="btn-action loop-"+key;
          button.dataset["loop"+key[0].toUpperCase()+key.slice(1)]=String(i);button.textContent=label;
          button.setAttribute("aria-label",aria+" pista "+(i+1));button.onclick=async()=>{
            try{await action();}catch(e){this.say(e.message || "No se pudo completar.");}
          };transport.append(button);
        };
        control("play","▶ Play","Reproducir",()=>this.playSlot(i));
        control("stop","■ Stop","Detener",()=>this.stopSlot(i));
        control("mute","Mute","Mute",()=>this.muteSlot(i));
        row.append(transport);
      }
      const sources=document.createElement("div");sources.className="loop-source-actions";
      sources.append(this.recordButton(i));row.append(sources);
      const options = document.createElement("details");
      options.dataset.loopOptions=String(i);
      options.open=openDecks.has(String(i));
      const summary=document.createElement("summary");summary.textContent=clip?"Inspector · edición y FX":"Más opciones";
      const advanced=document.createElement("div");advanced.className="loop-advanced";options.append(summary,advanced);
      const add = (title,action,parent=advanced) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-action";
        btn.textContent = title;
        btn.onclick = async () => {
          btn.disabled = true;
          try { await action(); } catch (e) { this.say(e.message || "No se pudo completar."); }
          finally { btn.disabled = false; }
        };
        parent.append(btn);
      };
      const input = document.createElement("input");
      input.type="file"; input.accept="audio/*,.wav,.mp3,.ogg,.m4a,.flac"; input.hidden=true;
      input.onchange=async () => {
        const file=input.files[0];
        if (!file) return;
        try { await this.replace(i,file,file.name); } catch (err) { this.say(err.message); }
        finally { input.value=""; }
      };
      row.append(input);
      add("Importar audio", () => input.click(),sources);
      add("Cargar break", async () => {
        const project=this.project;
        this.say("Preparando break…");
        const selected=document.getElementById("looper-library").value;
        const pack=await this.factory(selected);
        if (this.project !== project) throw new Error("Cambió el proyecto; no se guardó el clip.");
        await this.replace(i,pack.file,pack.name,pack.bars);
      });
      add("Última toma", async () => {
        const project=this.project;
        const takes=await window.fozRecStudio.listTakes();
        const take=takes.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
        if (!take) throw new Error("Graba una toma en Voz primero.");
        if (this.project !== project) throw new Error("Cambió el proyecto; no se guardó el clip.");
        await this.replace(i,take.blob,take.name);
      });
      if (clip) {
        add("Cortar en 8",()=>this.sliceDeck(i));
        const bars=document.createElement("select"), barName=document.createElement("label");
        barName.textContent="Compases ";
        for (const n of [1,2,4,8]) bars.add(new Option(String(n),String(n)));
        bars.value=String(clip.bars);
        bars.onchange=async () => { clip.bars=Number(bars.value); this.halt(i); await this.persist(); };
        barName.append(bars); advanced.append(barName);
        const gain=document.createElement("input"), gainName=document.createElement("label");
        gainName.textContent="Volumen ";
        gain.type="range";gain.min="0";gain.max="1";gain.step=".01";gain.value=String(clip.gain);
        gain.onchange=async () => { clip.gain=Number(gain.value); await this.persist(); };
        gainName.append(gain); advanced.append(gainName);
        const fxLabel=document.createElement("label"), fxSelect=document.createElement("select");
        fxLabel.textContent="Color ";
        for (const [label,value] of [["Limpio","clean"],["Cálido","warm"],["Ligero","air"],["Cinta","tape"],["Pegada","punch"]]) {
          fxSelect.add(new Option(label,value));
        }
        fxSelect.value=clip.fx || "clean";
        fxSelect.onchange=async () => { clip.fx=fxSelect.value; await this.persist(); };
        fxLabel.append(fxSelect); advanced.append(fxLabel);
        add("Quitar",async () => { this.halt(i); this.stoppedSlots.delete(i); this.slots[i]=null; await this.persist(); });
      }
      row.append(options);
      host.append(row);
    }
    this.updateRecordButtons();
    this.updateDeckStates();
  }
}
window.fozClipLooper = new FoZClipLooper();

/* Four clip decks. Every repeat uses the same step times as the sequencer. */
class FoZClipLooper {
  constructor() {
    this.project = null;
    this.generation = 0;
    this.slots = Array(4).fill(null);
    this.voices = new Map();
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
        slots.map(s => s ? {name:s.name, file:s.file, bars:s.bars, gain:s.gain, muted:s.muted} : null), projectId);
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
    this.stop();
    this.project = project;
    this.slots = Array(4).fill(null);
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
    this.slots[index] = {buffer, file, name, bars: bars || prev?.bars || 2, gain:prev?.gain ?? .62, muted:false};
    await this.persist(project);
  }
  async persist(project = this.project) {
    try {
      await this.store(project.id, this.slots);
      this.say("Clips guardados en este navegador.");
    } catch { this.say("Sin espacio o permiso de almacenamiento: los cambios quedan solo en esta sesión."); }
    this.render();
  }
  async factory(id) {
    const item = window.fozBreaks.find(b => b.id === id);
    if (!item) throw new Error("Elige un break de la biblioteca.");
    const audio = window.fozAudioEngine;
    await audio.init();
    const ctx = audio.ctx;
    this.acoustic ||= window.fozSampler.fetchRecordedVoices("acoustic",ctx)
      .then(entries => new Map(entries)).catch(error => { this.acoustic = null; throw error; });
    const recorded = await this.acoustic;
    const rate = 44100;
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const step = 60 / item.bpm / 4;
    const time = Math.ceil(step * 32 * rate) / rate;
    const out = new Offline(2, Math.ceil(time * rate), rate);
    const bus = out.createDynamicsCompressor();
    bus.threshold.value = -13;
    bus.ratio.value = 3;
    bus.connect(out.destination);
    const levels = {kick:.92,snare:.86,hihat_closed:.45,hihat_open:.4,rimshot:.45,shaker:.4};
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
    src.connect(gain); gain.connect(destination);
    src.onended = () => { src.disconnect(); gain.disconnect(); };
    src.start(at); src.stop(end);
    return src;
  }
  scheduleBar(at, bpm, audio) {
    const bar = this.bar++;
    this.slots.forEach((clip,i) => {
      if (clip && bar % clip.bars === 0) {
        const source = this.makeVoice(audio.ctx,audio.masterCompressor,clip,at,bpm);
        if (!source) return;
        const active = this.voices.get(i) || new Set();
        active.add(source);
        this.voices.set(i,active);
        source.addEventListener("ended",() => active.delete(source),{once:true});
      }
    });
  }
  halt(i) {
    const playing = this.voices.get(i);
    if (!playing) return;
    for (const voice of playing) {
      try { voice.stop(); } catch { /* Already ended. */ }
    }
    this.voices.delete(i);
  }
  stop() { this.voices.forEach((_,i) => this.halt(i)); this.bar = 0; }
  renderOffline(ctx, destination, duration, bpm) {
    this.slots.forEach(clip => {
      if (!clip?.buffer || clip.muted) return;
      for (let t=0; t<duration; t += clip.bars * 240 / bpm) this.makeVoice(ctx,destination,clip,t,bpm,duration);
    });
  }
  mount() {
    const choices = document.getElementById("looper-library");
    for (const entry of window.fozBreaks) choices.add(new Option(entry.name,entry.id));
    this.render();
  }
  render() {
    const host = document.getElementById("looper-decks");
    if (!host) return;
    host.replaceChildren();
    for (let i=0;i<4;i++) {
      const clip = this.slots[i];
      const row = document.createElement("fieldset");
      row.className = "loop-deck";
      const head = document.createElement("legend");
      head.textContent = "Pista " + (i+1) + " · " + (clip?.name || "vacía");
      row.append(head);
      const add = (title,action) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-action";
        btn.textContent = title;
        btn.onclick = async () => {
          btn.disabled = true;
          try { await action(); } catch (e) { this.say(e.message || "No se pudo completar."); }
          finally { btn.disabled = false; }
        };
        row.append(btn);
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
      add("Importar audio", () => input.click());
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
        const bars=document.createElement("select"), barName=document.createElement("label");
        barName.textContent="Compases ";
        for (const n of [1,2,4,8]) bars.add(new Option(String(n),String(n)));
        bars.value=String(clip.bars);
        bars.onchange=async () => { clip.bars=Number(bars.value); this.halt(i); await this.persist(); };
        barName.append(bars); row.append(barName);
        const gain=document.createElement("input"), gainName=document.createElement("label");
        gainName.textContent="Volumen ";
        gain.type="range";gain.min="0";gain.max="1";gain.step=".01";gain.value=String(clip.gain);
        gain.onchange=async () => { clip.gain=Number(gain.value); await this.persist(); };
        gainName.append(gain); row.append(gainName);
        add(clip.muted?"Activar":"Silenciar",async () => { clip.muted=!clip.muted; if(clip.muted)this.halt(i); await this.persist(); });
        add("Quitar",async () => { this.halt(i); this.slots[i]=null; await this.persist(); });
      }
      host.append(row);
    }
  }
}
window.fozClipLooper = new FoZClipLooper();

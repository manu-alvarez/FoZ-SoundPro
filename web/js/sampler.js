/**
 * FoZ SoundPro — Sample Studio (muestras locales por pista) (v1.1)
 * ================================================================
 * Permite cargar una muestra de audio local (WAV/MP3/M4A/OGG/FLAC) en
 * cualquier pista del secuenciador y dispararla como las voces sintéticas.
 *
 * Notas de diseño:
 *  - Decodificación con decodeAudioData del contexto ONLINE (soporte universal;
 *    el OfflineAudioContext no se usa para decodificar por compatibilidad).
 *  - El resampleo entre buffer y contexto lo resuelve la propia spec de
 *    AudioBufferSourceNode (playbackRate 1), sin conversión manual.
 *  - Los archivos de usuario se guardan por proyecto en IndexedDB, no en Git ni .foz.
 */

class FoZSampler {
  constructor() {
    // trackId -> { buffer: AudioBuffer, name: string, duration: number, sampleRate }
    this.samples = new Map();
    this.kitSamples = new Map();
    this.kitKey = "foz-recorded-kit-v1";
    this.kitId = "tr808";
    try {
      const stored = localStorage.getItem(this.kitKey);
      if (/^[a-z0-9_-]{1,24}$/.test(stored || "")) this.kitId = stored;
    } catch { /* Audio remains usable without local storage. */ }
    this.kitLoaded = false;
  }

  async loadRecordedKit(id, ctx) {
    const entries = id === "synth" ? [] : await this.fetchRecordedVoices(id, ctx);
    this.kitSamples = new Map(entries); // Commit only after every voice decodes.
    this.kitId = id;
    this.kitLoaded = true;
    try { localStorage.setItem(this.kitKey, id); } catch { /* Session-only mode. */ }
    return this.kitSamples.size;
  }

  async getCatalog() {
    if (!this.catalogPromise) {
      this.catalogPromise = fetch("./sounds/kits.json?v=1.5.1").then(response => {
        if (!response.ok) throw new Error("Biblioteca de sonidos no disponible.");
        return response.json();
      }).then(catalog => this.catalog = catalog).catch(err => {
        this.catalogPromise = null;
        throw err;
      });
    }
    return this.catalogPromise;
  }

  async fetchRecordedVoices(id, ctx) {
    await this.getCatalog();
    const kit = Object.hasOwn(this.catalog, id) ? this.catalog[id] : null;
    if (!kit || !kit.voices) throw new Error("Kit sin grabaciones.");
    return Promise.all(Object.entries(kit.voices).map(async ([track, path]) => {
      const response = await fetch(new URL("sounds/" + path, document.baseURI));
      if (!response.ok) throw new Error("No se pudo cargar " + path);
      const data = await response.arrayBuffer();
      const buffer = await ctx.decodeAudioData(data);
      return [track, { buffer, name: kit.label + " · " + track }];
    }));
  }

  useProject(project, ctx) {
    this.projectId = project.id;
    this.samples.clear();
    this.restoredProject = null;
    this.restoring = null;
    if (ctx) this.prepareUserSamples(ctx);
  }

  async sampleDb() {
    if (!this.dbPromise) this.dbPromise = new Promise((resolve,reject) => {
      const request = indexedDB.open("foz-user-samples",1);
      request.onupgradeneeded = () => request.result.createObjectStore("projects");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    }).catch(err => { this.dbPromise = null; throw err; });
    return this.dbPromise;
  }

  async sampleTransaction(projectId, payload) {
    const db = await this.sampleDb();
    return new Promise((resolve,reject) => {
      const tx = db.transaction("projects", payload ? "readwrite" : "readonly");
      const store = tx.objectStore("projects");
      const request = payload ? store.put(payload,projectId) : store.get(projectId);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  }

  prepareUserSamples(ctx) {
    const id = this.projectId;
    if (!id || id === this.restoredProject) return Promise.resolve();
    if (this.restoring) return this.restoring;
    const generation = this.restoring = this.sampleTransaction(id).then(async entries => {
      const decoded = await Promise.all((entries || []).map(async ([track,file]) => {
        try {
          const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
          return [track,{buffer,file,name:file.name,duration:buffer.duration,sampleRate:buffer.sampleRate}];
        } catch { return null; }
      }));
      if (this.restoring !== generation) return;
      this.samples = new Map(decoded.filter(Boolean));
      this.restoredProject = id;
      window.dispatchEvent(new Event("foz-user-samples-ready"));
    }).catch(() => {
      if (this.restoring === generation) {
        this.restoredProject = id;
        window.dispatchEvent(new Event("foz-sample-storage-unavailable"));
      }
    }).finally(() => { if (this.restoring === generation) this.restoring = null; });
    return generation;
  }

  async saveUserSamples() {
    const id = this.projectId;
    if (!id) return false;
    const entries = Array.from(this.samples,([track,value]) => [track,value.file]).filter(([,file])=>file);
    try { await this.sampleTransaction(id,entries); return true; }
    catch {
      window.dispatchEvent(new Event("foz-sample-storage-unavailable"));
      return false;
    }
  }

  isSupportedAudioFile(file) {
    const ext = (file.name || "").toLowerCase().split(".").pop();
    return ["wav", "mp3", "m4a", "aac", "ogg", "oga", "flac", "webm", "mp4"].includes(ext);
  }

  async loadSample(trackId, file) {
    const engine = window.fozAudioEngine;
    if (!engine) throw new Error("Motor de audio no disponible.");
    if (!this.isSupportedAudioFile(file)) {
      throw new Error("Formato no admitido. Usa WAV, MP3, M4A, AAC, OGG o FLAC.");
    }

    const projectId = this.projectId;
    await engine.init();
    await this.prepareUserSamples(engine.ctx);
    if (file.size > 4 * 1024 * 1024) throw new Error("Límite de 4 MB por muestra.");
    if (this.projectId !== projectId) throw new Error("Cambió el proyecto; no se importó la muestra.");

    const arrayBuffer = await file.arrayBuffer();
    const buffer = await new Promise((resolve, reject) => {
      engine.ctx.decodeAudioData(arrayBuffer, resolve, (err) => {
        reject(new Error("No se pudo decodificar el audio: " + (err && err.message ? err.message : "formato no soportado")));
      });
    });

    if (this.projectId !== projectId) throw new Error("Cambió el proyecto; no se importó la muestra.");
    if (buffer.duration > 15) throw new Error("Para audio de más de 15 segundos, usa el Looper.");
    this.samples.set(trackId, {
      file,
      buffer: buffer,
      name: file.name,
      duration: buffer.duration,
      sampleRate: buffer.sampleRate,
    });

    const saved = await this.saveUserSamples();
    return {...this.samples.get(trackId), saved};
  }

  hasSample(trackId) {
    return Boolean(this.getSample(trackId)?.buffer);
  }

  getSample(trackId) {
    return this.samples.get(trackId) || this.kitSamples.get(trackId) || null;
  }

  getSampleName(trackId) {
    const s = this.getSample(trackId);
    return s ? s.name : null;
  }

  async importKit(files) {
    const voiceIds = ["kick","snare","clap","hihat_closed","hihat_open","rimshot","crash","tom_low","tom_mid","cowbell","shaker"];
    const alias = {kick:"kick",bombo:"kick",snare:"snare",clap:"clap",hihat_closed:"hihat_closed",hihat_open:"hihat_open",hat:"hihat_closed",rim:"rimshot",crash:"crash",tom_low:"tom_low",tom_mid:"tom_mid",cow:"cowbell",cowbell:"cowbell",maracas:"shaker",shaker:"shaker"};
    let imported = 0, skipped = 0, synthesis = 0;
    for (const file of (files || [])) {
      const stem = (file.name || "").toLowerCase().replace(/\.wav$/, "");
      let vid = null;
      // 1) carpeta = voiceId (webkitdirectory) — prioridad absoluta
      const folder = (file.webkitRelativePath || "").split("/")[0].toLowerCase();
      if (voiceIds.includes(folder)) vid = folder;
      // 2) nombre de archivo exacto = voiceId
      else if (voiceIds.includes(stem)) vid = stem;
      // 3) substring sobre voiceIds (más larga primero, evita que "tom" coma "tom_low")
      if (!vid) {
        const ordered = [...voiceIds].sort((a, b) => b.length - a.length);
        for (const v of ordered) {
          if (stem.includes(v) || (file.webkitRelativePath || "").includes(v)) { vid = v; break; }
        }
      }
      // 4) alias por stem (entradas de usuario tipo "bombo", "cow", "maracas")
      if (!vid) {
        for (const [k, val] of Object.entries(alias)) {
          if (stem.includes(k)) { vid = val; break; }
        }
      }
      if (vid) {
        try { await this.loadSample(vid, file); imported++; }
        catch (e) { skipped++; }
      }
    }
    synthesis = window.fozProjectManager.getTrackDefs().filter(({id})=>!this.hasSample(id)).length;
    return {imported, skipped, synthesis};
  }

  clearSample(trackId) {
    this.samples.delete(trackId);
    return this.saveUserSamples();
  }

  /**
   * Dispara la muestra con la misma interfaz que las voces del motor:
   * triggerSample(trackId, time, velocity, destination).
   * Compatiple con el contexto online (preview/secuenciador) y con el
   * OfflineAudioContext del export (destination = compresor offline).
   */
  triggerSample(trackId, time = 0, velocity = 1.0, destination = null) {
    const engine = window.fozAudioEngine;
    if (!engine || !engine.ctx) return;

    const sample = this.getSample(trackId);
    if (!sample || !sample.buffer) return;

    const baseCtx = destination ? destination.context : engine.ctx;
    const dest = destination || engine.masterCompressor;

    const src = baseCtx.createBufferSource();
    src.buffer = sample.buffer;

    const t = time > 0 ? time : baseCtx.currentTime;
    const gain = baseCtx.createGain();
    gain.gain.setValueAtTime(Math.max(0.05, Math.min(1.0, velocity)), t);
    src.connect(gain);
    gain.connect(dest);

    src.start(t);
    src.stop(t + sample.buffer.duration + 0.05);
  }
}

window.fozSampler = new FoZSampler();

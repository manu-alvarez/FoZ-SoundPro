/* Private sample browser: lists metadata without fetching audio until requested. */
window.fozSoundLibrary = {
  files: [],
  player: null,
  stop() {
    if (!this.player) return;
    this.player.audio.pause();
    if (this.player.url.startsWith("blob:")) URL.revokeObjectURL(this.player.url);
    this.player = null;
  },
  database() {
    if (!this.db) this.db = new Promise((resolve,reject) => {
      const r=indexedDB.open("foz-personal-sound-bank",1);
      r.onupgradeneeded=()=>r.result.createObjectStore("sounds",{keyPath:"key"});
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(r.error);
    }).catch(error=>{this.db=null;throw error;});
    return this.db;
  },
  async transaction(mode,command) {
    const db=await this.database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("sounds",mode), request=command(tx.objectStore("sounds"));
      tx.oncomplete=()=>resolve(request?.result);
      tx.onerror=tx.onabort=()=>reject(tx.error);
    });
  },
  async refreshLocal() { this.files=await this.transaction("readonly",t=>t.getAll()); },
  async mount(sampler,manager,audio,onAssign,toast) {
    const picker=document.getElementById("library-sample"), tracks=document.getElementById("library-track");
    const find=document.getElementById("library-search"), group=document.getElementById("library-group");
    const count=document.getElementById("library-count"), assign=document.getElementById("library-assign");
    const audition=document.getElementById("library-audition"), clear=document.getElementById("library-remove");
    const importInput=document.getElementById("library-import");
    for(const t of manager.getTrackDefs()) tracks.add(new Option(t.name,t.id));
    const builtin=[];
    try {
      const catalog=await sampler.getCatalog();
      for(const kit of Object.values(catalog)) for(const [voice,path] of Object.entries(kit.voices)) {
        const name=manager.getTrackDefs().find(t=>t.id===voice)?.name || voice;
        builtin.push({key:path,name,group:kit.label,file:path});
      }
    } catch { /* The personal bank is still available. */ }
    try {
      const response=await fetch("./sounds/sample-bank.json?v=1.5.1");
      if(response.ok) for(const entry of await response.json()) builtin.push({...entry,key:entry.file});
    } catch { /* Core factory kits stay available. */ }
    try { await this.refreshLocal(); } catch { /* Read-only factory bank. */ }
    const items=()=>[...builtin,...this.files];
    const chosen=()=>items().find(row=>row.key===picker.value);
    const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
    const updateControls=()=>{
      const row=chosen();
      assign.disabled=audition.disabled=!row;
      clear.hidden=!row?.blob;
    };
    const refresh=()=>{
      const current=picker.value, type=group.value;
      const all=items();
      const sets=[...new Set(all.map(r=>r.group))];
      group.replaceChildren(new Option("Todas las colecciones",""),...sets.map(s=>new Option(s,s)));
      group.value=sets.includes(type)?type:"";
      const terms=normalize(find.value.trim()).split(/\s+/);
      const filtered=all.filter(row=>(!group.value||row.group===group.value)
        && terms.every(term=>normalize(row.name+" "+row.group).includes(term)));
      picker.replaceChildren(...filtered.map(row=>new Option(row.name+" · "+row.group,row.key)));
      if(filtered.some(row=>row.key===current))picker.value=current;
      count.textContent=filtered.length+" de "+all.length+" muestras";
      updateControls();
    };
    refresh();
    find.oninput=group.onchange=()=>{this.stop();refresh();};
    picker.onchange=()=>{this.stop();updateControls();};
    document.getElementById("library-stop").onclick=()=>this.stop();
    audition.onclick=async ()=>{
      this.stop();
      const row=chosen(); if(!row||audio.panicOn)return;
      const url=row.blob?URL.createObjectURL(row.blob):new URL("sounds/"+row.file,document.baseURI).href;
      const player=new Audio(url);
      this.player={url,audio:player}; player.volume=.72;
      player.onended=()=>{if(this.player?.audio===player)this.stop();};
      try{await player.play();}catch {if(this.player?.audio===player)this.stop();toast("No se pudo escuchar la muestra.");}
    };
    assign.onclick=async ()=>{
      assign.disabled=true; this.stop();
      const projectId=sampler.projectId, row=chosen(), track=tracks.value;
      if(!row)return updateControls();
      try {
        await audio.init();
        let blob=row.blob;
        if(!blob){
          const response=await fetch(new URL("sounds/"+row.file,document.baseURI));
          if(!response.ok)throw new Error("No se pudo cargar la muestra.");
          blob=await response.blob();
        }
        const file=row.blob || new File([blob],row.name+"."+row.file.split(".").pop(),{type:blob.type});
        if(sampler.projectId!==projectId)throw new Error("Cambió el proyecto; no se asignó la muestra.");
        await sampler.loadSample(track,file);
        audio.triggerInstrument(track,0,.8);
        onAssign();
      } catch(e){toast(e.message);}
      finally{updateControls();}
    };
    document.getElementById("library-import-button").onclick=()=>importInput.click();
    importInput.onchange=async ()=>{
      let countAdded=0, skipped=0;
      const pending=[];
      const known=new Map(this.files.map(x=>[x.key,x]));
      let total=this.files.reduce((sum,row)=>sum+row.blob.size,0);
      for(const file of Array.from(importInput.files || [])){
        const key="local:"+[file.name,file.size,file.lastModified].join(":");
        if(!sampler.isSupportedAudioFile(file)||file.size>4*1024*1024||known.has(key)||known.size>=200||total+file.size>128*1024*1024){skipped++;continue;}
        const item={key,name:file.name,group:"Mis sonidos",blob:file};
        known.set(key,item);total+=file.size;pending.push(item);countAdded++;
      }
      try {
        if(pending.length)await this.transaction("readwrite",db=>{for(const entry of pending)db.put(entry);});
        await this.refreshLocal();refresh();
        toast(countAdded+" añadidas · "+skipped+" omitidas (duplicadas, formato o límite).");
      } catch {toast("No se pudo guardar la biblioteca local.");}
      finally {importInput.value="";}
    };
    clear.onclick=async ()=>{
      const row=chosen(); if(!row?.blob)return;
      this.stop();
      try{await this.transaction("readwrite",db=>db.delete(row.key));await this.refreshLocal();refresh();}
      catch {toast("No se pudo retirar la muestra local.");}
    };
  }
};

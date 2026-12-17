/* Polyphonic Web Audio synth. All notes use AudioContext time in live and offline graphs. */
(() => {
  const {finite}=FoZMix;
  const forms=["sine","triangle","sawtooth","square","pulse","table"];
  const filters=["lowpass","highpass","bandpass","notch"];
  const names=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
  const scales={"Cromática":[0,1,2,3,4,5,6,7,8,9,10,11],"Mayor":[0,2,4,5,7,9,11],"Menor natural":[0,2,3,5,7,8,10],"Menor armónica":[0,2,3,5,7,8,11],"Dórica":[0,2,3,5,7,9,10],"Frigia":[0,1,3,5,7,8,10],"Pentatónica":[0,3,5,7,10],"Blues":[0,3,5,6,7,10]};
  const chords={"Single":[0],"Power":[0,7],"Triada":[0,4,7],"7ª":[0,4,7,10],"Sus2":[0,2,7],"Sus4":[0,5,7]};
  const base={osc:"sawtooth",osc2:"triangle",blend:.35,sub:.08,noise:0,pwm:.5,semi:0,detune:7,unison:1,
    pink:false,subDown:false,ring:0,filter:"lowpass",cut:2600,q:.8,filterEnv:900,keyTrack:.15, steep:false,a:.014,d:.17,s:.6,r:.23,fa:.01,fd:.15,fs:.2,fr:.18,
    mono:false,glide:0,lfo:"sine",lfo2:"triangle",lfoHz:4.8,lfo2Hz:1.2,lfoPitch:0,lfoFilter:0,lfoSync:false,lfo2Sync:false};
  const factory={
    "808 Sub":{osc:"sine",osc2:"triangle",blend:.1,sub:.05,cut:360,q:.5,a:.004,d:.38,s:.85,r:.32},
    "Reese Bass":{osc:"sawtooth",osc2:"sawtooth",unison:3,detune:21,blend:.46,cut:1250,sub:.28,lfoFilter:65},
    "Acid 303":{osc:"sawtooth",blend:0,sub:0,cut:740,q:9,filterEnv:3600,mono:true,glide:.045,fd:.085,a:.003,d:.13,s:.7,r:.085},
    "Trap Bell":{osc:"sine",osc2:"table",semi:12,blend:.4,sub:0,cut:7200,a:.004,d:.42,s:.07,r:.58},
    "Boom Bap Keys":{osc:"triangle",osc2:"sine",semi:12,blend:.25,cut:2900,a:.005,d:.38,s:.22,r:.24,lfoPitch:4},
    "Lo-Fi Pad":{osc:"triangle",osc2:"table",blend:.28,detune:16,cut:1400,a:.45,d:.48,s:.67,r:.9,noise:.03,lfoFilter:170},
    "Pluck Arp":{osc:"pulse",pwm:.3,osc2:"triangle",sub:0,cut:1700,filterEnv:2800,a:.006,d:.14,s:.08,r:.14},
    "Brass Stab":{osc:"sawtooth",osc2:"pulse",detune:10,cut:1700,filterEnv:3400,a:.04,d:.16,s:.55,r:.13,unison:2},
    "G-Funk Lead":{osc:"sawtooth",osc2:"triangle",blend:.23,cut:2700,mono:true,glide:.085,lfoPitch:23,lfoHz:5.8},
    "Drill Sliding 808":{osc:"sine",osc2:"triangle",blend:.17,cut:550,sub:.09,mono:true,glide:.14,r:.18},
    "Jungle Sub":{osc:"sine",osc2:"square",cut:260,blend:.12,sub:.15,mono:true,glide:.02,a:.006,r:.1},
    "Breakbeat Organ":{osc:"table",osc2:"square",semi:12,blend:.16,cut:5200,a:.01,s:.84,r:.08,lfoFilter:55},
    "Glass Lead":{osc:"triangle",osc2:"sine",semi:19,blend:.38,cut:9200,a:.015,d:.3,s:.32,r:.48,lfoPitch:8},
    "Pulse Arcade":{osc:"pulse",pwm:.19,osc2:"square",semi:12,blend:.2,cut:4600,d:.1,s:.32,r:.06},
    "Noir Drone":{osc:"sawtooth",osc2:"triangle",detune:25,cut:480,a:.7,s:.94,r:1.5,noise:.08,unison:3,lfoFilter:220,lfo2Hz:.25},
    "Air Strings":{osc:"sawtooth",osc2:"triangle",unison:3,detune:13,sub:0,cut:4200,a:.27,d:.42,s:.72,r:.64,lfoPitch:10}
  };
  const nKey=n=>names[n%12]+(Math.floor(n/12)-1);
  const hz=n=>440*2**((n-69)/12);
  const set=(p,v,t)=>p.setTargetAtTime(v,t,.009);
  function patch(raw){
    const p={...base};raw||={};
    const values={blend:[0,1],sub:[0,.8],noise:[0,.4],ring:[0,1],pwm:[.06,.94],semi:[-24,24],detune:[0,45],unison:[1,5],cut:[40,18000],
      q:[.2,12],filterEnv:[-12000,12000],keyTrack:[0,1],a:[.003,2],d:[.01,2],s:[0,1],r:[.02,2],fa:[.003,2],fd:[.01,2],fs:[0,1],fr:[.02,2],
      glide:[0,.5],lfoHz:[.08,24],lfo2Hz:[.08,24],lfoPitch:[0,100],lfoFilter:[0,3000]};
    for(const [k,[a,b]] of Object.entries(values))p[k]=finite(raw[k],a,b,p[k]);
    p.unison=Math.round(p.unison);p.semi=Math.round(p.semi);
    for(const k of ["mono","steep","lfoSync","lfo2Sync","pink","subDown"])p[k]=!!raw[k];
    for(const k of ["osc","osc2"])if(forms.includes(raw[k]))p[k]=raw[k];
    for(const k of ["lfo","lfo2"])if(forms.slice(0,4).includes(raw[k]))p[k]=raw[k];
    if(filters.includes(raw.filter))p.filter=raw.filter;
    return p;
  }
  function state(raw){
    raw||={};const notes=[];
    if(Array.isArray(raw.notes))for(const v of raw.notes.slice(0,512)){
      if(!Number.isInteger(v?.n)||v.n<12||v.n>119||!Number.isInteger(v.step)||v.step<0||v.step>63)continue;
      if(notes.some(x=>x.n===v.n&&x.step===v.step))continue;
      notes.push({n:v.n,step:v.step,len:Math.round(finite(v.len,1,64-v.step,1)),v:finite(v.v,.05,1,.75),part:v.part==="bass"?"bass":"lead"});
    }
    const presets={};for(const [k,v] of Object.entries(raw.presets||{}).slice(0,24))
      if(k.length<=40&&!["__proto__","constructor","prototype"].includes(k))presets[k]=patch(v);
    return {version:1,patch:patch(raw.patch),notes,presets,oct:Math.round(finite(raw.oct,2,7,4)),
      root:Math.round(finite(raw.root,0,11,0)),scale:Object.hasOwn(scales,raw.scale)?raw.scale:"Cromática",
      chord:Object.hasOwn(chords,raw.chord)?raw.chord:"Single",arp:["Off","Up","Down","Up-Down","Random"].includes(raw.arp)?raw.arp:"Off",
      arpOct:Math.round(finite(raw.arpOct,1,3,1)),gate:finite(raw.gate,.15,1,.7),eco:!!raw.eco};
  }
  class Sound {
    constructor(ctx,destination,bpm=90){Object.assign(this,{ctx,destination,bpm,voices:new Set(),bendByKey:new Map()});this.previous=0;}
    waveform(osc,form,pwm){
      if(form!=="pulse"&&form!=="table"){osc.type=form;return;}
      const real=new Float32Array(34),imag=new Float32Array(34);
      for(let i=1;i<34;i++){
        if(form==="pulse"){real[i]=Math.sin(2*Math.PI*i*pwm)/(i*Math.PI);imag[i]=(1-Math.cos(2*Math.PI*i*pwm))/(i*Math.PI);}
        else imag[i]=([0,1,.28,.35,.12,.18,.07,.08][i]||0)/(i>4?1.5:1);
      }
      osc.setPeriodicWave(this.ctx.createPeriodicWave(real,imag));
    }
    voice(n,vel,at,p,duration=0,bend=0,mod=0,max=12){
      const ctx=this.ctx,t=Math.max(at,ctx.currentTime),f=hz(n),start=this.previous;
      if(p.mono){for(const voice of this.voices)if(!voice.ending)this.release(voice,t,.006);}
      const active=[...this.voices].filter(v=>v.endAt==null||v.endAt>t+.01);
      if(active.length>=max){
        const stolen=active.find(v=>v.endAt!=null)||active[0];
        this.release(stolen,t,.005);
      }
      const make=(v)=>{const a=ctx.createGain();a.gain.value=v;return a;};
      const mix=make(1),amp=make(0),bus=make(.14),main=ctx.createBiquadFilter(),extra=p.steep?ctx.createBiquadFilter():null;
      const cutoff=finite(p.cut*2**((n-60)*p.keyTrack/12),30,ctx.sampleRate*.42,1200);
      const nodes=[mix,amp,bus,main],sources=[],pitched=[];
      const bound=f=>finite(f,30,ctx.sampleRate*.46,1000);
      function env(node){
        node.type=p.filter;node.Q.value=p.q;node.frequency.setValueAtTime(cutoff,t);
        node.frequency.linearRampToValueAtTime(bound(cutoff+p.filterEnv),t+p.fa);
        node.frequency.linearRampToValueAtTime(bound(cutoff+p.filterEnv*p.fs),t+p.fa+p.fd);
      }
      env(main);mix.connect(main);if(extra){env(extra);main.connect(extra);extra.connect(amp);nodes.push(extra);}else main.connect(amp);
      amp.connect(bus);bus.connect(this.destination);
      const attack=Math.max(.001,vel);
      amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(attack,t+p.a);
      amp.gain.linearRampToValueAtTime(attack*p.s,t+p.a+p.d);
      const add=(form,mult,vol,det,pan=0)=>{
        if(vol<.001)return;
        const osc=ctx.createOscillator(),g=make(vol);this.waveform(osc,form,p.pwm);
        osc.frequency.setValueAtTime(p.mono&&p.glide&&start?start*mult:f*mult,t);
        if(p.mono&&p.glide&&start)osc.frequency.exponentialRampToValueAtTime(f*mult,t+p.glide);
        osc.detune.value=det+bend;
        osc.connect(g);
        if(p.ring>.001&&mult===1){
          const ring=ctx.createOscillator(),depth=make(vol*p.ring*.7);
          ring.frequency.value=f*1.5;ring.connect(depth);depth.connect(g.gain);ring.start(t);
          sources.push(ring);nodes.push(ring,depth);
        }
        if(pan&&ctx.createStereoPanner){
          const sp=ctx.createStereoPanner();sp.pan.value=pan;g.connect(sp);sp.connect(mix);nodes.push(sp);
        }else g.connect(mix);
        nodes.push(osc,g);sources.push(osc);pitched.push({osc,det});
        osc.start(t);
      };
      for(let i=0;i<p.unison;i++){
        const spread=p.unison>1?i/(p.unison-1)*2-1:0;
        add(p.osc,1,(1-p.blend)*.78/p.unison,spread*p.detune,spread*.65);
      }
      add(p.osc2,2**(p.semi/12),p.blend*.76,p.detune*.5);
      add("sine",p.subDown ? .25 : .5,p.sub*.7,0);
      if(p.noise>.001){
        const noise=ctx.createBufferSource(),g=make(p.noise),buf=ctx.createBuffer(1,16384,ctx.sampleRate),x=buf.getChannelData(0);
        let seed=14781,b0=0,b1=0,b2=0;
        for(let i=0;i<x.length;i++){
          seed=(Math.imul(seed,1664525)+1013904223)|0;const white=seed/2147483648;
          if(p.pink){
            b0=.99765*b0+white*.099046; b1=.963*b1+white*.2965164;b2=.57*b2+white*1.0526913;
            x[i]=(b0+b1+b2+white*.1848)*.16;
          }else x[i]=white;
        }
        noise.buffer=buf;noise.loop=true;noise.connect(g);g.connect(mix);noise.start(t);
        sources.push(noise);nodes.push(noise,g);
      }
      const modulator=(type,frequency,sync,amount,params)=>{
        const osc=ctx.createOscillator(),g=make(amount);
        osc.type=type;osc.frequency.value=sync?this.bpm/60*frequency:frequency;
        osc.connect(g);for(const param of params)g.connect(param);osc.start(t);sources.push(osc);nodes.push(osc,g);return g;
      };
      const vibrato=modulator(p.lfo,p.lfoHz,p.lfoSync,p.lfoPitch+mod,pitched.map(x=>x.osc.detune));
      modulator(p.lfo2,p.lfo2Hz,p.lfo2Sync,p.lfoFilter,extra?[main.frequency,extra.frequency]:[main.frequency]);
      const voice={sources,nodes,amp,main,extra,cutoff,p,pitched,vibrato,start:t};
      sources[0].onended=()=>{nodes.forEach(node=>node.disconnect());this.voices.delete(voice);};
      this.voices.add(voice);this.previous=f;
      if(duration)this.release(voice,t+duration,p.r);
      return voice;
    }
    release(v,where=this.ctx.currentTime,length=v.p.r){
      const at=Math.max(this.ctx.currentTime,where),tol=.002;
      if(v.endAt!=null&&v.endAt<=at+length+tol)return;
      const p=v.amp.gain;
      if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(at);
      else {
        const elapsed=Math.max(0,at-v.start);
        const estimate=elapsed<v.p.a?elapsed/v.p.a:elapsed<v.p.a+v.p.d?1-(1-v.p.s)*(elapsed-v.p.a)/v.p.d:v.p.s;
        p.cancelScheduledValues(at);p.setValueAtTime(finite(estimate,0,1,0),at);
      }
      p.linearRampToValueAtTime(0,at+length);
      for(const node of [v.main,v.extra].filter(Boolean)){
        node.frequency.cancelScheduledValues(at);
        node.frequency.setTargetAtTime(v.cutoff,at,Math.max(.003,v.p.fr/4));
      }
      v.endAt=at+length+.004;
      for(const src of v.sources)try{src.stop(v.endAt);}catch{}
    }
    allOff(){
      for(const v of this.voices)this.release(v,this.ctx.currentTime,.009);
      this.previous=0;
    }
  }
  const el=(tag,label="",cls="")=>Object.assign(document.createElement(tag),{textContent:label,className:cls});
  class Synth {
    constructor(){this.keys=new Map();this.currentStep=0;this.arpIndex=0;this.bend=0;this.mod=0;}
    mount(panel,save){
      this.panel=panel;this.persist=save;
      window.addEventListener("foz-panic",()=>this.stop());
      window.addEventListener("blur",()=>this.releaseKeys());
      const keymap="awsedftgyhujkolp";
      const typing=e=>!!e.target.closest?.("input,textarea,select,button,[contenteditable]");
      window.addEventListener("keydown",e=>{
        if(e.repeat||typing(e)||e.altKey||e.ctrlKey||e.metaKey||!panel.classList.contains("active"))return;
        const n=keymap.indexOf(e.key.toLowerCase());if(n<0)return;
        e.preventDefault();this.press("key:"+e.code,this.s.oct*12+12+n,.75);
      });
      window.addEventListener("keyup",e=>this.up("key:"+e.code));
    }
    use(project){
      if(this.project===project)return;this.stop();this.project=project;project.studio||={};
      this.s=project.studio.synth=state(project.studio.synth);this.render();
    }
    save(){this.persist?.();}
    snap(n){
      const s=this.s,notes=scales[s.scale];
      while(n<119&&!notes.includes(((n-s.root)%12+12)%12))n++;
      return n;
    }
    async prepare(){
      const a=window.fozAudioEngine;await a.init();
      if(!this.sound)this.sound=new Sound(a.ctx,a.channel("synth"),this.project.bpm);
      this.sound.bpm=this.project.bpm;
      return this.sound;
    }
    press(id,n,v=.8){
      if(window.fozAudioEngine.panicOn||this.keys.has(id))return;
      const playable=chords[this.s.chord].map(delta=>this.snap(n+delta)).filter((n,i,a)=>n<=119&&a.indexOf(n)===i);
      const k={notes:playable,voices:[],v};this.keys.set(id,k);
      this.prepare().then(sound=>{
        if(this.keys.get(id)!==k||window.fozAudioEngine.panicOn)return;
        const t=sound.ctx.currentTime;
        if(this.s.arp==="Off"||!window.fozSequencer.isPlaying) k.voices=playable.map(n=>sound.voice(n,v,t,this.s.patch,0,this.bend,this.mod,this.s.eco?6:12));
        if(this.record&&window.fozSequencer.isPlaying)this.write(playable,this.currentStep,v);
      }).catch(e=>{this.keys.delete(id);this.say(e.message);});
    }
    up(id){
      const k=this.keys.get(id);if(!k)return;this.keys.delete(id);
      for(const voice of k.voices)this.sound?.release(voice);
    }
    releaseKeys(){for(const id of this.keys.keys())this.up(id);}
    stop(){this.keys.clear();this.sound?.allOff();this.arpIndex=0;this.bend=0;}
    changeBend(n){
      this.bend=finite(n,-200,200,0);if(!this.sound)return;
      for(const v of this.sound.voices)
        for(const {osc,det} of v.pitched)set(osc.detune,det+this.bend,this.sound.ctx.currentTime);
    }
    changeMod(n){
      this.mod=finite(n,0,65,0);if(!this.sound)return;
      for(const v of this.sound.voices)set(v.vibrato.gain,v.p.lfoPitch+this.mod,this.sound.ctx.currentTime);
    }
    schedule(step,t,bpm){
      if(!this.s||window.fozAudioEngine.panicOn)return;
      const a=window.fozAudioEngine,dt=15/bpm;if(!this.sound)this.sound=new Sound(a.ctx,a.channel("synth"),bpm);
      this.sound.bpm=bpm;this.currentStep=step;
      for(const note of this.s.notes)if(note.step===step)this.sound.voice(note.n,note.v,t,this.s.patch,dt*note.len,0,0,this.s.eco?6:12);
      if(this.s.arp==="Off")return;
      let active=[...new Set([...this.keys.values()].flatMap(k=>k.notes))].sort((a,b)=>a-b);
      if(!active.length)return;
      active=Array.from({length:this.s.arpOct},(_,i)=>active.map(n=>n+i*12)).flat().filter(n=>n<=119);
      if(this.s.arp==="Down")active.reverse();
      if(this.s.arp==="Up-Down")active.push(...active.slice(1,-1).reverse());
      const idx=this.s.arp==="Random"?Math.floor(Math.random()*active.length):this.arpIndex++%active.length;
      this.sound.voice(active[idx],.76,t,this.s.patch,dt*this.s.gate,this.bend,this.mod,this.s.eco?6:12);
    }
    write(notes,step,v){
      for(const n of notes)if(!this.s.notes.some(x=>x.n===n&&x.step===step)&&this.s.notes.length<512)
        this.s.notes.push({n,step,len:1,v,part:n<48?"bass":"lead"});
      this.save();this.renderRoll();
    }
    say(s){if(this.status)this.status.textContent=s;}
    generate(kind){
      if(this.s.notes.length&&!confirm("¿Sustituir las notas del Piano Roll por este patrón?"))return;
      const steps=this.project.stepsCount, p=this.s, chosen=scales[p.scale==="Cromática"?"Menor natural":p.scale];
      const at=(d)=>chosen[d%chosen.length]+12*Math.floor(d/chosen.length);
      const notes=[];
      for(let i=0;i<steps;i+=kind==="bass"?4:kind==="chords"?8:2){
        const root=[0,5,3,4][Math.floor(i/8)%4],part=kind==="bass"?"bass":"lead";
        const deltas=kind==="chords"?[0,2,4]:[kind==="arp"?(i/2)%3*2:0];
        for(const d of deltas)notes.push({step:i,n:(kind==="bass"?36:60)+p.root+at(root+d),len:Math.min(steps-i,kind==="chords"?7:kind==="bass"?3:1),v:.74,part});
      }
      this.s.notes=notes;this.save();this.renderRoll();this.say("Patrón local generado. Pulsa PLAY para escucharlo.");
    }
    renderRoll(){
      if(!this.grid)return;
      const count=this.project.stepsCount,from=Math.max(0,Math.min(count-1,(this.page||0)*16)),to=Math.min(from+16,count);
      this.grid.style.setProperty("--roll-cols",to-from);this.grid.replaceChildren();
      this.grid.append(el("small","Nota"));for(let s=from;s<to;s++)this.grid.append(el("small",String(s+1)));
      for(let n=(this.s.oct+3)*12-1;n>=(this.s.oct+1)*12;n--){
        this.grid.append(el("small",nKey(n),n%12===0?"studio-root-note":""));
        for(let step=from;step<to;step++){
          const note=this.s.notes.find(x=>x.n===n&&x.step===step), tail=this.s.notes.some(x=>x.n===n&&step>x.step&&step<x.step+x.len);
          const btn=el("button","",`studio-step ${step%4===0?"beat-head":""} ${tail?"studio-tail":""}`);
          btn.type="button";btn.setAttribute("aria-label",`${nKey(n)}, paso ${step+1}`);btn.setAttribute("aria-pressed",String(!!note));
          if(note){btn.title=note.len+" pasos · "+Math.round(note.v*100)+" %";btn.style.setProperty("--velocity",note.v);}
          btn.onclick=e=>{
            const existing=this.s.notes.find(x=>x.n===n&&x.step===step);
            if(existing&&e.shiftKey){this.selectNote=existing;this.rollEdit();}
            else if(existing){this.s.notes=this.s.notes.filter(x=>x!==existing);this.selectNote=null;this.save();this.renderRoll();this.rollEdit();}
            else if(this.s.notes.length<512){
              const value={step,n,len:1,v:.78,part:n<48?"bass":"lead"};this.s.notes.push(value);this.selectNote=value;
              this.save();this.renderRoll();this.rollEdit();this.press("roll",n,.78);setTimeout(()=>this.up("roll"),100);
            }
          };this.grid.append(btn);
        }
      }
    }
    rollEdit(){
      if(!this.noteEdit)return;
      const n=this.selectNote;this.noteEdit.replaceChildren();
      if(!n||!this.s.notes.includes(n)){this.noteEdit.append(el("small","Clic para añadir o quitar. Shift + clic para editar una nota existente."));return;}
      this.noteEdit.append(el("strong",nKey(n)+" · paso "+(n.step+1)));
      for(const [label,k,min,max,step] of [["Duración (pasos)","len",1,this.project.stepsCount-n.step,1],["Velocidad","v",.05,1,.01]]){
        const box=el("label",label),i=el("input");Object.assign(i,{type:"number",min,max,step,value:n[k]});
        i.onchange=()=>{n[k]=finite(Number(i.value),min,max,min);this.save();this.renderRoll();};box.append(i);this.noteEdit.append(box);
      }
    }
    render(){
      const panel=this.panel,s=this.s;
      const btn=(p,label,fn)=>{const b=el("button",label,"pro-toggle");b.onclick=fn;p.append(b);return b;};
      const toggle=(p,label,v,fn)=>{const b=btn(p,label,()=>{const val=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",String(val));fn(val);this.save();});b.setAttribute("aria-pressed",String(v));};
      const select=(p,label,values,current,fn)=>{const l=el("label",label,"pro-select"),x=el("select");x.setAttribute("aria-label",label);for(const k of values)x.add(new Option(k,k,false,String(k)===String(current)));
        x.onchange=()=>{fn(x.value);this.save();};l.append(x);p.append(l);return x;};
      const range=(p,label,k,min,max,step)=>{const box=el("label","","pro-range"),out=el("output",String(s.patch[k])),i=el("input");
        Object.assign(i,{type:"range",min,max,step,value:s.patch[k]});i.setAttribute("aria-label",label);
        i.oninput=()=>{s.patch[k]=Number(i.value);out.value=i.value;this.save();};box.append(el("span",label),i,out);p.append(box);return i;};
      panel.replaceChildren(el("h2","FoZ Synth Lab"),el("p","Del subgrave de Jungle al Reese de Drum & Bass: toca, secuencia y exporta el sintetizador sin conexión."));
      this.status=el("p","Los cambios de patch se aplican a las notas nuevas.");this.status.role="status";panel.append(this.status);
      const cards=el("section","","pro-rack"),tpl=el("div","","pro-toggle-row");
      select(tpl,"Preset",["Elegir…",...Object.keys(factory),...Object.keys(s.presets).map(n=>"★ "+n)],"",name=>{
        if(name==="Elegir…")return;
        s.patch=patch(name.startsWith("★ ")?s.presets[name.slice(2)]:factory[name]);this.render();this.say("Patch cargado: "+name);
      });
      const name=el("input");name.type="text";name.maxLength=40;name.placeholder="Nombre del patch";name.setAttribute("aria-label","Nombre del preset Synth");tpl.append(name);
      btn(tpl,"Guardar patch",()=>{const n=name.value.trim();if(!n||["__proto__","constructor","prototype"].includes(n)){name.focus();return;}
        if(!s.presets[n]&&Object.keys(s.presets).length>=24){this.say("Límite de 24 patches propios.");return;}s.presets[n]={...s.patch};this.save();this.render();this.say("Patch guardado: "+n);});
      const own=select(tpl,"Mis patches",["Elegir…",...Object.keys(s.presets)],"",()=>{});
      btn(tpl,"Borrar patch",()=>{if(!Object.hasOwn(s.presets,own.value))return;delete s.presets[own.value];this.save();this.render();});
      cards.append(tpl);
      const controls=el("div","","pro-control-grid");
      select(controls,"OSC 1",forms,s.patch.osc,v=>s.patch.osc=v);select(controls,"OSC 2",forms,s.patch.osc2,v=>s.patch.osc2=v);
      range(controls,"Mezcla OSC 2","blend",0,1,.01);range(controls,"OSC 2 semitonos","semi",-24,24,1);range(controls,"Sub","sub",0,.8,.01);range(controls,"Ruido","noise",0,.4,.01);
      toggle(controls,"Ruido rosa",s.patch.pink,v=>s.patch.pink=v);toggle(controls,"Sub −2 octavas",s.patch.subDown,v=>s.patch.subDown=v);
      range(controls,"Ring mod","ring",0,1,.025);
      range(controls,"Ancho pulso","pwm",.06,.94,.01);range(controls,"Unison","unison",1,5,1);range(controls,"Detune","detune",0,45,1);
      select(controls,"Filtro",filters,s.patch.filter,v=>s.patch.filter=v);
      range(controls,"Cutoff Hz","cut",40,18000,10);range(controls,"Resonancia","q",.2,12,.1);range(controls,"Env filtro","filterEnv",-12000,12000,50);range(controls,"Key tracking","keyTrack",0,1,.01);
      toggle(controls,"Filtro 24 dB",s.patch.steep,v=>s.patch.steep=v);toggle(controls,"Mono",s.patch.mono,v=>s.patch.mono=v);range(controls,"Glide s","glide",0,.5,.005);
      cards.append(controls);
      const env=el("details");env.append(el("summary","Envolventes y LFOs"));const inner=el("div","","pro-control-grid");
      for(const [label,k,min,max] of [["Amp A","a",.003,2],["Amp D","d",.01,2],["Amp S","s",0,1],["Amp R","r",.02,2],["Filtro A","fa",.003,2],["Filtro D","fd",.01,2],["Filtro S","fs",0,1],["Filtro R","fr",.02,2]])range(inner,label,k,min,max,.003);
      select(inner,"LFO 1",forms.slice(0,4),s.patch.lfo,v=>s.patch.lfo=v);range(inner,"Velocidad LFO 1","lfoHz",.08,24,.02);range(inner,"Vibrato (cents)","lfoPitch",0,100,1);toggle(inner,"LFO 1 sync",s.patch.lfoSync,v=>s.patch.lfoSync=v);
      select(inner,"LFO 2",forms.slice(0,4),s.patch.lfo2,v=>s.patch.lfo2=v);range(inner,"Velocidad LFO 2","lfo2Hz",.08,24,.02);range(inner,"LFO filtro","lfoFilter",0,3000,10);toggle(inner,"LFO 2 sync",s.patch.lfo2Sync,v=>s.patch.lfo2Sync=v);
      env.append(inner);cards.append(env);panel.append(cards);
      const play=el("section","","pro-rack"),opts=el("div","","pro-control-grid");play.append(el("h3","Teclado y arpegiador"));
      select(opts,"Octava",[2,3,4,5,6,7],s.oct,v=>{this.releaseKeys();s.oct=Number(v);this.render();});
      select(opts,"Escala",Object.keys(scales),s.scale,v=>s.scale=v);
      select(opts,"Tónica",names,names[s.root],v=>s.root=names.indexOf(v));
      select(opts,"Acorde",Object.keys(chords),s.chord,v=>s.chord=v);
      select(opts,"Arpegiador",["Off","Up","Down","Up-Down","Random"],s.arp,v=>{this.releaseKeys();s.arp=v;});
      select(opts,"Octavas arp.",[1,2,3],s.arpOct,v=>s.arpOct=Number(v));
      select(opts,"Gate arp.",[.25,.5,.7,.85,1],s.gate,v=>s.gate=Number(v));
      toggle(opts,"Ahorro CPU · 6 voces",s.eco,v=>s.eco=v);toggle(opts,"REC en Piano Roll",!!this.record,v=>this.record=v);
      play.append(opts);
      const piano=el("div","","studio-piano");
      for(let n=(s.oct+1)*12;n<(s.oct+3)*12;n++){
        const key=el("button",nKey(n),"studio-key "+(nKey(n).includes("♯")?"black":"white"));key.type="button";
        key.onpointerdown=e=>{key.setPointerCapture(e.pointerId);key.classList.add("held");const rect=key.getBoundingClientRect();
          this.press("touch:"+e.pointerId,n,finite((e.clientY-rect.top)/rect.height,.2,1,.8));};
        key.onpointerup=key.onpointercancel=e=>{this.up("touch:"+e.pointerId);key.classList.remove("held");};piano.append(key);
      }play.append(piano);
      const wheels=el("div","","pro-control-grid");
      for(const [label,lo,hi,apply] of [["Pitch Bend",-200,200,v=>this.changeBend(v)],["Mod Wheel",0,65,v=>this.changeMod(v)]]){
        const wrap=el("label",label,"pro-range"),i=el("input");Object.assign(i,{type:"range",min:lo,max:hi,value:0});
        i.oninput=()=>apply(Number(i.value));if(lo<0)i.onchange=()=>{i.value=0;apply(0);};wrap.append(i);wheels.append(wrap);
      }play.append(wheels,el("small","Teclado: A W S E D F T G Y H U J K O L P. El arpegiador sigue el transporte."));
      panel.append(play);
      const roll=el("section","","pro-rack"),bar=el("div","","pro-toggle-row");roll.append(el("h3","Piano Roll"),bar);
      for(let p=0;p<4;p++)btn(bar,"Página "+(p+1),()=>{if(p*16>=this.project.stepsCount){this.say("Amplía el proyecto a 32 o 64 pasos.");return;}this.page=p;this.renderRoll();});
      for(const [title,kind] of [["Acordes","chords"],["Bajo","bass"],["Arpegio","arp"]])btn(bar,"Generar "+title.toLowerCase(),()=>this.generate(kind));
      btn(bar,"Borrar notas",()=>{if(!this.s.notes.length||!confirm("¿Borrar solo el Piano Roll de este proyecto?"))return;this.s.notes=[];this.save();this.renderRoll();this.rollEdit();});
      const wrap=el("div","","studio-roll-wrap");this.grid=el("div","","studio-roll");wrap.append(this.grid);this.noteEdit=el("div","","pro-toggle-row");
      roll.append(wrap,this.noteEdit);panel.append(roll);this.renderRoll();this.rollEdit();
    }
  }
  function renderOffline(ctx,dest,project,cycles){
    const s=state(project.studio?.synth),dt=15/project.bpm,steps=project.stepsCount;
    if(!s.notes.length)return;
    const sound=new Sound(ctx,dest,project.bpm);
    for(let i=0;i<cycles;i++)for(const n of s.notes.slice().sort((a,b)=>a.step-b.step)){
      if(n.step>=steps)continue;
      const offset=n.step%2?dt*(project.swing||0)*FoZConstants.SWING_FACTOR:0;
      sound.voice(n.n,n.v,(i*steps+n.step)*dt+offset,s.patch,dt*n.len,0,0,s.eco?6:12);
    }
  }
  window.FoZSynth={hz,state,renderOffline};window.fozSynth=new Synth();
})();

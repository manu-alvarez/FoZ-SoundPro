/* Mixer / mastering editor; the current project owns all musical settings. */
(() => {
  "use strict";
  const M=window.FoZMix;
  const make=(tag,label,cls)=>Object.assign(document.createElement(tag),{textContent:label||"",className:cls||""});
  const header=(name,desc)=>{const a=make("header","","pro-header");a.append(make("h2",name),make("p",desc));return a;};
  class MixerUI {
    constructor(){this.project=null;this.last=0;this.clip=false;this.history=[];this.frequency=null;}
    mount(panel,save) {
      this.panel=panel;this.save=save;
      document.addEventListener("foz-frame",e=>this.draw(e.detail));
    }
    use(project) {
      if(!this.panel || this.project===project)return;
      this.project=project;project.studio ||= {};
      this.state=project.studio.mix=M.normalize(project.studio.mix);
      window.fozAudioEngine.setStudioMix(this.state);
      this.history=[];this.clip=false;
      this.render();
    }
    changed(){
      this.project.studio.mix=this.state;
      window.fozAudioEngine.setStudioMix(this.state);
      this.save();
    }
    range(parent,name,min,max,step,value,cb,fmt=n=>n.toFixed(1),kind=""){
      const row=make("label","","pro-range "+kind), title=make("span",name), out=make("output",fmt(value));
      const input=make("input");Object.assign(input,{type:"range",min,max,step,value});input.setAttribute("aria-label",name);
      input.addEventListener("input",()=>{const v=Number(input.value);out.textContent=fmt(v);cb(v);this.changed();});
      row.append(title,input,out);parent.append(row);return input;
    }
    toggle(parent,name,active,cb){
      const b=make("button",name,"pro-toggle");
      b.setAttribute("aria-pressed",String(active));b.addEventListener("click",()=>{
        const on=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",String(on));cb(on);this.changed();
      });parent.append(b);return b;
    }
    render(){
      const p=this.panel,m=this.state.master,Mix=window.FoZMix;
      const eqOpen=p.querySelector("#mix-master-eq")?.open || false;
      const masteringOpen=p.querySelector("#mix-mastering")?.open || false;
      p.replaceChildren(header("Mezcla / EQ","Ajusta niveles y silencia canales; abre los ajustes cuando los necesites."));
      const strips=make("div","","pro-strips");this.meters={};
      const landing=["sequencer","pads","looper","bases","vocal","deckA","deckB","synth"];
      for(const id of landing){
        if(!document.getElementById("tab-dj")&&id.startsWith("deck"))continue;
        if(!document.getElementById("tab-synth")&&id==="synth")continue;
        const c=this.state.channels[id],strip=make("section","","pro-strip");
        strip.dataset.mixChannel=id;
        const channelHeader=make("div","","mix-channel-heading");
        channelHeader.append(make("span",String(landing.indexOf(id)+1).padStart(2,"0"),"mix-channel-number"),make("h3",Mix.channels[id]));strip.append(channelHeader);
        const met=make("meter");Object.assign(met,{min:0,max:60,low:18,high:57,optimum:36,value:0});
        met.setAttribute("aria-label","Pico de "+Mix.channels[id]+" en dBFS");met.setAttribute("aria-valuetext","Sin señal");
        const meterBox=make("div","","mix-meter-box"),scale=make("div","","mix-meter-scale");
        ["−60","−36","−12","0"].forEach(t=>scale.append(make("span",t)));
        const label=make("small","Pico −∞ dBFS","mix-peak-value"),rms=make("small","RMS −∞ dBFS","mix-rms-value");
        meterBox.append(met,scale,label,rms);strip.append(meterBox);
        this.meters[id]={met,label,rms};
        const levels=make("div","","pro-vertical");
        const fader=this.range(levels,"Nivel",0,1.2,.01,c.level,v=>c.level=v,n=>Math.round(n*100)+" %","pro-fader");
        fader.setAttribute("aria-label","Nivel de "+Mix.channels[id]);
        strip.append(levels);
        const toggles=make("div","","pro-toggle-row");
        this.toggle(toggles,"Mute",c.mute,v=>c.mute=v);this.toggle(toggles,"Solo",c.solo,v=>c.solo=v);strip.append(toggles);
        const extra=make("details");extra.append(make("summary","Ajustes · EQ y envíos"));
        this.range(extra,"Trim",-18,12,.5,c.trim,v=>c.trim=v);
        this.range(extra,"Pan",-1,1,.05,c.pan,v=>c.pan=v,n=>n===0?"C":(n<0?"L ":"R ")+Math.round(Math.abs(n)*100));
        const eq=make("div","","pro-strip-eq");
        ["Graves","Medios","Agudos"].forEach((n,i)=>{
          const line=make("div","","pro-inline");
          this.range(line,n,-15,15,.5,c.eq[i],v=>c.eq[i]=v);
          this.toggle(line,"Kill "+n.toLowerCase(),c.kill[i],v=>c.kill[i]=v);eq.append(line);
        });extra.append(eq);
        for(const [k,n] of (id==="vocal"?[["duck","Ducking · bombo"]]:[["reverb","Reverb"],["delay","Delay"],["duck","Ducking · bombo"]]))
          this.range(extra,n,0,1,.05,c[k],v=>c[k]=v,n=>Math.round(n*100)+" %");
        strip.append(extra);strips.append(strip);
      }
      p.append(strips);
      const eq=make("details","","pro-rack studio-disclosure");eq.id="mix-master-eq";eq.open=eqOpen;
      eq.append(make("summary","Ecualizador maestro"),make("p","Arrastra una banda para ajustar frecuencia y ganancia. Pulsa PLAY o toca un pad para ver la señal."));
      this.canvas=make("canvas","","pro-spectrum");this.canvas.setAttribute("aria-label","Espectro y curva del EQ maestro");
      this.canvas.addEventListener("pointerdown",e=>{
        if(this.state.master.mode==="graphic")return;
        const rect=this.canvas.getBoundingClientRect();
        const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
        let best=.13,chosen=-1;
        m.bands.forEach((b,i)=>{const d=Math.hypot(Math.log(b.f/20)/Math.log(1000)-x, .5-b.g/36-y);if(d<best){best=d;chosen=i;}});
        if(chosen<0)return;
        this.canvas.setPointerCapture(e.pointerId);this.drag=chosen;
      });
      this.canvas.addEventListener("pointermove",e=>{
        if(this.drag==null)return;
        const r=this.canvas.getBoundingClientRect(),b=m.bands[this.drag];
        b.f=Math.round(20*Math.pow(1000,M.finite((e.clientX-r.left)/r.width,0,1)));
        b.g=Math.round(M.finite((.5-(e.clientY-r.top)/r.height)*36,-15,15)*2)/2;
        window.fozAudioEngine.setStudioMix(this.state);
      });
      const done=()=>{if(this.drag!=null){this.drag=null;this.changed();this.render();}};
      this.canvas.addEventListener("pointerup",done);this.canvas.addEventListener("pointercancel",done);
      eq.append(this.canvas);
      const toolbar=make("div","","pro-toggle-row");
      const presetList=make("select");presetList.setAttribute("aria-label","Presets del EQ");
      const empty=new Option("Elegir preset…","");presetList.add(empty);
      const custom=this.project.studio.eqPresets ||= {};
      for(const name of Object.keys(M.presets))presetList.add(new Option(name,"factory:"+name));
      for(const name of Object.keys(custom))presetList.add(new Option(name,"user:"+name));
      presetList.onchange=()=>{
        if(!presetList.value)return;
        const name=presetList.value.slice(presetList.value.indexOf(":")+1);
        if(presetList.value.startsWith("factory:")){
          m.bands=M.normalize().master.bands.map((b,i)=>({...b,g:M.presets[name][i]}));m.mode="param";
          m.hp=name==="Lo-Fi Cut"?100:0;m.lp=name==="Lo-Fi Cut"?5700:22000;
        }else this.state.master=M.normalize({master:custom[name]}).master;
        this.changed();this.render();
      };
      const save=make("button","Guardar preset","pro-toggle");
      const presetName=make("input");presetName.type="text";presetName.maxLength=40;
      presetName.placeholder="Nombre del preset";presetName.setAttribute("aria-label","Nombre del preset de ecualización");
      save.onclick=()=>{
        const name=presetName.value.trim();if(!name){presetName.focus();return;}
        if(["__proto__","prototype","constructor"].includes(name))return;
        custom[name]=JSON.parse(JSON.stringify(m));this.changed();this.render();
      };
      toolbar.append(presetList,presetName,save);eq.append(toolbar);
      this.toggle(toolbar,"Gráfico 10 bandas",m.mode==="graphic",v=>{m.mode=v?"graphic":"param";this.render();});
      const filters=make("div","","pro-control-grid");
      this.range(filters,"Pasa altos",0,500,5,m.hp,v=>m.hp=v,n=>n?n+" Hz":"Off");
      this.range(filters,"Pasa bajos",1000,22000,50,m.lp,v=>m.lp=v,n=>n===22000?"Off":n+" Hz");
      this.toggle(filters,"24 dB/oct",m.steep,v=>m.steep=v);eq.append(filters);
      const bands=make("div","","pro-control-grid");
      if(m.mode==="graphic") M.centers.forEach((f,i)=>this.range(bands,f+" Hz",-15,15,.5,m.graphic[i],v=>m.graphic[i]=v));
      else m.bands.forEach((b,i)=>{
        const card=make("div","","pro-band");card.append(make("strong","Banda "+(i+1)));
        this.toggle(card,"Activa",b.on,v=>b.on=v);
        const select=make("select");select.setAttribute("aria-label","Tipo de banda "+(i+1));
        ["Bell","Low Shelf","High Shelf","Notch","Band Pass"].forEach((l,j)=>select.add(new Option(l,M.types[j],false,b.type===M.types[j])));
        select.onchange=()=>{b.type=select.value;this.changed();};card.append(select);
        this.range(card,"Freq.",0,1,.001,Math.log(b.f/20)/Math.log(1000),v=>b.f=Math.round(20*1000**v),v=>Math.round(20*1000**v)+" Hz");
        this.range(card,"Ganancia",-15,15,.5,b.g,v=>b.g=v,n=>n.toFixed(1)+" dB");
        this.range(card,"Q",.2,12,.1,b.q,v=>b.q=v);bands.append(card);
      });eq.append(bands);p.append(eq);
      const master=make("details","","pro-rack studio-disclosure"), knobs=make("div","","pro-control-grid");master.id="mix-mastering";master.open=masteringOpen;
      master.append(make("summary","Mastering y medición"),make("p","Protección de pico siempre activa · techo −0,3 dBFS (pico de muestra)."));
      this.toggle(knobs,"Compresor 3 bandas",m.compress,v=>m.compress=v);
      this.toggle(knobs,"Graves mono · 120 Hz",m.monoBass,v=>m.monoBass=v);
      this.range(knobs,"Tape",0,1,.02,m.drive,v=>m.drive=v);
      this.range(knobs,"Anchura",0,1.5,.05,m.width,v=>m.width=v,n=>Math.round(n*100)+" %");master.append(knobs);
      this.readout=make("output","Esperando señal…","pro-readout");
      this.scope=make("canvas","","pro-scope");this.scope.setAttribute("aria-label","Vectorscopio estéreo");
      const reset=make("button","Borrar pico","pro-toggle");reset.onclick=()=>this.clip=false;
      master.append(this.readout,this.scope,reset);p.append(master);
      this.paintSpectrum();
    }
    fit(canvas){
      const r=canvas.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);
      const w=Math.round(r.width*d),h=Math.round(r.height*d);
      if(w>0&&h>0&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;}
      return canvas.getContext("2d");
    }
    paintSpectrum(){
      const c=this.canvas;if(!c)return;
      const x=this.fit(c),w=c.width,h=c.height, graph=window.fozAudioEngine.studioMaster;
      x.fillStyle="#091221";x.fillRect(0,0,w,h);
      x.strokeStyle="#263854";x.lineWidth=1;
      for(const d of [1/6,1/3,.5,2/3,5/6]){x.beginPath();x.moveTo(0,h*d);x.lineTo(w,h*d);x.stroke();}
      const n=160;
      if(!this.frequency)this.frequency=Float32Array.from({length:n},(_,i)=>20*1000**(i/(n-1)));
      if(graph){
        for(const [a,colour] of [[graph.pre,"#a986e290"],[graph.post,"#42ead7bb"]]){
          const cache=a.spectrum ||= new Float32Array(a.node.frequencyBinCount);a.node.getFloatFrequencyData(cache);
          x.beginPath();x.strokeStyle=colour;
          for(let i=0;i<n;i++){
            const index=Math.min(cache.length-1,Math.round(this.frequency[i]*a.node.fftSize/a.node.context.sampleRate));
            const db=M.finite(cache[index],-100,-15,-100);
            const y=h*(1-(db+100)/85);if(i)x.lineTo(w*i/(n-1),y);else x.moveTo(0,y);
          }x.stroke();
        }
      }
      const m=this.state.master;
      const response=graph?.response(this.frequency,m);x.beginPath();x.strokeStyle="#ffcb78";x.lineWidth=2;
      for(let i=0;i<n;i++){
        const d=response?M.finite(20*Math.log10(response[i]),-18,18,-18):0;
        const y=h*(.5-d/36);if(i)x.lineTo(w*i/(n-1),y);else x.moveTo(0,y);
      }x.stroke();
      if(m.mode==="param")m.bands.forEach((b,i)=>{
        const px=w*Math.log(b.f/20)/Math.log(1000),py=h*(.5-b.g/36);
        x.beginPath();x.fillStyle=b.on?"#ffcb78":"#8195ae";x.arc(px,py,8,0,Math.PI*2);x.fill();
        x.fillStyle="#101620";x.font="10px system-ui";x.textAlign="center";x.fillText(i+1,px,py+3);
      });
    }
    draw(now){
      if(!this.panel?.classList.contains("active")||now-this.last<33)return;
      this.last=now;this.paintSpectrum();
      const engine=window.fozAudioEngine,graph=engine.studioMaster;
      if(!graph)return;
      const fmt=n=>n>1e-5?(20*Math.log10(n)).toFixed(1):"−∞";
      for(const [id,ui] of Object.entries(this.meters)){
        const {peak,rms}=engine.studioMix.nodes[id].m.read();
        const peakDb=fmt(peak),rmsDb=fmt(rms),value=peak>1e-5?Math.max(0,Math.min(60,60+20*Math.log10(peak))):0;
        ui.met.value=value;ui.met.classList.toggle("near-clip",value>=57);
        const peakText="Pico "+peakDb+" dBFS",rmsText="RMS "+rmsDb+" dBFS";
        if(ui.label.textContent!==peakText)ui.label.textContent=peakText;
        if(ui.rms.textContent!==rmsText)ui.rms.textContent=rmsText;
        ui.met.setAttribute("aria-valuetext",peakText);
      }
      const {peak,rms}=graph.output.read();if(peak>=.965)this.clip=true;
      const [l,r]=graph.stereoMeters;l.read();r.read();
      const x=this.fit(this.scope),w=this.scope.width,h=this.scope.height;
      x.fillStyle="#091221";x.fillRect(0,0,w,h);x.strokeStyle="#24405a";
      x.beginPath();x.moveTo(0,h/2);x.lineTo(w,h/2);x.moveTo(w/2,0);x.lineTo(w/2,h);x.stroke();
      let lr=0,ll=0,rr=0;x.fillStyle="#42ead7";
      for(let i=0;i<l.wave.length;i++){
        const a=l.wave[i],b=r.wave[i];lr+=a*b;ll+=a*a;rr+=b*b;
        if(i%3===0)x.fillRect(w*(.5+(a-b)*.24),h*(.5-(a+b)*.24),1.5,1.5);
      }
      const k=graph.weighted.reduce((acc,m)=>acc+m.read().rms**2,0);
      if(!this.history.length || now-this.history.at(-1).time>=90)this.history.push({time:now,k});
      this.history=this.history.filter(v=>now-v.time<=3000);
      function lufs(values){const a=values.reduce((s,v)=>s+v.k,0)/Math.max(1,values.length);return a>1e-10?(-.691+10*Math.log10(a)).toFixed(1):"−∞";}
      this.readout.textContent=`Pico ${fmt(peak)} dBFS · RMS ${fmt(rms)} · Fase ${ll*rr>1e-14?(lr/Math.sqrt(ll*rr)).toFixed(2):"—"} · LUFS estimados ${lufs(this.history.filter(v=>now-v.time<=400))} M / ${lufs(this.history)} S${this.clip?" · Techo alcanzado":""}`;
    }
  }
  window.fozMixerUI=new MixerUI();
})();

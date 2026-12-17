/* Shared live/offline audio graph. No dependencies or network. */
(() => {
  "use strict";
  const channels = {
    sequencer:"Secuenciador", pads:"Pads", looper:"Looper", bases:"Bases",
    vocal:"Voz monitorizada", deckA:"Deck A", deckB:"Deck B", synth:"Synth Lab"
  };
  const finite = (n, lo, hi, fallback=lo) => Number.isFinite(n) ? Math.min(hi, Math.max(lo,n)) : fallback;
  const db = (n) => Math.pow(10, finite(n,-90,24)/20);
  const ceiling = db(-0.3);
  const centers = [31,63,125,250,500,1000,2000,4000,8000,16000];
  const types = ["peaking","lowshelf","highshelf","notch","bandpass"];
  const presets = {
    "Flat":[0,0,0,0,0,0], "Club Sub":[4,2,-1,-1,0,1], "Boom Bap Warm":[2,1,-1,0,-1,-3],
    "Trap Punch":[3,1,-3,1,1,2], "Vocal Air":[-2,-1,-2,1,2,4],
    "Late Night":[-5,-2,0,0,-1,-4], "Lo-Fi Cut":[-2,2,1,0,-3,-9]
  };
  function normalize(raw={}) {
    raw ||= {};
    const map={};
    for (const id of Object.keys(channels)) {
      const c=raw.channels?.[id] || {};
      map[id]={trim:finite(c.trim,-18,12,0),level:finite(c.level,0,1.2,1),pan:finite(c.pan,-1,1,0),
        eq:[0,1,2].map(i=>finite(c.eq?.[i],-15,15,0)),kill:[0,1,2].map(i=>!!c.kill?.[i]),
        mute:!!c.mute,solo:!!c.solo,reverb:finite(c.reverb,0,1,0),delay:finite(c.delay,0,1,0),duck:finite(c.duck,0,1,0)};
    }
    const m=raw.master || {};
    return {version:1, channels:map, master:{
      bands:[70,180,430,1200,3500,10000].map((f,i)=>{
        const b=m.bands?.[i] || {};
        return {f:finite(b.f,20,20000,f),g:finite(b.g,-15,15,0),q:finite(b.q,.2,12,1),
          type:types.includes(b.type)?b.type:"peaking",on:b.on!==false};
      }),
      graphic:centers.map((_,i)=>finite(m.graphic?.[i],-15,15,0)),mode:m.mode==="graphic"?"graphic":"param",
      hp:finite(m.hp,0,500,0), lp:finite(m.lp,1000,22000,22000), steep:!!m.steep,
      drive:finite(m.drive,0,1,0),compress:!!m.compress,width:finite(m.width,0,1.5,1),monoBass:!!m.monoBass,
    }};
  }
  function gain(ctx,value=1) { const g=ctx.createGain();g.gain.value=value;return g; }
  function set(ctx,p,v) { p.setTargetAtTime(v,ctx.currentTime,.009); }
  function chain(...nodes) { nodes.slice(0,-1).forEach((n,i)=>n.connect(nodes[i+1])); }
  function filter(ctx,type,f,q=Math.SQRT1_2) {
    const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=Math.min(f,ctx.sampleRate/2*.98);n.Q.value=q;
    return n;
  }
  function meter(ctx,size) {
    const a=ctx.createAnalyser();a.fftSize=size;
    const wave=new Float32Array(size);
    return {node:a,wave,read() {
      a.getFloatTimeDomainData(wave);
      let peak=0,sum=0;
      for(const x of wave){peak=Math.max(peak,Math.abs(x)); sum+=x*x;}
      return {peak,rms:Math.sqrt(sum/wave.length)};
    }};
  }
  function split(ctx,input,f) {
    return ["lowpass","highpass"].map(type=>{
      const a=filter(ctx,type,f), b=filter(ctx,type,f);
      chain(input,a,b);return b;
    });
  }
  function isolator(ctx,source,destination){
    const dry=gain(ctx),wet=gain(ctx,0);
    chain(source,dry,destination);
    const [low,upper]=split(ctx,source,240),[la,lb]=split(ctx,low,2500),[mid,high]=split(ctx,upper,2500);
    const bands=[gain(ctx),gain(ctx),gain(ctx)];
    la.connect(bands[0]);lb.connect(bands[0]);mid.connect(bands[1]);high.connect(bands[2]);
    for(const node of bands)node.connect(wet);
    wet.connect(destination);
    return kills=>{
      const active=kills.some(Boolean);
      set(ctx,dry.gain,active?0:1);set(ctx,wet.gain,active?1:0);
      bands.forEach((g,i)=>set(ctx,g.gain,kills[i]?0:1));
    };
  }
  function compressor(ctx,t) {
    const c=ctx.createDynamicsCompressor();
    c.threshold.value=t;c.knee.value=9;c.ratio.value=3;c.attack.value=.012;c.release.value=.15;
    return c;
  }
  // Recreate rather than reopen old delay lines after PANIC.
  function makeMix(ctx, destination, vocalDestination=destination) {
    const bus=gain(ctx),auxIn=gain(ctx),reverbIn=gain(ctx),delayIn=gain(ctx);
    const reverb=ctx.createConvolver(), delay=ctx.createDelay(1.5);
    delay.delayTime.value=.25;
    const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.7),ctx.sampleRate);
    for(let c=0;c<2;c++){
      const data=ir.getChannelData(c);
      let seed=9701+c;
      for(let i=0;i<data.length;i++){ seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=(seed/2147483648)*Math.pow(1-i/data.length,3); }
    }
    reverb.buffer=ir;
    chain(reverbIn,reverb,gain(ctx,.38),auxIn);
    chain(delayIn,delay,gain(ctx,.48),auxIn);
    auxIn.connect(destination);
    bus.connect(destination);
    const nodes={};
    for(const id of Object.keys(channels)){
      const input=gain(ctx), trim=gain(ctx), sum=gain(ctx), level=gain(ctx),
        pan=ctx.createStereoPanner?.() || gain(ctx), duck=gain(ctx);
      const eq=[filter(ctx,"lowshelf",220),filter(ctx,"peaking",1100,1),filter(ctx,"highshelf",5200)];
      // Flat branch stays dry until an isolator is used, preserving legacy tone.
      const dry=gain(ctx),wet=gain(ctx,0);
      chain(input,trim,...eq,dry,sum);
      const [low,upper]=split(ctx,eq[2],240);
      const [lowA,lowB]=split(ctx,low,2500);
      const [mid,high]=split(ctx,upper,2500);
      const kills=[gain(ctx),gain(ctx),gain(ctx)];
      lowA.connect(kills[0]); lowB.connect(kills[0]);
      mid.connect(kills[1]);high.connect(kills[2]);
      for(const k of kills)k.connect(wet);
      wet.connect(sum);
      chain(sum,level,pan,duck,id==="vocal"?vocalDestination:bus);
      const rv=gain(ctx,0),dl=gain(ctx,0),m=meter(ctx,512);
      if(id!=="vocal"){chain(duck,rv,reverbIn);chain(duck,dl,delayIn);}duck.connect(m.node);
      nodes[id]={input,trim,eq,level,pan,duck,dry,wet,kills,rv,dl,m};
    }
    let settings=normalize();
    return {nodes,apply(next,immediate=false) {
      settings=next;
      const write=(p,v)=>{if(immediate)p.value=v;else set(ctx,p,v);};
      const solo=Object.values(next.channels).some(c=>c.solo);
      for(const [id,n] of Object.entries(nodes)){
        const c=next.channels[id];write(n.trim.gain,db(c.trim));
        write(n.level.gain,c.mute||(solo&&!c.solo)?0:c.level);
        if(n.pan.pan)write(n.pan.pan,c.pan);
        const isolating=c.kill.some(Boolean);
        write(n.dry.gain,isolating?0:1);write(n.wet.gain,isolating?1:0);
        n.eq.forEach((f,i)=>write(f.gain,c.eq[i]));n.kills.forEach((k,i)=>write(k.gain,c.kill[i]?0:1));
        write(n.rv.gain,c.reverb);write(n.dl.gain,c.delay);
      }
    },setTempo(bpm){set(ctx,delay.delayTime,30/finite(bpm,30,300,90));},
    kick(t){
      for(const [id,n] of Object.entries(nodes)){
        const amount=settings.channels[id].duck;
        if(!amount)continue;
        n.duck.gain.cancelScheduledValues(t);
        n.duck.gain.setTargetAtTime(1-.8*amount,t,.004);
        n.duck.gain.setTargetAtTime(1,t+.045,.075);
      }
    }, cleanAux(){
      // Swap the return gate during recovery; old tails drain muted.
      set(ctx,auxIn.gain,0);
    }, openAux(){
      const now=ctx.currentTime;
      auxIn.gain.cancelScheduledValues(now);
      auxIn.gain.setTargetAtTime(1,now+1.6,.01);
    }};
  }
  function makeMaster(ctx,destination,visual=false) {
    const input=gain(ctx),tone=gain(ctx),pre=visual?meter(ctx,4096):null,post=visual?meter(ctx,4096):null;
    if(pre)input.connect(pre.node);
    const param=[filter(ctx,"highpass",20),filter(ctx,"highpass",20),...normalize().master.bands.map(b=>filter(ctx,b.type,b.f,b.q)),filter(ctx,"lowpass",20000),filter(ctx,"lowpass",20000)];
    const graphic=centers.map(f=>filter(ctx,"peaking",f,1.45));
    // Both EQ paths stay connected; inactive filters use dry/wet or zero gain.
    const blend=param.map(f=>{ const a=gain(ctx),b=gain(ctx,0),end=gain(ctx),head=gain(ctx);
      chain(head,a,end);chain(head,f,b,end);return {a,b,head,end}; });
    input.connect(blend[0].head);
    for(let i=0;i<blend.length-1;i++)blend[i].end.connect(blend[i+1].head);
    chain(blend.at(-1).end,...graphic,tone);
    if(post)tone.connect(post.node);
    const clean=gain(ctx),compressed=gain(ctx,0),postComp=gain(ctx);
    chain(tone,clean,postComp);
    const [low,upper]=split(ctx,tone,120);
    const [la,lb]=split(ctx,low,2800);
    const l=gain(ctx);
    la.connect(l);lb.connect(l);
    const [mid,high]=split(ctx,upper,2800);
    [l,mid,high].forEach((branch,i)=>chain(branch,compressor(ctx,[-20,-19,-22][i]),compressed));
    compressed.connect(postComp);
    const tape=ctx.createWaveShaper();chain(postComp,tape);
    const left=ctx.createGain(),right=ctx.createGain(), stereo=ctx.createChannelSplitter(2);
    tape.connect(stereo);stereo.connect(left,0);stereo.connect(right,1);
    const sum=gain(ctx),side=gain(ctx),inv=gain(ctx,-.5),sp=gain(ctx,.5);
    chain(left,gain(ctx,.5),sum);chain(right,gain(ctx,.5),sum);
    chain(left,sp,side);chain(right,inv,side);
    const sideFull=gain(ctx),sideMono=gain(ctx,0), width=gain(ctx),minus=gain(ctx,-1);
    chain(side,sideFull,width);chain(side,filter(ctx,"highpass",120),sideMono,width);
    const lr=ctx.createChannelMerger(2);
    sum.connect(lr,0,0);sum.connect(lr,0,1);
    width.connect(lr,0,0);chain(width,minus);minus.connect(lr,0,1);
    const safety=ctx.createDynamicsCompressor();
    safety.threshold.value=-2;safety.knee.value=0;safety.ratio.value=20;safety.attack.value=.002;safety.release.value=.10;
    const clip=ctx.createWaveShaper(),curve=new Float32Array(4097);
    for(let i=0;i<curve.length;i++)curve[i]=finite(i/2048-1,-ceiling,ceiling,0);
    clip.curve=curve;
    const gate=gain(ctx);
    chain(lr,safety,clip,gate,destination);
    const output=visual?meter(ctx,512):null;
    const stereoMeters=visual?[meter(ctx,512),meter(ctx,512)]:null;
    let weighted=null;
    if(output){
      gate.connect(output.node);
      const s=ctx.createChannelSplitter(2);gate.connect(s);
      stereoMeters.forEach((m,i)=>s.connect(m.node,i));
      weighted=stereoMeters.map((_,i)=>{
        const m=meter(ctx,4096);
        const hp=filter(ctx,"highpass",38,.5),shelf=filter(ctx,"highshelf",1682);
        shelf.gain.value=4;s.connect(hp,i);chain(hp,shelf,m.node);return m;
      });
    }
    let lastDrive=-1;
    return {input,pre,post,output,stereoMeters,weighted,param,graphic,gate,
      apply(m,immediate=false){
        const write=(p,v)=>{if(immediate)p.value=v;else set(ctx,p,v);};
        const enabled=m.mode!=="graphic";
        function select(i,on){write(blend[i].a.gain,on?0:1);write(blend[i].b.gain,on?1:0);}
        for(const [i,n] of param.entries()){
          if(i<2){write(n.frequency,Math.max(20,m.hp));select(i,m.hp>0&&(i===0||m.steep));}
          else if(i>=8){write(n.frequency,Math.min(m.lp,ctx.sampleRate*.49));select(i,m.lp<22000&&(i===8||m.steep));}
          else {const b=m.bands[i-2];if(n.type!==b.type)n.type=b.type;
            write(n.frequency,Math.min(b.f,ctx.sampleRate*.49));write(n.Q,b.q);write(n.gain,b.g);
            select(i,enabled&&b.on&&(b.type==="notch"||b.type==="bandpass"||b.g!==0));}
        }
        graphic.forEach((f,i)=>write(f.gain,enabled?0:m.graphic[i]));
        write(clean.gain,m.compress?0:1);write(compressed.gain,m.compress?1:0);
        write(sideFull.gain,m.monoBass?0:1);write(sideMono.gain,m.monoBass?1:0);write(width.gain,m.width);
        if(lastDrive!==m.drive){
          lastDrive=m.drive;
          const c=new Float32Array(4097),k=1+m.drive*5;
          for(let i=0;i<c.length;i++){
            const x=i/2048-1;c[i]=m.drive===0?x:Math.tanh(x*k)/k*(1+m.drive*.65);
          }
          // With zero drive, bypass WaveShaper to avoid pre-limiter saturation.
          tape.curve=m.drive>0?c:null;
        }
      },response(freq,state){
        const active=state.mode==="graphic"?graphic:param.filter((_,i)=>
          i<2?state.hp>0&&(i===0||state.steep):i>=8?state.lp<22000&&(i===8||state.steep):state.bands[i-2].on);
        const mag=new Float32Array(freq.length).fill(1),tmp=new Float32Array(freq.length),phase=new Float32Array(freq.length);
        for(const node of active){node.getFrequencyResponse(freq,tmp,phase);for(let i=0;i<mag.length;i++)mag[i]*=tmp[i];}
        return mag;
      },silence(on){set(ctx,gate.gain,on?0:1);}
    };
  }
  window.FoZMix={channels,centers,types,presets,normalize,finite,ceiling,makeMix,makeMaster,isolator};
})();

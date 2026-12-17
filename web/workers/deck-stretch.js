/*
 * WSOLA: advance analysis windows in source time (ratio) while preserving the
 * local waveform. Shared stereo alignment, with Hann-style overlap. No FFT or
 * pitch shifting in the audio thread.
 */
self.onmessage=({data:{channels,ratio,length,rate}})=>{
  if(!channels?.length||!(ratio>=.5&&ratio<=1.5)||!Number.isFinite(rate)||length<1){postMessage({error:"Entrada no válida"});return;}
  const wanted=Math.ceil(length/ratio),hop=Math.max(64,Math.round(rate*.018)),windowSize=2*hop;
  const scan=Math.max(3,Math.round(rate*.0045));
  const output=channels.map(()=>new Float32Array(wanted));
  const mix=i=>channels.length===1?(channels[0][i]||0):((channels[0][i]||0)+(channels[1][i]||0))*.5;
  for(let at=0;at<wanted;at+=hop){
    let source=Math.round(at*ratio);
    if(at>0&&source+windowSize<length){
      let best=-Infinity,selected=source;
      const from=Math.max(0,source-scan),to=Math.min(length-windowSize,source+scan);
      for(let pos=from;pos<=to;pos+=3){
        let xy=0,xx=0,yy=0;
        for(let i=0;i<hop&&at+i<wanted;i+=5){
          const x=mix(pos+i),y=(output[0][at+i]+(output[1]?.[at+i]??output[0][at+i]))*.5;
          xy+=x*y;xx+=x*x;yy+=y*y;
        }
        const corr=xy/Math.sqrt(Math.max(1e-12,xx*yy))-.015*Math.abs(source-pos)/scan;
        if(corr>best){best=corr;selected=pos;}
      }
      source=selected;
    }
    for(let i=0;i<windowSize&&at+i<wanted;i++){
      const weight=at===0||i>=hop?1:.5-.5*Math.cos(Math.PI*i/hop);
      for(let j=0;j<output.length;j++){
        const s=channels[j][source+i]||0;
        output[j][at+i]=output[j][at+i]*(1-weight)+s*weight;
      }
    }
  }
  postMessage({channels:output},output.map(a=>a.buffer));
};

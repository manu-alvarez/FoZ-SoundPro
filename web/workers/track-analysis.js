/* Local downsampled transient analysis. Estimates, not a manually aligned beatgrid. */
self.onmessage=({data:{samples,rate}})=>{
  const width=512,overview=new Float32Array(width*3);
  const hop=Math.max(16,Math.round(rate*.01)),env=[];
  let low=0,mid=0,a=0,b=0,c=0;
  let previous=0;
  for(let i=0;i<samples.length;i++){
    const s=samples[i];
    low+=.07*(s-low);mid+=.35*(s-mid);
    const l=low,m=mid-low,h=s-mid;
    const at=Math.min(width-1,Math.floor(i*width/samples.length))*3;
    overview[at]=Math.max(overview[at],Math.abs(l));
    overview[at+1]=Math.max(overview[at+1],Math.abs(m));
    overview[at+2]=Math.max(overview[at+2],Math.abs(h));
    a+=l*l;b+=m*m;c+=h*h;
    if((i+1)%hop===0){
      const energy=Math.log1p(40*Math.sqrt((a+.5*b+.35*c)/hop));
      env.push(Math.max(0,energy-previous*.94));previous=energy;a=b=c=0;
    }
  }
  let best=0,bestLag=0;
  const frameRate=rate/hop;
  if(env.length>frameRate*4){
    for(let lag=Math.ceil(frameRate*60/185);lag<=Math.floor(frameRate*60/75);lag++){
      let total=0,left=0,right=0;
      for(let i=lag;i<env.length;i++){ const x=env[i],y=env[i-lag];total+=x*y;left+=x*x;right+=y*y;}
      const score=total/Math.max(1e-10,Math.sqrt(left*right));
      if(score>best){best=score;bestLag=lag;}
    }
  }
  let grid=0;
  if(bestLag) {
    let v=-1;
    for(let offset=0;offset<bestLag;offset++){
      let sum=0;for(let i=offset;i<env.length;i+=bestLag)sum+=env[i];
      if(sum>v){v=sum;grid=offset/frameRate;}
    }
  }
  // Estimate pitch class with short Hann-windowed Goertzel analyses.
  const chroma=new Float64Array(12),n=Math.min(samples.length,Math.round(rate*.18));
  for(let w=0;w<12 && n>100;w++){
    const start=Math.floor(w*Math.max(0,samples.length-n)/12);
    const slice=Float64Array.from({length:n},(_,i)=>samples[start+i]*(.5-.5*Math.cos(2*Math.PI*i/(n-1))));
    for(let note=43;note<=83;note++){
      const coef=2*Math.cos(2*Math.PI*440*2**((note-69)/12)/rate);
      let q1=0,q2=0;
      for(const x of slice){const q=x+coef*q1-q2;q2=q1;q1=q;}
      chroma[note%12]+=Math.sqrt(Math.max(0,q1*q1+q2*q2-coef*q1*q2))/n;
    }
  }
  const major=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
  const minor=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  const wheelA=[5,12,7,2,9,4,11,6,1,8,3,10],wheelB=[8,3,10,5,12,7,2,9,4,11,6,1];
  let max=0,key="";
  if(chroma.reduce((s,x)=>s+x,0)>.015)for(let k=0;k<12;k++)for(const type of [major,minor]){
    const mean=type.reduce((s,x)=>s+x,0)/12;
    const score=type.reduce((sum,x,i)=>sum+(x-mean)*chroma[(i+k)%12],0);
    if(score>max){max=score;const name=["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"][k];
    key=name+(type===major?" mayor · "+wheelB[k]+"B":" menor · "+wheelA[k]+"A");}
  }
  postMessage({overview,bpm:best>.15?Math.round(frameRate*600/bestLag)/10:0,grid,key},[overview.buffer]);
};

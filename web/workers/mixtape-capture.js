/* Capture stereo PCM. Batches ~1 s without blocking the rendering thread. */
class FoZMixtapeCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.at=0;this.closed=false;this.reset();
    const spec=options.processorOptions||{};
    this.startFrame=spec.startFrame??0;this.endFrame=spec.endFrame??Infinity;
    this.port.onmessage=({data})=>{
      if(data==="stop"){this.flush();this.closed=true;this.port.postMessage("stopped");}
    };
  }
  reset(){
    this.left=new Float32Array(Math.round(sampleRate));this.right=new Float32Array(this.left.length);this.at=0;
  }
  flush(){
    if(!this.at)return;
    const {left,right,at:frames}=this;this.reset();
    this.port.postMessage({left,right,frames},[left.buffer,right.buffer]);
  }
  process(inputs){
    if(this.closed)return false;
    const l=inputs[0]?.[0],r=inputs[0]?.[1]||l;
    if(l)for(let i=0;i<l.length;i++){
      const frame=currentFrame+i;
      if(frame<this.startFrame)continue;
      if(frame>=this.endFrame){this.flush();this.closed=true;this.port.postMessage("stopped");return false;}
      this.left[this.at]=l[i];this.right[this.at]=r[i];if(++this.at===this.left.length)this.flush();
    }
    return true;
  }
}
registerProcessor("foz-mixtape-capture",FoZMixtapeCapture);

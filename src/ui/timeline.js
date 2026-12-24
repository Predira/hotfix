// Run a whole deployment on one clock. On a slow screen only intermediate
// pictures can be skipped. Every simulation step still reaches onStep once.
export function playTimeline(trace,{duration,speed,onStep,paint,signal},clock=globalThis){
  if(!trace.length||signal?.aborted)return Promise.resolve();
  if(!duration||typeof clock.requestAnimationFrame!=='function'){
    trace.forEach((frame,index)=>onStep(frame,index,false));
    return Promise.resolve();
  }
  return new Promise((resolve,reject)=>{
    let position=0,previous=clock.performance.now(),last=-1,raf,timer;
    function cleanup(){
      clock.cancelAnimationFrame(raf);
      clock.clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
    }
    function stop(){cleanup();resolve();}
    function update(){
      clock.clearTimeout(timer);
      clock.cancelAnimationFrame(raf);
      try{
        const now=clock.performance.now();
        const rate=speed()/duration;
        position=Math.min(trace.length,position+Math.max(0,now-previous)*rate);
        previous=now;
        const index=Math.min(trace.length-1,Math.floor(position));
        const changed=index!==last;
        while(last<index){
          last++;
          onStep(trace[last],last,last===index);
        }
        if(position>=trace.length)return stop();
        paint(trace[index],position-index,changed);
        raf=clock.requestAnimationFrame(update);
        // Some mobile browsers temporarily suspend frame callbacks during
        // changes of orientation. Never require six separate warm-ups.
        timer=clock.setTimeout(update,Math.ceil((trace.length-position)/rate));
      }catch(error){cleanup();reject(error);}
    }
    signal?.addEventListener('abort',stop,{once:true});
    update();
  });
}

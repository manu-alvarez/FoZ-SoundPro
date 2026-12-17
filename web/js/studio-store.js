/* Binary assets live in IndexedDB and never in .foz / LocalStorage. */
(() => {
  let connection;
  function open(){
    connection ||= new Promise((resolve,reject)=>{
      if(!window.indexedDB){reject(Error("Este navegador no permite guardar audio local."));return;}
      const req=indexedDB.open("foz-studio-pro",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("audio");
      req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result);
    }).catch(e=>{connection=null;throw e;});
    return connection;
  }
  async function run(mode,fn){
    const instance=await open();
    return new Promise((resolve,reject)=>{
      const tx=instance.transaction("audio",mode);
      const req=fn(tx.objectStore("audio"));
      tx.oncomplete=()=>resolve(req.result);
      tx.onerror=tx.onabort=()=>reject(tx.error||req.error||Error("No se pudo guardar el audio."));
    });
  }
  window.fozStudioStore={
    get:key=>run("readonly",s=>s.get(key)),
    put:(key,value)=>run("readwrite",s=>s.put(value,key)),
    remove:key=>run("readwrite",s=>s.delete(key)),
    estimate:()=>navigator.storage?.estimate?.()
  };
})();

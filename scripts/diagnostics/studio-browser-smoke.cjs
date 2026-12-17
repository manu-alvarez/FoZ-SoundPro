const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os');
const profile=fs.mkdtempSync(os.tmpdir()+'/foz-chrome-');
const http=spawn('python3',['-m','http.server','18743','--bind','127.0.0.1'],{stdio:'ignore'});
const binary=process.env.CHROME_BIN || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"google-chrome");
const chrome=spawn(binary,['--headless','--disable-gpu','--mute-audio','--no-first-run','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let port;for(let i=0;i<60&&!port;i++){try{port=fs.readFileSync(profile+'/DevToolsActivePort','utf8').split('\n')[0]}catch{};await sleep(100)}
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const ws=new WebSocket(pages[0].webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));
 let n=0;const waits=new Map();const issues=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id)waits.get(m.id)?.(m);if(m.method==='Runtime.exceptionThrown')issues.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);});
 const call=(method,params={})=>new Promise(resolve=>{const id=++n;waits.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});
 await call('Runtime.enable');
 await call('Page.navigate',{url:'http://127.0.0.1:18743/tests/studio-smoke.html'});
 let out;
 for(let i=0;i<150;i++){const m=await call('Runtime.evaluate',{expression:"document.querySelector('#result')?.textContent",returnByValue:true});
 out=m.result?.result?.value;if(out?.startsWith('PASS')||out?.startsWith('FAIL'))break;await sleep(100);}
 console.log(out,issues);if(!out?.startsWith('PASS')||issues.length)process.exitCode=1;ws.close();
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{chrome.kill();http.kill();});

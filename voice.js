/* Recording and speech checking. Both run on this device: no speech service, no account, no upload.
   One recording gives two things: her own voice to play back, and the words for the correction. */
const VK={st:"off",pct:0,M:null,p:null,why:"",f:null};
const vUrl=f=>new URL("lib/vosk/"+f,location.href.split("#")[0]).href;
const vkText=()=>VK.st==="ready"?"The speech checker is ready.":VK.st==="bad"?"The speech checker stopped: "+VK.why+". Press Correct to try again.":VK.pct<100?`The speech checker is downloading: ${VK.pct}%. This happens once. Your recording waits for it.`:"The speech checker is starting…";
const vkShow=()=>document.querySelectorAll(".vkp").forEach(e=>{e.innerHTML=vkBar()});
const vkBar=()=>`<span>${h(vkText())}</span>${VK.st==="load"&&VK.pct<100?`<span class="lv" style="display:block"><i style="width:${VK.pct}%;background:var(--r)"></i></span>`:""}`;
/* the 41 MB file comes in small parts; every part is kept, so a broken connection costs one part only */
const PART=3e6,VSIZE=41184862;
function vkFile(){return VK.f=VK.f||(async()=>{const u=vUrl("model-en.tar.gz"),box=window.caches?await caches.open("atp-lib-1").catch(()=>null):null,old=await box?.match(u).catch(()=>null);if(old){const b=await old.blob();if(b.size===VSIZE){VK.pct=100;return b}}
 const n=Math.ceil(VSIZE/PART),B=Array(n);let done=0,next=0;const step=x=>{done+=x;VK.pct=Math.min(99,Math.floor(done/VSIZE*100));vkShow()};
 const one=async i=>{const a=i*PART,z=Math.min(VSIZE,a+PART)-1,k=u+".part"+i,hit=await box?.match(k).catch(()=>null);if(hit){const b=await hit.blob();if(b.size===z-a+1){B[i]=b;step(b.size);return}}
  for(let t=0;;t++){let got=0;try{const ab=new AbortController();let dog=setTimeout(()=>ab.abort(),25000);const r=await fetch(u+"?part="+i,{headers:{Range:`bytes=${a}-${z}`},signal:ab.signal});if(r.status!==206&&r.status!==200)throw Error("server answer "+r.status);const rd=r.body.getReader(),C=[];let skip=r.status===200?a:0,need=z-a+1;while(need>0){const{done:e,value}=await rd.read();if(e)break;clearTimeout(dog);dog=setTimeout(()=>ab.abort(),25000);let v=value;if(skip){const c=Math.min(skip,v.length);skip-=c;v=v.subarray(c)}if(!v.length)continue;if(v.length>need)v=v.subarray(0,need);need-=v.length;C.push(v);got+=v.length;step(v.length)}clearTimeout(dog);if(need)throw Error("the connection was cut");rd.cancel().catch(()=>{});B[i]=new Blob(C);await box?.put(k,new Response(B[i])).catch(()=>{});return}
   catch(e){step(-got);if(t>=5)throw Error(navigator.onLine===false?"there is no internet connection":"the download was cut");await new Promise(k=>setTimeout(k,800*2**t))}}};
 await Promise.all([0,1,2].map(async()=>{while(next<n)await one(next++)}));const b=new Blob(B,{type:"application/gzip"});try{await box?.put(u,new Response(b));for(let i=0;i<n;i++)await box?.delete(u+".part"+i)}catch{}VK.pct=100;vkShow();return b})().catch(e=>{VK.f=null;throw e})}
function vkLoad(){if(VK.p)return VK.p;VK.st="load";VK.why="";vkShow();
 return VK.p=(async()=>{if(typeof WebAssembly!=="object")throw Error("this browser blocks it. In Edge, turn off “Enhance your security” for this site");
  const js=window.Vosk?0:new Promise((ok,no)=>{const s=document.createElement("script");s.src=vUrl("vosk.js")+"?2";s.onload=ok;s.onerror=()=>{s.remove();no(Error(navigator.onLine===false?"there is no internet connection":"the download was cut"))};document.head.append(s)});
  const[b]=await Promise.all([vkFile(),js]);vkShow();const src=URL.createObjectURL(b);
  try{VK.M=await new Promise((ok,no)=>{const M=new Vosk.Model(vUrl("model-en.tar.gz")+"|"+src,-1),t=setTimeout(()=>no(Error("it took too long to start")),120000);M.on("load",m=>{clearTimeout(t);m.result?ok(M):no(Error("it could not start"))});M.on("error",m=>{clearTimeout(t);no(Error(String(m.error||"it could not start").slice(0,90)))})})}finally{URL.revokeObjectURL(src)}
  VK.st="ready";vkShow();return VK.M
 })().catch(e=>{console.warn("Speech checker:",e?.message||e);VK.st="bad";VK.why=e?.message||"unknown reason";VK.p=null;vkShow();throw e})}

/* a stream of sound in, words out; sound waits in the queue until the checker is ready */
function vkStream(words,onText){const q=[];let r=null,sent=0,got=0,end=0,out="",part="",ok,no;const res=new Promise((a,b)=>{ok=a;no=b});res.catch(()=>{});let dog=0;
 const fin=()=>{clearTimeout(dog);try{r.remove()}catch{}ok(out.trim())};
 const beat=()=>{clearTimeout(dog);if(end)dog=setTimeout(()=>no(Error("no answer")),45000)};
 const msg=(m,f)=>{got++;beat();if(f){if(m.result.text)out+=" "+m.result.text;part=""}else part=m.result.partial||"";onText?.((out+" "+part).trim());if(end===2&&got>=sent)fin()};
 const pump=()=>{if(!r)return;while(q.length){sent++;r.acceptWaveformFloat(q.shift(),16000)}if(end===1){end=2;sent++;r.retrieveFinalResult()}};
 vkLoad().then(M=>{r=words?new M.KaldiRecognizer(16000,JSON.stringify([...words,"[unk]"])):new M.KaldiRecognizer(16000);r.on("result",m=>msg(m,1));r.on("partialresult",m=>msg(m,0));r.addEventListener("error",()=>no(Error("checker")));pump()}).catch(no);
 return{push:x=>{q.push(x);pump()},end:()=>{if(!end){end=1;q.push(new Float32Array(8000));beat();pump()}return res},drop:()=>{no(Error("dropped"));try{r?.remove()}catch{}}}}

/* the microphone */
let ear=null;
const micWhy=e=>{const n=e?.name||"";
 if(!navigator.mediaDevices?.getUserMedia)return"This window cannot use a microphone. Open the program in Chrome or Safari itself, not inside another app.";
 if(/NotAllowed|Security/.test(n))return"The microphone is blocked for this site. Tap the icon beside the web address, allow the microphone, then reload the page.";
 if(/NotFound|Overconstrained/.test(n))return"No microphone was found. Connect one, then try again.";
 if(/NotReadable|Abort/.test(n))return"Another app is using the microphone. Close it, then try again.";
 return"The microphone did not start. Press Record to try again."};
function wav(L,rate){const n=L.reduce((a,x)=>a+x.length,0),b=new ArrayBuffer(44+n*2),d=new DataView(b),s=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));s(0,"RIFF");d.setUint32(4,36+n*2,true);s(8,"WAVEfmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,"data");d.setUint32(40,n*2,true);let o=44;for(const x of L)for(let i=0;i<x.length;i++,o+=2)d.setInt16(o,Math.max(-1,Math.min(1,x[i]))*32767,true);return new Blob([b],{type:"audio/wav"})}
/* o: auto = stop after silence, max seconds, onLevel(level, spoke), onChunk(16 kHz sound), onEnd({pcm,url,spoke,err}) */
async function micStart(o){if(ear)micStop();stopVoice();const me=ear={o,L:[],done:0,spoke:0,peak:0};let C;
 try{C=new(window.AudioContext||window.webkitAudioContext)();me.C=C;C.resume?.();if(!navigator.mediaDevices?.getUserMedia)throw Error("none");
  const st=me.st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  if(me.done){st.getTracks().forEach(t=>t.stop());C.close?.();return}
  if(C.state!=="running")await Promise.race([C.resume(),new Promise(k=>setTimeout(k,1500))]);
  const src=C.createMediaStreamSource(st),mute=C.createGain();mute.gain.value=0;const step=C.sampleRate/16000;let pos=0,acc=0,cnt=0,quiet=0,LV=[],time=0,buf=[];
  const take=x=>{if(me.done)return;let s=0;for(let i=0;i<x.length;i++){s+=x[i]*x[i];acc+=x[i];cnt++;if(++pos>=step){buf.push(acc/cnt);acc=cnt=0;pos-=step}}
   const y=Float32Array.from(buf);buf=[];me.L.push(y);o.onChunk?.(y);const lv=Math.sqrt(s/x.length),dt=x.length/C.sampleRate;time+=dt;me.peak=Math.max(me.peak,lv);lastInput=Date.now();
   LV.push(lv);if(LV.length>40)LV.shift();const base=[...LV].sort((a,b)=>a-b)[LV.length>>3],loud=lv>Math.max(.0025,LV.length>12?Math.min(base*2.5,.08):0,me.peak*.12);if(loud){me.spoke+=dt;quiet=0}else quiet+=dt;o.onLevel?.(lv,me.spoke>.25);
   if(time>=o.max||o.auto&&(me.spoke>.25?quiet>3.5:time>14))micStop()};
  /* the recorder runs beside the page, so a busy page never damages the sound; old browsers use the simple way */
  let nd;try{const m=URL.createObjectURL(new Blob(['registerProcessor("rec",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4096);this.n=0}process(i){const x=i[0][0];if(x)for(let k=0;k<x.length;k++){this.b[this.n++]=x[k];if(this.n===4096){this.port.postMessage(this.b);this.b=new Float32Array(4096);this.n=0}}return true}})'],{type:"text/javascript"}));await C.audioWorklet.addModule(m);URL.revokeObjectURL(m);nd=new AudioWorkletNode(C,"rec",{channelCount:1,channelCountMode:"explicit"});nd.port.onmessage=e=>take(e.data)}
  catch{nd=C.createScriptProcessor(4096,1,1);nd.onaudioprocess=e=>take(new Float32Array(e.inputBuffer.getChannelData(0)))}
  if(me.done){st.getTracks().forEach(t=>t.stop());C.close?.();return}
  src.connect(nd);nd.connect(mute);mute.connect(C.destination);me.nd=nd;setTimeout(()=>{if(ear===me)micStop()},(o.max+3)*1000);o.onOpen?.()
 }catch(e){if(me.done)return;me.done=1;if(ear===me)ear=null;me.st?.getTracks().forEach(t=>t.stop());try{C?.close()}catch{}o.onEnd({err:micWhy(e)})}}
function micStop(drop){const me=ear;if(!me)return;ear=null;me.done=1;try{me.nd?.disconnect()}catch{}me.st?.getTracks().forEach(t=>t.stop());try{me.C?.close()}catch{}if(!me.nd)return me.o.onEnd({err:drop?" ":"The microphone was not ready yet. Press Record to try again."});me.o.onEnd({pcm:me.L,url:URL.createObjectURL(wav(me.L,16000)),spoke:me.peak>.0015,silent:me.peak<.0005,drop})}

/* The free reading decides what is right. Where it is lost, a second reading that knows the line may find the word. */
function judge(ref,free,gram){const a=hear(ref,free),b=hear(ref,gram);a.W.forEach((w,i)=>{if(w.v===0&&b.W[i].v===2){w.v=2;w.g=""}});const c=a.W.filter(w=>w.v!==3);a.pct=c.length?Math.round(c.reduce((s,w)=>s+w.v/2,0)/c.length*100):0;return a}
const lineWords=t=>[...new Set(t.toLowerCase().replace(/[’‘]/g,"'").split(/[^a-z']+/).map(w=>w.replace(/^'+|'+$/g,"")).concat(t.split(/\s+/).flatMap(canon)).filter(w=>/^[a-z']+$/.test(w)))];
/* a quiet microphone is made louder first */
function louder(L){let p=0;for(const x of L)for(let i=0;i<x.length;i++){const a=Math.abs(x[i]);if(a>p)p=a}const g=p>0&&p<.35?Math.min(40,.6/p):1;return g===1?L:L.map(x=>x.map(v=>v*g))}
async function vkRead(pcm,words){const s=vkStream(words);pcm.forEach(x=>s.push(x.slice()));return s.end()}

/* ---- one card for every line: Listen, Record, Correct ---- */
/* c: {t, on: 0 ready, 1 opening, 2 recording, 3 correcting; pcm, url, r, msg} */
function lineCard(c,v,next=""){const w=c.r,rec=!!c.pcm;return`<div class="row two">${btn("rcSay",v,"1. Listen","",c.on?"disabled":"")}${btn("rcGo",v,c.on===2?"Stop":rec?"2. Record again":"2. Record",c.on===2||!rec&&!c.on?"go":"",c.on===1||c.on===3?"disabled":"")}${btn("rcFix",v,c.on===3?"Correcting…":"3. Correct",c.on===2||rec&&!w&&!c.on?"go":"",c.on===2||rec&&!c.on?"":"disabled")}</div>
 <div aria-live="polite">${c.on===1?`<p class="mt">Allow the microphone if the browser asks.</p>`:c.on===2?`<div class="lv"><i></i></div><p class="lvt">Speak now. Then press Correct.</p>`:c.on===3?`<div class="mt vkp">${VK.st==="ready"?"<span>Correcting your reading…</span>":vkBar()}</div>`:""}${c.msg&&!c.on?`<p class="mt"><b>${h(c.msg)}</b></p>`:""}${w?`<h3 class="mt">Your correction</h3>${lineResult(w)}<p class="mut">The checker heard: “${h(w.said)}”</p>`:""}${!c.on&&!w&&!rec&&VK.st!=="ready"?`<div class="mt mut vkp">${vkBar()}</div>`:""}</div>${(c.url||next)&&c.on!==2?`<div class="row mt">${c.url?btn("rcPlay",v,"Play my voice"):""}${next}</div>`:""}`}
function lineResult(r){const alm=r.W.filter(w=>w.v===1&&w.g).slice(0,2),bad=r.W.some(w=>w.v<2),b=w=>{const a=canon(say1(w)).join(" ");return a===w.g+"s"||a===w.g+"es"||a===w.g+"ed"||a===w.g+"d"?`You said “${w.g}”. Say the end of the word: “${say1(w)}”.`:`“${say1(w)}” sounded like “${w.g}”.`};
 return`<p class="diff mt">${r.W.map(w=>w.v>1?`<span class="${w.v===2?"yes":"nm"}">${h(w.t)}</span>`:`<button class="bw" data-a="slow" data-v="${h(say1(w))}">${h(w.t)}</button>`).join(" ")}</p><p><b>${r.pct}%</b> ${bad?"Tap a red word to hear it.":"Every word was clear."}</p>${alm.map(w=>`<p>${h(b(w))}</p>`).join("")}`}
const cardOf=v=>v==="p"?ps:shad?.c[+v],drawCard=v=>v==="p"?drawPs():drawSh();
let myAudio=null;const hush=()=>{try{myAudio?.pause()}catch{}myAudio=null};
act.rcSay=v=>{hush();say(cardOf(v).t)};
act.rcPlay=v=>{stopVoice();hush();myAudio=new Audio(cardOf(v).url);myAudio.play().catch(()=>note("The recording did not play. Press again."))};
act.rcGo=v=>{const c=cardOf(v);if(ear&&c.on===2)return micStop();if(c.on)return;if(ear)micStop(1);hush();if(c.url)URL.revokeObjectURL(c.url);Object.assign(c,{on:1,r:null,msg:"",url:"",pcm:null});const t=c.t,here=()=>cardOf(v)===c&&c.t===t;drawCard(v);vkLoad().catch(()=>{});
 micStart({auto:1,max:60,onOpen:()=>{if(!here())return;c.on=2;drawCard(v)},onLevel:(l,sp)=>{const e=main.querySelector(".lv i");if(e)e.style.width=Math.min(100,Math.sqrt(l)*220)+"%";if(sp){const k=main.querySelector(".lvt");if(k&&k.dataset.s!=="1"){k.dataset.s="1";k.textContent="I can hear you. When you finish, press Correct."}}},
  onEnd:r=>{if(!here())return;c.on=0;if(r.err||r.drop||!r.spoke){c.msg=(r.err||"").trim()||(r.drop?"":r.silent?"The microphone sends no sound. Check that it is not muted and that the right microphone is chosen.":"Nothing was heard. Speak a little louder and closer.");return drawCard(v)}
   c.url=r.url;c.pcm=louder(r.pcm);act.rcFix(v)}})};
/* one recording can be corrected again and again, so a slow download never costs her the reading */
act.rcFix=async v=>{const c=cardOf(v);if(c.on===2)return micStop();if(c.on||!c.pcm)return;const t=c.t,pcm=c.pcm,got=c.got,here=()=>cardOf(v)===c&&c.t===t&&c.pcm===pcm;Object.assign(c,{on:3,msg:"",r:null});drawCard(v);
 try{await vkLoad();if(here())drawCard(v);const[a,g]=await Promise.all([vkRead(pcm,null),vkRead(pcm,lineWords(t))]);let r=null;if(a||g.replace(/\[unk\]/g,"").trim()){r=judge(t,a,g);r.said=a||g.replace(/\[unk\]/g,"…");skill("pron",r.pct/100);got(r);save()}if(!here())return;c.on=0;c.r=r;if(r)live(r.pct+" percent");else c.msg="No English words were understood. Play your voice: if you cannot hear yourself, check the microphone. Then record again."}
 catch(e){if(!here())return;c.on=0;c.off=1;c.msg=VK.st==="bad"?vkText():"The correction did not finish. Press Correct to try again."}drawCard(v)};

/* ---- station 5: the same card for three lines ---- */
shBox=function(l,id){if(!shad||shad.id!==id){shad={id,b:[-1,-1,-1],o:[0,0,0]};shad.c=l.sh.map((s,i)=>({t:s.replace(/ \/ /g," "),on:0,got:r=>{shad.b[i]=Math.max(shad.b[i],r.pct)}}));vkLoad().catch(()=>{})}const done=getp(id,"5s").p;
 return shad.c.map((c,i)=>`<div class="drill shp mb" style="max-width:none"><p class="qt">${h(c.t)}</p>${lineCard(c,i)}${shad.b[i]>=70?"":btn("shSelf",i,shad.o[i]?"Marked: I matched the voice":"Skip the check: I matched the voice","lnk",`aria-pressed="${!!shad.o[i]}"`)}</div>`).join("")+(done?`<div class="row">${afterBtn(id,"5s")}</div>`:btn("shDone","","Finish shadowing","go"))};

/* ---- speaking an answer: her words are written into the text box ---- */
act.mic=k=>{if(mic===k&&ear)return micStop();if(ear)return;mic=k;const st=drafts[k]||"",p=k.split("|")[1],put=t=>{drafts[k]=(st+" "+t).trim();const a=$("#ot-"+p);if(a){a.value=drafts[k];count(a)}},end=m=>{mic=null;micWait=0;if(m)note(m);mem.set("atp-drafts",drafts);redrawTask()};const s=vkStream(null,put);
 micStart({max:240,onOpen:()=>redrawTask(),onChunk:x=>s.push(x),onEnd:async r=>{if(r.err||!r.spoke){s.drop();return end((r.err||"").trim()||(r.drop?"":"Nothing was heard. Speak a little louder and closer."))}micWait=1;note(VK.st==="ready"?"Writing your words…":"Getting the speech checker ready. It is about 40 MB, one time only.");redrawTask();try{const loud=louder(r.pcm);let t;if(loud!==r.pcm){s.drop();t=await vkRead(loud,null)}else t=await s.end();if(t)put(t);end(t?"":"No English words were understood. Try again, or type.")}catch{end("The speech checker did not start on this device. Type what you said.")}}});redrawTask()};
/* writing means that the recording is over: the microphone never stays on in the background */
document.addEventListener("focusin",e=>{if(ear&&!mic&&e.target.matches?.("textarea,input"))micStop(1)});
/* once online, keep the grammar tool on this device, so that a check without internet is still complete */
addEventListener("load",()=>setTimeout(async()=>{if(!S.contract||navigator.onLine===false||navigator.connection?.saveData)return;await getLinter();vkFile().catch(()=>{})},4000));

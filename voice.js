/* Recording and speech checking. Both run on this device: no speech service, no account, no upload.
   One recording gives two things: her own voice to play back, and the words for the correction. */
const VK={st:"off",pct:0,M:null,p:null};
const vUrl=f=>new URL("lib/vosk/"+f,location.href.split("#")[0]).href;
function vkLoad(){if(VK.p)return VK.p;VK.st="load";VK.pct=0;const show=()=>document.querySelectorAll(".vkp").forEach(e=>{e.textContent=vkText()});
 return VK.p=(async()=>{const u=vUrl("model-en.tar.gz");
  if(!window.Vosk)await new Promise((ok,no)=>{const s=document.createElement("script");s.src=vUrl("vosk.js");s.onload=ok;s.onerror=no;document.head.append(s)});
  const box=window.caches?await caches.open("atp-lib-1").catch(()=>null):null;
  if(!await box?.match(u).catch(()=>null)){const r=await fetch(u);if(!r.ok)throw Error("download "+r.status);const all=+r.headers.get("content-length")||41184862,rd=r.body.getReader(),B=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;B.push(value);n+=value.length;VK.pct=Math.min(99,Math.round(n/all*100));show()}
   await box?.put(u,new Response(new Blob(B),{headers:{"content-type":"application/gzip"}})).catch(()=>{})}
  VK.pct=100;show();VK.M=await Promise.race([Vosk.createModel(u,-1),new Promise((_,no)=>setTimeout(()=>no(Error("slow start")),90000))]);VK.st="ready";return VK.M
 })().catch(e=>{console.warn("Speech checker:",e?.message||e);VK.st="bad";VK.p=null;throw e})}
const vkText=()=>VK.pct<100?`Getting the speech checker ready (one time, 40 MB): ${VK.pct}%`:"Starting the speech checker…";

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
  const src=C.createMediaStreamSource(st),nd=C.createScriptProcessor(4096,1,1),mute=C.createGain();mute.gain.value=0;const step=C.sampleRate/16000;let pos=0,acc=0,cnt=0,quiet=0,LV=[],time=0,buf=[];
  nd.onaudioprocess=e=>{if(me.done)return;const x=e.inputBuffer.getChannelData(0);let s=0;for(let i=0;i<x.length;i++){s+=x[i]*x[i];acc+=x[i];cnt++;if(++pos>=step){buf.push(acc/cnt);acc=cnt=0;pos-=step}}
   const y=Float32Array.from(buf);buf=[];me.L.push(y);o.onChunk?.(y);const lv=Math.sqrt(s/x.length),dt=x.length/C.sampleRate;time+=dt;me.peak=Math.max(me.peak,lv);lastInput=Date.now();
   LV.push(lv);if(LV.length>40)LV.shift();const base=[...LV].sort((a,b)=>a-b)[LV.length>>3],loud=lv>Math.max(.008,Math.min(base*2.5,.08),me.peak*.12);if(loud){me.spoke+=dt;quiet=0}else quiet+=dt;o.onLevel?.(lv,me.spoke>.25);
   if(time>=o.max||o.auto&&(me.spoke>.25?quiet>2:time>9))micStop()};
  src.connect(nd);nd.connect(mute);mute.connect(C.destination);me.nd=nd;setTimeout(()=>{if(ear===me)micStop()},(o.max+3)*1000);o.onOpen?.()
 }catch(e){if(me.done)return;me.done=1;if(ear===me)ear=null;me.st?.getTracks().forEach(t=>t.stop());try{C?.close()}catch{}o.onEnd({err:micWhy(e)})}}
function micStop(drop){const me=ear;if(!me)return;ear=null;me.done=1;try{me.nd?.disconnect()}catch{}me.st?.getTracks().forEach(t=>t.stop());try{me.C?.close()}catch{}if(!me.nd)return me.o.onEnd({err:drop?" ":"The microphone was not ready yet. Press Record to try again."});me.o.onEnd({pcm:me.L,url:URL.createObjectURL(wav(me.L,16000)),spoke:me.spoke>.25||me.peak>.02,silent:me.peak<.0005,drop})}

/* The free reading decides what is right. Where it is lost, a second reading that knows the line may find the word. */
function judge(ref,free,gram){const a=hear(ref,free),b=hear(ref,gram);a.W.forEach((w,i)=>{if(w.v===0&&b.W[i].v===2){w.v=2;w.g=""}});const c=a.W.filter(w=>w.v!==3);a.pct=c.length?Math.round(c.reduce((s,w)=>s+w.v/2,0)/c.length*100):0;return a}
const lineWords=t=>[...new Set(t.toLowerCase().replace(/[’‘]/g,"'").split(/[^a-z']+/).map(w=>w.replace(/^'+|'+$/g,"")).concat(t.split(/\s+/).flatMap(canon)).filter(w=>/^[a-z']+$/.test(w)))];
async function vkGram(pcm,t){const s=vkStream(lineWords(t));pcm.forEach(x=>s.push(x));return s.end()}

/* ---- one card for every line: Listen, Record, result ---- */
/* c: {t, on: 0 ready, 1 opening, 2 recording, 3 checking; r, url, msg} */
function lineCard(c,v,next=""){const w=c.r;return`<div class="row two">${btn("rcSay",v,"Listen","",c.on?"disabled":"")}${c.on===3?btn("rcGo",v,"Checking…","go","disabled"):btn("rcGo",v,c.on?"Stop":w||c.url?"Try again":"Record",w?"":"go",c.on===1?"disabled":"")}${next}</div>
 <div aria-live="polite">${c.on===1?`<p class="mt">Allow the microphone if the browser asks.</p>`:c.on===2?`<div class="lv"><i></i></div><p class="lvt">Speak now. It stops by itself when you finish.</p>`:c.on===3?`<p class="mt vkp">${VK.st==="ready"?"Checking your words…":vkText()}</p>`:""}${c.msg&&!c.on?`<p class="mt"><b>${h(c.msg)}</b></p>`:""}${w?lineResult(w):""}${c.url&&!c.on?`<div class="row">${btn("rcPlay",v,"Play my voice","sm")}</div>`:""}</div>`}
function lineResult(r){const alm=r.W.filter(w=>w.v===1&&w.g).slice(0,2),bad=r.W.some(w=>w.v<2),b=w=>{const a=canon(say1(w)).join(" ");return a===w.g+"s"||a===w.g+"es"||a===w.g+"ed"||a===w.g+"d"?`You said “${w.g}”. Say the end of the word: “${say1(w)}”.`:`“${say1(w)}” sounded like “${w.g}”.`};
 return`<p class="diff mt">${r.W.map(w=>w.v>1?`<span class="${w.v===2?"yes":"nm"}">${h(w.t)}</span>`:`<button class="bw" data-a="slow" data-v="${h(say1(w))}">${h(w.t)}</button>`).join(" ")}</p><p><b>${r.pct}%</b> ${bad?"Tap a red word to hear it.":"Every word was clear."}</p>${alm.map(w=>`<p>${h(b(w))}</p>`).join("")}`}
const cardOf=v=>v==="p"?ps:shad?.c[+v],drawCard=v=>v==="p"?drawPs():drawSh();
let myAudio=null;const hush=()=>{try{myAudio?.pause()}catch{}myAudio=null};
act.rcSay=v=>{hush();say(cardOf(v).t)};
act.rcPlay=v=>{stopVoice();hush();myAudio=new Audio(cardOf(v).url);myAudio.play().catch(()=>note("The recording did not play. Press again."))};
act.rcGo=v=>{const c=cardOf(v),t=c.t;if(ear&&c.on===2)return micStop();if(c.on)return;if(ear)micStop(1);hush();const old=c.url;c.on=1;c.r=null;c.msg="";c.url="";if(old)URL.revokeObjectURL(old);drawCard(v);const free=vkStream(null),here=()=>cardOf(v)===c&&c.t===t;
 micStart({auto:1,max:40,onOpen:()=>{c.on=2;if(here())drawCard(v)},onChunk:x=>free.push(x),onLevel:(l,sp)=>{const e=main.querySelector(".lv i");if(e)e.style.width=Math.min(100,l*500)+"%";if(sp){const k=main.querySelector(".lvt");if(k&&k.dataset.s!=="1"){k.dataset.s="1";k.textContent="I can hear you. It stops by itself when you finish."}}},
  onEnd:async r=>{if(r.err||r.drop||!r.spoke){free.drop();c.on=0;c.url=r.url||"";c.msg=(r.err||"").trim()||(r.drop?"":r.silent?"The microphone sends no sound. Check that it is not muted and that the right microphone is chosen.":"Nothing was heard. Speak a little louder and closer.");if(here())drawCard(v);return}
   c.on=3;c.url=r.url;if(here())drawCard(v);try{const a=await free.end(),g=await vkGram(r.pcm,t);if(!here())return;c.on=0;if(!a&&!g)c.msg="No English words were understood. Play your voice, then try again.";else{c.r=judge(t,a,g);skill("pron",c.r.pct/100);c.got(c.r);save();live(c.r.pct+" percent")}}catch(e){if(!here())return;c.on=0;c.off=1;c.msg="The speech checker did not start on this device. Your recording works: play it, compare it with the voice, and mark the line yourself."}drawCard(v)}})};

/* ---- station 5: the same card for three lines ---- */
shBox=function(l,id){if(!shad||shad.id!==id){shad={id,b:[-1,-1,-1],o:[0,0,0]};shad.c=l.sh.map((s,i)=>({t:s.replace(/ \/ /g," "),on:0,got:r=>{shad.b[i]=Math.max(shad.b[i],r.pct)}}));vkLoad().catch(()=>{})}const done=getp(id,"5s").p;
 return shad.c.map((c,i)=>`<div class="drill shp mb" style="max-width:none"><p class="qt">${h(c.t)}</p>${lineCard(c,i)}${shad.b[i]>=70?"":btn("shSelf",i,shad.o[i]?"Marked: I matched the voice":"Skip the check: I matched the voice","lnk",`aria-pressed="${!!shad.o[i]}"`)}</div>`).join("")+(done?`<div class="row">${afterBtn(id,"5s")}</div>`:btn("shDone","","Finish shadowing","go"))};

/* ---- speaking an answer: her words are written into the text box ---- */
act.mic=k=>{if(mic===k&&ear)return micStop();if(ear)return;mic=k;const st=drafts[k]||"",p=k.split("|")[1],put=t=>{drafts[k]=(st+" "+t).trim();const a=$("#ot-"+p);if(a){a.value=drafts[k];count(a)}},end=m=>{mic=null;micWait=0;if(m)note(m);mem.set("atp-drafts",drafts);redrawTask()};const s=vkStream(null,put);
 micStart({max:240,onOpen:()=>redrawTask(),onChunk:x=>s.push(x),onEnd:async r=>{if(r.err||!r.spoke){s.drop();return end((r.err||"").trim()||(r.drop?"":"Nothing was heard. Speak a little louder and closer."))}micWait=1;note(VK.st==="ready"?"Writing your words…":"Getting the speech checker ready. It is about 40 MB, one time only.");redrawTask();try{const t=await s.end();if(t)put(t);end(t?"":"No English words were understood. Try again, or type.")}catch{end("The speech checker did not start on this device. Type what you said.")}}});redrawTask()};
/* writing means that the recording is over: the microphone never stays on in the background */
document.addEventListener("focusin",e=>{if(ear&&!mic&&e.target.matches?.("textarea,input"))micStop(1)});
/* once online, keep the grammar tool on this device, so that a check without internet is still complete */
addEventListener("load",()=>setTimeout(()=>{if(S.contract&&navigator.onLine!==false&&!navigator.connection?.saveData)getLinter()},6000));

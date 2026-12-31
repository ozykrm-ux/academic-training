/* Core: content index, question builder, saved state, scoring, schedule. No DOM here except storage. */
const LS={},CH={},ORDER=[];
PROGRAM.forEach(c=>{CH[c.id]=c;c.lessons.forEach(l=>{LS[l.id]=l;l.ch=c;ORDER.push(l.id)})});
const STATIONS=[
 {n:1,t:"The Briefing",d:"Understand the idea",parts:["1r"]},{n:2,t:"Film Room",d:"Read and analyze",parts:["2r","2d"]},{n:3,t:"Repetitions",d:"Words and grammar",parts:["3r","3o"]},
 {n:4,t:"Practice Court",d:"Recall without looking",parts:["4r"]},{n:5,t:"Conditioning",d:"Listen and shadow",parts:["5r","5s"]},{n:6,t:"Game Day",d:"Speak and write",parts:["6a","6b","6c"]},{n:7,t:"The Final Match",d:"Prove it",parts:["7r","7o"]}];
const SKILLS={read:"Reading",vocab:"Vocabulary",gram:"Grammar",listen:"Listening",know:"Book knowledge",speak:"Speaking",write:"Writing",pron:"Shadowing"};
const WEIGHT={read:20,vocab:15,gram:15,listen:15,know:15,speak:10,write:10};
const QT={d:"finding details",r:"cause and relationship",i:"reading between the lines",m:"main idea"};
const KS={q:"read",d:"read",b:"read",c:"know",n:"know",t:"know",o:"know",f:"know",l:"listen",y:"listen",a:"listen",e:"vocab",j:"vocab",v:"vocab",m:"vocab",z:"vocab",g:"gram",w:"gram"};
const DAY=864e5,GAP=[0,1,2,4,8,16,32];
const pad=n=>String(n).padStart(2,"0"),ds=(d=new Date())=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const pd=s=>{const[a,b,c]=s.split("-");return new Date(+a,b-1,+c)},add=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
const norm=s=>String(s||"").toLowerCase().replace(/[’‘`]/g,"'").replace(/[^a-z0-9' ]+/g," ").trim().replace(/\s+/g," ");
const words=s=>(String(s).match(/[A-Za-z][A-Za-z'’-]*/g)||[]).length;
function rng(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return(h>>>0)/4294967296}}
function shuf(a,seed){a=a.slice();const r=rng(seed);for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function lev(a,b){const m=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=m[0];m[0]=i;for(let j=1;j<=b.length;j++){const t=m[j];m[j]=Math.min(m[j]+1,m[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return m[b.length]}
function diffWords(ref,att){const A=norm(ref).split(" ").filter(Boolean),B=norm(att).split(" ").filter(Boolean),n=A.length,m=B.length,L=[];for(let i=0;i<=n;i++)L.push(new Uint16Array(m+1));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=A[i]===B[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
 const ra=Array(n).fill(0);let i=0,j=0;while(i<n&&j<m){if(A[i]===B[j]){ra[i]=1;i++;j++}else if(L[i+1][j]>=L[i][j+1])i++;else j++}
 return{w:A.map((w,k)=>[w,ra[k]]),pct:n?Math.round(L[0][0]/Math.max(n,m*.8)*100):0}}

/* ---- questions: a key rebuilds the same question any time ---- */
const base=k=>{const p=k.split(":");return p[0]==="j"?"e:"+p[1]+":"+p[2]:p[0]==="v"||p[0]==="z"?"v:"+p[1]+":"+p[2]:k};
const mark=v=>(v[4].match(/\*(.+?)\*/)||[,v[0]])[1];
function clozeSentence(l,i){const w=l.v[i][0];if(/\W/.test(w.replace(/-/g,"")))return null;const re=new RegExp("\\b"+w+"\\b","i");for(const[t,p]of l.text)for(const s of t.split(/(?<=[.!?”])\s+/))if(re.test(s)&&words(s)>5&&words(s)<30)return[s.replace(re,"_____"),p];return null}
function others(l,i,f){const pos=l.v[i][1];const o=l.v.filter((_,j)=>j!==i);return[...o.filter(v=>v[1]===pos),...o.filter(v=>v[1]!==pos)].map(f)}
function item(key,seed=""){const[k,id,a,mode]=key.split(":"),i=+a,sd=key+seed;
 const mc=(q,o,hint,why,pg,x={})=>({key,k,lid:id,type:"mc",q,opts:shuf(o,sd),ans:o[0],hint,why,pg,skill:KS[k],...x});
 if(k==="w"){const f=S.fix[id];return f?{key,k,type:"type",q:"Fix your own sentence: “"+f.w+"”",ans:[f.r],hint:f.y,why:"One correct version: “"+f.r+"”. "+f.y,skill:"gram",tag:f.g,long:1}:null}
 if(k==="e"||k==="j"||k==="a")return pageItem(k,+id,i,sd,key);
 const l=LS[id];if(!l)return null;
 if(k==="c")return mc(l.chk[0],l.chk[1],l.chk[2],l.chk[3],l.pp[0]+"–"+l.pp[1]);
 if(k==="q"||k==="n"||k==="f"){const x=(k==="q"?l.q:k==="n"?l.inf:l.fin)[i];return x&&mc(x[1],x[2],x[3]||"Go back to the briefing idea: "+l.brief.idea,x[4],x[5]||l.pp[0]+"–"+l.pp[1],{tag:QT[x[0]],qt:x[0]})}
 if(k==="d"){const x=(DETAILS[id]||[])[i];return x&&mc(x[1],x[2],"Look at page "+x[5]+" in the full story.",x[4],x[5],{tag:QT.d,qt:"d"})}
 if(k==="b"){const x=l.b2&&l.b2.q[i];return x&&mc(x[1],x[2],x[3],x[4],x[5],{tag:QT[x[0]],qt:x[0]})}
 if(k==="t"){const x=l.tf[i];return x&&{key,k,lid:id,type:"mc",q:x[0],opts:["True","False"],ans:x[1]?"True":"False",hint:"Think again about “"+l.t+"”. "+(x[1]?"Is there really a problem in this sentence?":"One detail in this sentence does not match the book."),why:x[2],pg:x[3],skill:"know",tag:"true or false details"}}
 if(k==="o")return{key,k,lid:id,type:"order",q:"Put these in the right order.",seq:l.ord,opts:shuf(l.ord,sd),why:l.ord.join(" → "),skill:"know",tag:"order of ideas",hint:""};
 if(k==="l"){const x=l.ls[1][i];return x&&mc(x[0],x[1],x[2],x[3],l.pp[0]+"–"+l.pp[1],{audio:l.ls[0],tag:"listening for meaning"})}
 if(k==="y"){const t=l.sh[i].replace(/ \/ /g," ");return{key,k,lid:id,type:"dict",q:"Listen and write exactly what you hear.",audio:t,ans:[t],hint:"It has "+norm(t).split(" ").length+" words. It starts with “"+t.split(" ")[0]+"”.",why:"“"+t+"”",skill:"listen",tag:"hearing each word"}}
 if(k==="g"){const x=l.g.x[i];return x&&{key,k,lid:id,type:"type",q:x[0],ans:x[1].split("|"),hint:x[2],why:"Answer: "+x[1].split("|")[0]+". "+l.g.r,skill:"gram",tag:l.g.n}}
 if(k==="m"){const v=shuf(l.v,sd).slice(0,5);return{key,k,lid:id,type:"match",q:"Match each term with its meaning.",pairs:v.map(x=>[x[0],x[2]]),right:shuf(v.map(x=>x[2]),sd+"r"),skill:"vocab",tag:"word meanings",why:""}}
 if(k==="z"){const c=clozeSentence(l,i);if(!c)return item("v:"+id+":"+i+":x",seed);return mc("Complete the sentence from the lesson: “"+c[0]+"”",[l.v[i][0],...others(l,i,v=>v[0]).slice(0,2)],"The word means: "+l.v[i][2],l.v[i][0]+" = "+l.v[i][2],c[1],{tag:"words in context"})}
 if(k==="v"){const v=l.v[i];if(!v)return null;const why=v[0]+" ("+v[1]+") = "+v[2]+". Example: "+v[4].replace(/\*/g,"");const ex=v[4].replace(/\*.+?\*/,"_____");
  if(mode==="s")return{key,k,lid:id,type:"type",q:"Write the word. "+v[2][0].toUpperCase()+v[2].slice(1)+". “"+ex+"”",ans:[v[0],mark(v)],hint:"It starts with “"+v[0].slice(0,2)+"” and the base word has "+v[0].length+" letters.",why,skill:"vocab",tag:"spelling and recall"};
  if(mode==="x")return mc("Complete: “"+ex+"”",[mark(v),...others(l,i,mark).slice(0,3)],"Meaning: "+v[2],why,0,{tag:"words in context"});
  if(mode==="a")return mc("What does “"+v[0]+"” mean?",[v[2],...others(l,i,x=>x[2]).slice(0,3)],"Think of: “"+v[6]+"”",why,0,{tag:"word meanings"});
  return mc("Which word means: "+v[2]+"?",[v[0],...others(l,i,x=>x[0]).slice(0,3)],"Example: “"+ex+"”",why,0,{tag:"word meanings"})}
 return null}

/* ---- state ---- */
const blank=()=>({v:1,t:0,contract:null,les:{},days:{},srs:{},err:{},fix:{},runs:{},pg:{},resume:null});
let S=blank(),W={};
const T0=()=>ds();
function day(d=T0()){return S.days[d]=S.days[d]||{m:0,a:0,ok:0,sk:{},st:0}}
function part(id,p){const l=S.les[id]=S.les[id]||{pt:{}};return l.pt[p]=l.pt[p]||{p:0,s:-1,b:-1,n:0,at:0}}
const getp=(id,p)=>S.les[id]?.pt?.[p]||{p:0,s:-1,b:-1,n:0,at:0};
const stOk=(id,n)=>STATIONS[n-1].parts.every(p=>getp(id,p).p);
const lesDone=id=>[1,2,3,4,5,6,7].every(n=>stOk(id,n));
const chDone=c=>!!(getp("T"+c,"r").p&&getp("T"+c,"o").p);
const chReady=c=>CH[c].lessons.every(l=>lesDone(l.id));
function lesOpen(id){if(!S.contract)return false;const c=LS[id].ch,ci=PROGRAM.indexOf(c),li=c.lessons.findIndex(l=>l.id===id);return li?lesDone(c.lessons[li-1].id):ci===0||chDone(PROGRAM[ci-1].id)}
const stOpen=(id,n)=>lesOpen(id)&&(n===1||stOk(id,n-1));
function nextUp(){for(const c of PROGRAM){for(const l of c.lessons){for(let n=1;n<=7;n++)if(!stOk(l.id,n))return{hash:"l-"+l.id+"-"+n,l,n}}if(!chDone(c.id))return{hash:"t-"+c.id,c}}return null}

/* ---- recording answers: score 1 first try, .5 after a hint, 0 shown ---- */
const err=(tag,n=1)=>{if(!tag)return;const e=S.err[tag]=S.err[tag]||{n:0,d:""};e.n+=n;e.d=T0()};
function skill(sk,sc,n=1){const d=day(),a=d.sk[sk]=d.sk[sk]||[0,0];a[0]=Math.round((a[0]+sc)*100)/100;a[1]+=n}
function record(it,sc){const now=Date.now(),t=T0(),d=day();d.a++;if(sc===1)d.ok++;skill(it.skill,sc);if(sc<1)err(it.tag);
 const b=base(it.key);let r=S.srs[b];if(sc<1){r=S.srs[b]=r||{b:0,ok:0,no:0};r.no=(r.no||0)+1;r.b=0;r.due=t;r.l=1;r.u=now}
 else if(r){r.ok=(r.ok||0)+1;r.lr=now;if(r.due<=t){r.b=Math.min(6,r.b+1);r.due=add(t,GAP[r.b])}if(r.l&&r.b>=2){r.l=0;r.fx=now}r.u=now}
 save()}
function learn(keys,wait){for(const k of keys)if(!S.srs[k])S.srs[k]={b:1,ok:0,no:0,due:add(T0(),wait),u:Date.now()};save()}
const due=()=>Object.keys(S.srs).filter(k=>S.srs[k].due<=T0()&&exists(k)).sort((a,b)=>(S.srs[b].l||0)-(S.srs[a].l||0)||(S.srs[a].due<S.srs[b].due?-1:1));
const exists=k=>k[0]==="w"?!!S.fix[k.slice(2)]:!!item(k);
const mistakes=()=>Object.keys(S.srs).filter(k=>S.srs[k].l&&exists(k));
const asKey=(k,i=0)=>{if(k[0]==="e")return((S.srs[k]?.b||0)+i)%2?"j"+k.slice(1):k;if(k[0]!=="v")return k;const b=S.srs[k]?.b||0;return k+":"+(b>=3?"s":["d","x","a"][(b+i)%3])};
const needLeft=p=>(p.need||[]).filter(k=>exists(k)&&!((S.srs[base(k)]?.lr||0)>p.fa));

/* ---- schedule and attendance ---- */
function plan(d){const h=S.contract?.hist||[];let p=null;for(const x of h)if(x.from<=d)p=x;return p}
function dayStat(d){const p=plan(d),x=S.days[d],sched=!!(p&&p.days.includes(pd(d).getDay())),t=T0();if(!p)return x&&x.a?"extra":"";
 const real=x&&x.a>=5;if(real&&x.m>=p.mins)return sched?"full":"extra";if(real&&x.m>=10)return"min";if(sched)return d<t?"miss":"plan";return""}
function owed(){if(!S.contract)return 0;let o=0,d=S.contract.hist[0].from;const t=T0();for(;d<=t;d=add(d,1)){const s=dayStat(d),x=S.days[d],p=plan(d);if(s==="miss")o=Math.min(3,o+1);else if(o&&(s==="extra"&&x.m>=p.mins||s==="full"&&x.m>=2*p.mins))o--}return o}
const wkStart=(d=T0())=>add(d,-((pd(d).getDay()+1)%7));
function range(from,n){const r={m:0,a:0,ok:0,st:0,sk:{},sched:0,att:0,miss:0};for(let i=0;i<n;i++){const d=add(from,i),x=S.days[d],s=dayStat(d),p=plan(d);if(p&&p.days.includes(pd(d).getDay()))r.sched++;if(s==="full"||s==="min"||s==="extra")r.att++;if(s==="miss")r.miss++;
 if(x){r.m+=x.m;r.a+=x.a;r.ok+=x.ok;r.st+=x.st;for(const k in x.sk){const a=r.sk[k]=r.sk[k]||[0,0];a[0]+=x.sk[k][0];a[1]+=x.sk[k][1]}}}return r}
const MIN={read:4,vocab:7,gram:3,listen:3,know:5,speak:1,write:1,pron:1};
const pct=(a,k)=>a&&a[1]>=(MIN[k]||1)?Math.round(a[0]/a[1]*100):null;
function overall(sk){let s=0,w=0;for(const k in WEIGHT){const p=pct(sk[k],k);if(p!=null){s+=p*WEIGHT[k];w+=WEIGHT[k]}}return w>=75?Math.round(s/w):null}
const last45=()=>range(add(T0(),-44),45);
function streak(){let n=0,d=T0(),g=0;if(!S.contract)return 0;const f=S.contract.hist[0].from;while(d>=f&&g++<800){const s=dayStat(d);if(s==="full"||s==="min"||s==="extra")n++;else if(s==="miss")break;d=add(d,-1)}return n}
function level(){const n=PROGRAM.filter(c=>chDone(c.id)).length;return n>=13?["Champion","B2 reading passed"]:n>=11?["Captain","B1+ working on B2"]:n>=8?["Captain","B1+"]:n>=5?["Starter","B1"]:n>=3?["Rotation player","A2+"]:n>=1?["Team member","A2"]:["Rookie","A2 start"]}
function awards(){const wl=Object.entries(S.srs).filter(([k,r])=>k[0]==="v"&&r.b>=4).length,fx=Object.values(S.srs).filter(r=>r.fx).length,L=ORDER.filter(lesDone),per=ORDER.some(id=>getp(id,"7r").b===100),sp=Object.values(W).some(w=>w.items.some(x=>x.kind==="speak"&&x.score>=80)),wr=Object.values(W).some(w=>w.items.some(x=>x.kind==="write"&&x.score>=80));
 let wk=false;if(S.contract){let d=wkStart(S.contract.hist[0].from);while(d<wkStart()){const r=range(d,7);if(r.sched&&r.att>=r.sched&&!r.miss)wk=true;d=add(d,7)}}
 return[["First win","Win one lesson’s Final Match",L.length>0],["Chapter winner","Pass a chapter test",PROGRAM.some(c=>chDone(c.id))],["Clean sheet","Score 100% in a Final Match",per],["Kept the contract","Attend every planned practice in one week",wk],["Film expert","Fix 10 of your own mistakes",fx>=10],["Word bank 50","Remember 50 words after 8 days or more",wl>=50],["Word bank 150","Remember 150 words after 8 days or more",wl>=150],["Clear voice","Score 80 or more in speaking",sp],["Strong pen","Score 80 or more in writing",wr],["Whole playbook","Pass all 13 chapter tests",PROGRAM.every(c=>chDone(c.id))]]}

/* ---- saving: this browser first, then the private database ---- */
const mem={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
let db=null,uid=null,remoteOk=false,sync="wait",timer=0,writing=false,dirty=false;const dirtyW=new Set();
function mergeMax(a={},b={},f){const o={...a};for(const k in b)o[k]=k in a?f(a[k],b[k]):b[k];return o}
function merge(a,b){const nw=(b.t||0)>(a.t||0)?b:a,ol=nw===a?b:a;const newer=(x,y)=>((y.u||0)>(x.u||0)?y:x);
 return{v:1,t:Math.max(a.t||0,b.t||0),contract:!a.contract?b.contract:!b.contract?a.contract:(b.contract.u||0)>(a.contract.u||0)?b.contract:a.contract,
 les:mergeMax(a.les,b.les,(x,y)=>({pt:mergeMax(x.pt,y.pt,(p,q)=>{const n=(q.at||0)>(p.at||0)?q:p;return{...n,p:p.p||q.p?1:0,b:Math.max(p.b??-1,q.b??-1)}})})),
 days:mergeMax(a.days,b.days,(x,y)=>(y.a>x.a||y.a===x.a&&y.m>x.m)?y:x),srs:mergeMax(a.srs,b.srs,newer),pg:mergeMax(a.pg,b.pg,(x,y)=>{const n=newer(x,y),o={...n,h:mergeMax(x.h,y.h,Math.max)};for(const k of["d","n","t"]){const v=Math.max(x[k]??-1,y[k]??-1);if(v>=0||x[k]===-1||y[k]===-1)o[k]=v}return o}),fix:mergeMax(a.fix,b.fix,newer),err:mergeMax(a.err,b.err,(x,y)=>y.n>x.n?y:x),runs:nw.runs||{},resume:nw.resume||ol.resume||null,bk:nw.bk||ol.bk||0}}
const plain=o=>JSON.parse(JSON.stringify(o));
function save(){S.t=Date.now();mem.set("atp-state",S);dirty=true;clearTimeout(timer);timer=setTimeout(flush,1500)}
function saveWork(id){W[id].u=Date.now();mem.set("atp-work",W);dirtyW.add(id);save()}
async function flush(){if(!db||!remoteOk||writing||!dirty&&!dirtyW.size)return;writing=true;const work=[...dirtyW];dirty=false;dirtyW.clear();
 try{await db.doc("data/users/"+uid+"/state").set(plain(S));for(const id of work)await db.doc("data/users/"+uid+"/lists/work/"+id).set(plain(W[id]));setSync("ok")}
 catch(e){dirty=true;work.forEach(x=>dirtyW.add(x));setSync("err");clearTimeout(timer);timer=setTimeout(flush,20000)}
 writing=false;if(dirty&&sync==="ok"){clearTimeout(timer);timer=setTimeout(flush,1500)}}
function setSync(s){if(sync!==s){sync=s;window.onSync&&onSync()}}

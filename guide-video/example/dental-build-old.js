// Dental guide video: joins the scenes into one source (its time = the video's time), then edits it with Cap's command line.
// node build.js [join]  ("join" also rebuilds the source mp4)
const {execFileSync}=require('child_process');const fs=require('fs');const CAP=process.env.HOME+'/.cap/bin/cap',P='guide.cap';
const run=(...a)=>JSON.parse(execFileSync(CAP,[...a,'--json'],{stdio:['ignore','pipe','pipe'],maxBuffer:5e7}).toString());
const D=Object.fromEntries(fs.readFileSync('durs.txt','utf8').trim().split('\n').map(l=>l.split(' ')).map(([k,v])=>[+k.slice(1),+v]));
const FR=1/30,r3=x=>+x.toFixed(4),XF=.3,CARD=2.1,snap=x=>Math.round(x*30)/30;
const meta=n=>JSON.parse(fs.readFileSync(`clips/${n}.json`));const M={};for(const n of 'mem kb avail team web gen jordan confirm urgent ureq day appr una take test'.split(' '))M[n]=meta(n);
const mk=(s,n,i=0)=>{const e=M[s].ev.filter(e=>e.n===n)[i];if(!e)throw Error(s+' '+n);return e.t};
// cuts inside a scene: [from,to] dropped (loading only)
// still moments only
const TRIM={kb:.8,avail:.3,team:.4,web:.5,una:.7,take:.5,test:.4,gen:.2};
const SHIFT={15:1.5,16:.4,29:.6,28:.3};
const CUT={ureq:[[5.1,6.2]],appr:[[7.9,8.9]],test:[[4.7,5.7]],team:[[10.6,11.0]],kb:[[mk('kb','click:sync')+2.0,mk('kb','synced')-.45]],jordan:[[mk('jordan','click:approve')+.75,mk('jordan','answered')-.1]]};
const keep=n=>{const dur=snap(M[n].dur-.1-(TRIM[n]||0));let a=0;const o=[];for(const [f,t] of CUT[n]||[]){o.push([a,snap(f)]);a=snap(t)}o.push([a,dur]);return o};
const loc=(n,t)=>{let o=0;for(const [a,b] of keep(n)){if(t<a)return o;if(t<=b)return o+t-a;o+=b-a}return o};
const len=n=>keep(n).reduce((s,[a,b])=>s+b-a,0);
// ---- layout
const L1=.6,L2=L1+D[1]+.35,introEnd=snap(L2+D[2]+.5);
const c1=introEnd+.5,L3=c1+.5,L4=L3+D[3]+.45,L5=L4+D[4]+.4,L6=L5+D[5]+.4,ch1End=snap(L6+D[6]+1.0);
const CH=[[2,'Write your two rules',['mem']],[3,'Give Zeke the facts',['kb']],[4,'Calls, texts and chat',['avail','team','web','gen']],[5,'One patient, start to finish',['jordan','confirm']],[6,"When it's urgent",['urgent','ureq']],[7,'Your day',['day','appr','una','take']],[8,'Test it first',['test']]];
let t=ch1End;const S={},cards=[];for(const [n,title,sc] of CH){cards.push([n,title,t]);t=snap(t+CARD);sc.forEach((s,i)=>{if(i)t=snap(t-XF);S[s]=t;t=snap(t+len(s))})}
const bodyEnd=t,L32=bodyEnd+.7,END=snap(L32+D[32]+2.4);
const at=(s,x)=>S[s]+loc(s,x);const m=(s,n,d=0)=>at(s,mk(s,n)+d);
console.log('intro',introEnd,'ch1',ch1End,'body',bodyEnd.toFixed(2),'END',END.toFixed(2));console.log(Object.entries(S).map(([k,v])=>k+'@'+v.toFixed(1)).join(' '));
// ---- one source file
if(process.argv[2]==='join'){fs.mkdirSync('parts',{recursive:true});const enc=['-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','fast','-crf','14','-g','30','-pix_fmt','yuv420p','-r','30'];const list=[];
 const ff=(...a)=>execFileSync('ffmpeg',['-v','error','-y',...a]);
 CH.forEach(([n,,sc],ci)=>{const inp=[],fc=[];sc.forEach((s,i)=>{inp.push('-i',`clips/${s}.mp4`);const k=keep(s);k.forEach(([a,b],j)=>fc.push(`[${i}:v]trim=${a}:${b},setpts=PTS-STARTPTS[p${i}_${j}]`));fc.push(k.map((_,j)=>`[p${i}_${j}]`).join('')+`concat=n=${k.length}:v=1:a=0,fps=30,settb=1/30[s${i}]`)});
  let cur='s0',o=len(sc[0]);for(let i=1;i<sc.length;i++){fc.push(`[${cur}][s${i}]xfade=transition=fade:duration=${XF}:offset=${snap(o-XF).toFixed(4)}[x${i}]`);cur='x'+i;o=snap(o-XF+len(sc[i]))}
  const lead=ci?CARD:CARD+ch1End;const tail=ci===CH.length-1?END-bodyEnd+.2:0;fc.push(`[${cur}]tpad=start_mode=clone:start_duration=${lead.toFixed(4)}:stop_mode=clone:stop_duration=${tail.toFixed(4)}[v]`);
  ff(...inp,'-filter_complex',fc.join(';'),'-map','[v]',...enc,`parts/ch${n}.mp4`);const got=+execFileSync('ffprobe',['-v','error','-show_entries','stream=duration','-of','csv=p=0',`parts/ch${n}.mp4`]);const want=lead+o+tail;console.log('ch'+n,got.toFixed(2),'want',want.toFixed(2));if(Math.abs(got-want)>.07)throw Error('length');list.push(`file '${__dirname}/parts/ch${n}.mp4'`)});
 fs.writeFileSync('parts/list.txt',list.join('\n')+'\n');fs.mkdirSync(P+'/content/segments/segment-0',{recursive:true});ff('-f','concat','-safe','0','-i','parts/list.txt','-c','copy','-movflags','+faststart',P+'/content/segments/segment-0/display.mp4');
 const mj=JSON.parse(fs.readFileSync('../guide-cap-test/bg.cap/recording-meta.json'));fs.writeFileSync(P+'/recording-meta.json',JSON.stringify(mj,null,1))}
// ---- overlays
const cache=fs.existsSync(P+'/assets-map.json')?JSON.parse(fs.readFileSync(P+'/assets-map.json')):{};
const asset=(f,k)=>{if(!cache[f]){const r=run('project','asset',P,f,'--kind',k);cache[f]=r.path||r.relativePath||r.asset?.path;if(!cache[f])throw Error(JSON.stringify(r))}return cache[f]};
const img=[];const still=(f,s,e,c,size,track,o={})=>img.push({path:asset(`assets/${f}.png`,'image'),name:f,start:r3(s),end:r3(e),center:c,size,lockAspect:false,track,...o});
const back=k=>1+2.9*Math.pow(k-1,3)+1.9*Math.pow(k-1,2);
const pop=(f,s,e,x,y,h,ar,track,out,sway)=>{const base=y+h/2;const put=(a,b,k,r=0,o=1)=>still(f,a,b,{x,y:sway?base-h*k/2:y},{x:h*k*ar*9/16,y:h*k},track,{rotation:r,opacity:o});const N=14;
 for(let i=0;i<N;i++){const u=(i+1)/N;put(s+i*FR,s+(i+1)*FR,sway?.35+.65*back(u):.9+.1*back(u),0,Math.min(1,u*(sway?3:1.6)))}
 const hs=s+N*FR,he=out?e-8*FR:e;if(sway)for(let q=hs;q<he-1e-6;q+=FR)put(q,Math.min(q+FR,he),1,2.2*Math.sin((q-hs)*3.2));else put(hs,he,1);
 if(out)for(let i=0;i<8;i++){const u=(i+1)/8;put(he+i*FR,he+(i+1)*FR,sway?1-.5*u*u:1,0,1-u)}};
const AR={wave:461/640,presenting:459/640,laptop:454/640,celebrating:484/640};const zeke=(n,s,e,x,y,h,out=true)=>pop('zeke-'+n,s,e,x,y,h,AR[n],1,out,true);
const F={x:.5,y:.5},FS={x:1.01,y:1.01};const bd=(s,e,fi,fo,bg='backdrop-clean')=>{const n=12;const a=fi?s+n*FR:s,b=fo?e-n*FR:e;if(fi)for(let i=0;i<n;i++)still(bg,s+i*FR,s+(i+1)*FR,F,FS,0,{opacity:(i+1)/n});still(bg,a,b,F,FS,0);if(fo)for(let i=0;i<n;i++)still(bg,b+i*FR,b+(i+1)*FR,F,FS,0,{opacity:1-(i+1)/n})};
const text=[];const T=(content,s,e,x,y,w,size,o={})=>text.push({content,start:r3(s),end:r3(e),center:{x,y},size:{x:w,y:.12},fontFamily:'Avenir Next',fontSize:size,fontWeight:700,color:'#456D90',align:'left',animationIn:'slideUp',animationInDuration:.4,animationOut:'fade',animationOutDuration:.25,track:0,...o});
const pill=(q,s,d=3)=>T(q,s,s+d,.5,.955,Math.min(.6,.04+q.length*.0108),30,{align:'center',color:'#FFFFFF',backgroundStyle:'pill',backgroundColor:'#0F2747',animationIn:'pop',animationInDuration:.3,size:{x:Math.min(.6,.04+q.length*.0108),y:.036}});
// intro + chapter 1 (one backdrop), then a short card before each chapter
bd(0,introEnd+.1,false,false,'backdrop');bd(introEnd+.1,cards[0][2]+CARD,false,true);
zeke('wave',.2,introEnd,.25,.53,.62);T('Customer support',.6,introEnd,.69,.43,.5,84);T('for dental practices',.9,introEnd,.69,.53,.5,84,{color:'#4CC0DB',track:1});
T('Who does what',c1,ch1End,.5,.17,.8,76,{align:'center'});
const cw=1.0;[['c1',L4,.19],['c2',L5,.5],['c3',L6,.81]].forEach(([f,s,x],i)=>pop(f,s-.1,ch1End,x,.56,.55,1,2+i,true,false));
cards.forEach(([n,title,s],i)=>{if(i)bd(s-.4,s+CARD,true,true);T(title,s+.05,s+CARD-.35,.5,.5,.9,84,{align:'center'});});
bd(bodyEnd-.1,END,true,false,'backdrop');zeke('celebrating',L32-.3,END,.25,.53,.62,false);
T('Read the full guide',L32,END,.69,.43,.5,84,{animationOut:'none'});T('Z360 help center',L32+.3,END,.69,.53,.5,60,{color:'#4CC0DB',fontWeight:600,animationOut:'none',track:1});
pill('Settings › Memory',S.mem+.3);pill('Settings › Knowledge Base',S.kb+.3);pill('Settings › Phone › Availability',S.avail+.3);pill('Settings › Phone › Edit number › Team',S.team+.5);pill('Settings › Website',S.web+.5);pill('Settings › AI Studio › General',S.gen+.5);
pill('Requests › Open requests',S.ureq+.4);pill('Requests › Open requests',S.day+.4);pill('Inbox › Needs Approval',S.appr+.5);pill('Inbox › Unassigned',S.una+.5);pill('New Chat',S.test+.3,2.4);
const zs=m('jordan','L21',.1);zeke('laptop',zs,m('jordan','click:bar',-.1),.09,.80,.26);
// ---- zooms: start when the thing is ready, end when its result has been seen
const z=(s,e,a,x,y)=>({start:r3(s),end:r3(e),amount:a,mode:{manual:{x,y}},inSpeed:.28,outSpeed:.28});
const zooms=[z(m('mem','urgent',-.2),m('mem','booking'),1.5,.76,.48),z(m('mem','booking'),m('mem','zoomout'),1.5,.76,.74),
 z(m('kb','list'),m('kb','listend'),1.7,.27,.42),z(m('kb','synced',.3),m('kb','synced',3.2),1.7,.27,.42),
 z(m('avail','switches',.1),m('avail','zoomout'),1.45,.52,.28),
 z(m('team','assignees'),m('team','click:save',.5),1.6,.5,.5),
 z(m('web','chats',.5),m('web','zoomout'),1.8,.27,.84),z(m('gen','auto',.4),m('gen','zoomout'),1.6,.45,.56),
 z(m('jordan','L18',.5),m('jordan','L20',.0),1.35,.66,.45),z(m('jordan','brief'),m('jordan','briefend'),1.7,.42,.30),z(m('jordan','panel'),m('jordan','answered'),1.6,.86,.62),z(m('jordan','answered'),S.confirm+.15,1.6,.33,.74),z(S.confirm+.15,m('confirm','zoomout'),1.5,.70,.66),
 z(m('urgent','msg'),m('urgent','zoomout'),1.5,.74,.32),z(m('ureq','detail'),m('ureq','zoomout'),1.5,.72,.30),
 z(m('appr','chip'),m('appr','zoomout'),1.3,.62,.74),z(m('take','take'),m('take','zoomout'),1.6,.80,.86),z(m('test','answer'),m('test','zoomout'),1.5,.52,.30)];
for(let i=1;i<zooms.length;i++)if(zooms[i].start<zooms[i-1].end-1e-3)throw Error('zoom overlap '+i);
// ---- sound
const aud=[];const dur=f=>+execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',f]).toString();
const A=(f,s,d,db,tr,o={})=>aud.push({path:asset(f,'audio'),start:r3(s),end:r3(s+d),volumeDb:db,fadeIn:0,fadeOut:0,track:tr,...o});
const V={1:L1,2:L2,3:L3,4:L4,5:L5,6:L6,32:L32};for(const s in S)for(const e of M[s].ev)if(/^L\d+$/.test(e.n))V[+e.n.slice(1)]=at(s,e.t)+(SHIFT[+e.n.slice(1)]||0);
const vk=Object.keys(V).map(Number).sort((a,b)=>V[a]-V[b]);if(vk.length!==32)throw Error('voice '+vk.length);vk.forEach((k,i)=>{if(k!==i+1)throw Error('order '+k);if(i<31&&V[k]+D[k]>V[vk[i+1]]+.02)throw Error('voice overlap '+k+' '+(V[k]+D[k]-V[vk[i+1]]).toFixed(2));A(`vo/l${String(k).padStart(2,'0')}.wav`,V[k],D[k],0,0)});
if(!fs.existsSync('assets/bed.wav')||Math.abs(dur('assets/bed.wav')-END)>.05)execFileSync('ffmpeg',['-v','error','-y','-stream_loop','5','-i','assets/music-loop.wav','-t',String(END),'-ar','48000','assets/bed.wav']),delete cache['assets/bed.wav'];
A('assets/bed.wav',0,END,-24,1,{fadeIn:.8,fadeOut:2.5});const cd=Math.min(.3,dur('assets/click.mp3')),pd=Math.min(.4,dur('assets/pop.mp3'));
for(const s in S)for(const e of M[s].ev)if(e.n.startsWith('click:'))A('assets/click.mp3',at(s,e.t),cd,-12,2);
for(const p of [.25,L4-.1,L5-.1,L6-.1,L32-.25])A('assets/pop.mp3',p,pd,-16,2);
fs.writeFileSync('timing.json',JSON.stringify({V,D,S,cards,END,bodyEnd,introEnd,ch1End},null,1));
const ch={set:{aspectRatio:'wide',screenMotionBlur:.3,overlayOrder:[{kind:'text',track:0},{kind:'text',track:1},{kind:'image',track:4},{kind:'image',track:3},{kind:'image',track:2},{kind:'image',track:1},{kind:'image',track:0}],
 background:{source:{type:'gradient',from:[143,205,240],to:[110,150,245],angle:135},padding:7,paddingMode:'even',rounding:14,roundingType:'squircle',shadow:70,advancedShadow:{size:22,opacity:38,blur:60}},
 timeline:{segments:[{recordingSegment:0,start:0,end:END,timescale:1}],transitions:[],zoomSegments:zooms,imageSegments:img,textSegments:text,audioSegments:aud}}};
fs.writeFileSync('changes.json',JSON.stringify(ch));fs.writeFileSync(P+'/assets-map.json',JSON.stringify(cache));
try{console.log('saved',JSON.stringify(run('project','edit',P,'--changes-file','changes.json')).slice(0,200))}catch(e){console.log('EDIT FAILED',(e.stdout+''+e.stderr).slice(0,1500));process.exit(1)}

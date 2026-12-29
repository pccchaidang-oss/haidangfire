{
const MB='https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';
const AAC='https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.66.8/dist/bundles/mediabunny-aac-encoder.min.js';
const RATE=48000,$=id=>document.getElementById(id),video=$('video');
// Kiểu chữ của kênh, tính trên khung có cạnh ngắn 1080
const SUB={font:40,h:72,r:14,gap:12,pad:22,maxW:940,bg:'rgba(30,30,30,.25)',x:.5,y:2056/2560};
const TIT={x:45/1080,y:202/1920};
const LINK='https://claude.ai/artifact/LAaUbk2obggSSRfzLc8sgv';
const DICT='cổ khóa = ổ khóa\nmodun = module\nmô đun = module\nmô-đun = module';
const MODEL=[['encoder_model_quantized.onnx',['enc0','enc1','enc2']],['decoder_model_merged_quantized.onnx',['dec0','dec1','dec2','dec3','dec4']],['ort.wasm',['ort']]];
const MJSON=['config','generation_config','preprocessor_config','tokenizer','tokenizer_config'],MSIZE=258e6;

const empty=()=>({subs:[],titles:[],clips:[],vol:100,volSet:false,en:false,x:SUB.x,y:SUB.y});
let S=empty(),takes=new Map(),undo=[],redo=[],sel=null,file=null,key='',dur=0,orig=null,busy='',rec=null,px=70,ac=null,mb=null,boxes=[];
const ctx=()=>ac??=new AudioContext({sampleRate:RATE}),lib=async()=>mb??=await import(MB);
const uid=()=>Math.random().toString(36).slice(2,10),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const fmt=t=>`${Math.floor(t/60)}:${(t%60).toFixed(1).padStart(4,'0')}`;
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function say(t,ok){$('msg').hidden=!t;$('msg').textContent=t||'';$('msg').className=ok?'ok':''}
function progress(t,f){$('prog').hidden=t==null;if(t!=null){$('ptext').textContent=t;$('bar').style.width=(f*100||0)+'%'}}

/* ---------- lưu trên máy ---------- */
const idb=new Promise((ok,no)=>{const r=indexedDB.open('ban-dung',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});idb.catch(()=>{});
const store=async(mode,f)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction('p',mode),q=f(t.objectStore('p'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
const put=(k,v)=>store('readwrite',s=>s.put(v,k)),get=k=>store('readonly',s=>s.get(k)).catch(()=>null);
let saveT,warned=false;
function save(remote=true){clearTimeout(saveT);saveT=setTimeout(flush,500);if(remote)push()}
async function flush(){clearTimeout(saveT);if(!key)return;try{await put('S|'+key,structuredClone(S))}catch{if(!warned){warned=true;say('Trình duyệt không cho lưu tạm. Nhớ xuất video trước khi đóng trang.')}}}

/* ---------- nối với Claude trong chat ---------- */
let db=null,doc=null,off=null,rev='',pushT,pushing=false,again=false,assets=null,anh=null;
const docId=async k=>[...new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(k)))].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
function push(){clearTimeout(pushT);if(doc)pushT=setTimeout(send,1500)}
async function send(){
  if(!doc)return;if(pushing){again=true;return}pushing=true;
  try{rev=uid();await doc.set({name:file.name,dur,w:video.videoWidth,h:video.videoHeight,by:'trang',rev,at:new Date().toISOString(),anh,mic,S:JSON.parse(JSON.stringify(S))})}
  catch(e){console.warn('chưa lưu lên Claude',e)}
  pushing=false;if(again){again=false;push()}
}
async function link(){
  off?.();off=null;doc=null;anh=null;if(!db)return;
  const k=key,d=db.doc('duan/'+await docId(k));if(k!==key)return;
  let first=true;
  off=d.onSnapshot(s=>{
    const v=s.exists?s.data():null;if(k!==key)return;
    if(first){if(s.metadata?.fromCache&&!v)return;first=false;doc=d;anh=v?.anh||null;if(!v||v.by!=='claude'){push();return}}
    if(v&&v.by==='claude'&&v.rev!==rev){rev=v.rev;if(rec||busy){const w=setInterval(()=>{if(!rec&&!busy){clearInterval(w);if(k===key)take(v)}},500)}else take(v)}
  },e=>console.warn(e));
}
function take(v){ // nhận bản Claude sửa
  const n=JSON.parse(JSON.stringify(v.S||{}));clearTimeout(pushT);
  if(JSON.stringify({...S,...n})===JSON.stringify(S))return;
  mark();S={...S,...n};S.clips=(S.clips||[]).filter(c=>takes.has(c.take));
  for(const l of[S.subs,S.titles])for(const s of l){s.id??=uid();s.a=clamp(+s.a||0,0,dur);s.b=clamp(+s.b||dur,s.a,dur)}
  render();save(false);say(v.note||'Claude vừa cập nhật. Không ưng thì bấm Hoàn tác.',true);
}
(async()=>{
  const c=window.claude;if(!c?.use)return;
  c.use('db').then(d=>{db=d;if(key)link()});
  c.use('assets').then(a=>{assets=a;$('show').hidden=!(a&&file)});
  c.use('sample').then(s=>{$('fix').hidden=!s;$('fix').onclick=()=>fix(s)});
})();
$('show').onclick=()=>job(async()=>{
  progress('Đang chụp hình trong video',0);const old=video.currentTime,n=12,w=270,h=Math.round(w*video.videoHeight/video.videoWidth),c=new OffscreenCanvas(w*4,h*3),g=c.getContext('2d');
  for(let i=0;i<n;i++){const t=dur*(i+.5)/n;await seekWait(t);const x=i%4*w,y=(i/4|0)*h;g.drawImage(video,x,y,w,h);g.fillStyle='#000a';g.fillRect(x,y,74,28);g.fillStyle='#fff';g.font='20px Inter';g.fillText(fmt(t),x+6,y+21);progress('Đang chụp hình trong video',i/n)}
  video.currentTime=old;const r=await assets.upload(await c.convertToBlob({type:'image/jpeg',quality:.8}));anh=r.id;await send();
  say('Đã gửi hình. Quay lại khung chat, nhắn Claude cần làm tiêu đề hay sửa gì.',true);
});
const seekWait=t=>new Promise(r=>{const d=()=>{clearTimeout(z);video.removeEventListener('seeked',d);r()},z=setTimeout(d,3000);video.addEventListener('seeked',d);video.currentTime=t});

/* ---------- hoàn tác ---------- */
function mark(){undo.push(JSON.stringify(S));if(undo.length>100)undo.shift();redo=[]}
function step(a,b){if(busy||rec||!a.length)return;b.push(JSON.stringify(S));S=JSON.parse(a.pop());render();replay()}
$('undo').onclick=()=>step(undo,redo);$('redo').onclick=()=>step(redo,undo);

/* ---------- mở video ---------- */
async function open(f,again){
  if(!f||busy||rec)return;await flush();say('');video.pause();stopVoice();busy='mở';lock();progress('Đang mở video',.1);
  file=f;key=f.name+'|'+f.size;orig=null;S=empty();takes=new Map();undo=[];redo=[];sel=null;
  try{
    if(video.src)URL.revokeObjectURL(video.src);video.src=URL.createObjectURL(f);
    await new Promise((ok,no)=>{video.onloadedmetadata=ok;video.onerror=()=>no()});if(!video.videoWidth)throw 0;
  }catch{file=null;key='';busy='';progress(null);$('work').hidden=true;$('drop').hidden=false;lock();if(again){put('last',null).catch(()=>{});return}return say('Trình duyệt không đọc được video này. Dùng Chrome mới nhất. Nếu vẫn lỗi, chỉnh máy quay sang định dạng H.264 (Tương thích nhất).')}
  dur=video.duration;$('drop').hidden=true;$('work').hidden=false;$('show').hidden=!assets;video.currentTime=.001;
  const s=await get('S|'+key);
  if(s){S={...empty(),...s};const need=new Set(S.clips.map(c=>c.take));
    for(const id of need){const b=await get('T|'+key+'|'+id);if(b)try{takes.set(id,await decode(b))}catch{}}
    S.clips=S.clips.filter(c=>takes.has(c.take))}
  render();
  try{orig=await decodeOrig()}catch(e){console.warn('không đọc được tiếng gốc',e)}
  if(!again)try{await put('last',f)}catch{console.warn('không lưu được video')}
  busy='';progress(null);render();link();
}
async function decode(blob){const b=await ctx().decodeAudioData(await blob.arrayBuffer());const x=b.getChannelData(0),n=Math.ceil(b.duration*50),p=new Float32Array(n),k=x.length/n;for(let i=0;i<n;i++){let m=0;for(let j=i*k|0;j<(i+1)*k&&j<x.length;j+=8)m=Math.max(m,Math.abs(x[j]));p[i]=m}return{buf:b,peaks:p}}
async function decodeOrig(){
  const M=await lib(),input=new M.Input({source:new M.BlobSource(file),formats:M.ALL_FORMATS});
  try{const tr=await input.getPrimaryAudioTrack();if(!tr)return null;
    const sr=await tr.getSampleRate(),n=Math.max(1,Math.ceil(dur*sr)),ch=Math.min(2,await tr.getNumberOfChannels()),out=new AudioBuffer({length:n,numberOfChannels:ch,sampleRate:sr});
    for await(const{buffer,timestamp}of new M.AudioBufferSink(tr).buffers()){let at=Math.round(timestamp*sr),o=Math.max(0,-at);at=Math.max(0,at);if(o>=buffer.length||at>=n)continue;for(let c=0;c<ch;c++)out.copyToChannel(buffer.getChannelData(c).subarray(o),c,at)}
    return out}finally{input.dispose()}
}
$('file').onchange=e=>{open(e.target.files[0]);e.target.value=''};
addEventListener('dragover',e=>{e.preventDefault();$('drop').classList.add('over')});
addEventListener('dragleave',()=>$('drop').classList.remove('over'));
addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('over');const f=e.dataTransfer.files[0];if(f?.type.startsWith('audio/')&&file)insert(f);else open(f)});

/* ---------- phát thử ---------- */
let playing=[];
function stopVoice(){playing.forEach(s=>{try{s.stop()}catch{}});playing=[]}
function replay(){
  stopVoice();if(video.paused||rec)return;const c=ctx(),t=video.currentTime;c.resume();
  for(const k of S.clips){if(k.start+k.len<=t)continue;const s=c.createBufferSource(),g=c.createGain(),o=Math.max(0,t-k.start);s.buffer=takes.get(k.take).buf;g.gain.value=k.gain;s.connect(g).connect(c.destination);s.start(c.currentTime+Math.max(0,k.start-t),k.skip+o,k.len-o);playing.push(s)}
}
video.onplaying=replay;video.onseeked=replay;video.onwaiting=stopVoice;
video.onplay=()=>$('play').textContent='Dừng';video.onpause=()=>{stopVoice();$('play').textContent='Phát'};
const toggle=()=>{if(rec)return stopRec();if(busy)return;video.paused?video.play().catch(()=>{}):video.pause()};
$('play').onclick=toggle;
const seek=t=>{if(!rec&&!busy)video.currentTime=clamp(t,0,Math.max(0,dur-.02))};

/* ---------- thu giọng ---------- */
$('rec').onclick=()=>rec?stopRec():startRec();
async function startRec(){
  if(busy)return;say('');if(!navigator.mediaDevices?.getUserMedia)return noMic({name:'NoApi'});
  if(video.currentTime>=dur-.3)video.currentTime=0;video.pause();
  const me=rec={};lock();let st;await flush();
  try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}})}
  catch(e){endRec();return noMic(e)}
  const close=()=>st.getTracks().forEach(t=>t.stop());
  for(let i=3;i;i--){$('count').hidden=false;$('count').textContent=i;await wait(700);if(me.stop){close();return endRec()}}
  $('count').hidden=true;$('live').hidden=false;
  const start=video.currentTime,mr=new MediaRecorder(st),parts=[];let t0=0,t1=0;me.mr=mr;me.start=start;video.muted=true;
  const onPlay=()=>{t1=performance.now()};
  mr.ondataavailable=e=>parts.push(e.data);
  mr.onstart=()=>{t0=performance.now();video.addEventListener('playing',onPlay,{once:true});video.play().catch(stopRec)};
  mr.onstop=async()=>{close();video.pause();video.removeEventListener('playing',onPlay);const end=video.currentTime;endRec();
    try{await addClip(new Blob(parts,{type:mr.mimeType}),start,t1?(t1-t0)/1000:0,end-start)}catch(e){console.warn(e);say('Bản thu quá ngắn hoặc bị lỗi. Thu lại nhé.')}};
  mr.start();
}
video.onended=()=>{if(rec)stopRec()};
function stopRec(){if(!rec)return;rec.stop=true;if(rec.mr?.state==='recording')rec.mr.stop()}
function endRec(){rec=null;video.muted=false;$('count').hidden=$('live').hidden=true;$('rec1')?.remove();lock()}
let mic=null;
async function noMic(e){
  let st='';try{st=await(await window.claude?.use?.('permissions'))?.state?.('microphone')||''}catch{}
  mic={loi:e.name,quyen:String(st),may:navigator.userAgent};push(); // để Claude biết vướng ở đâu
  if(e.name==='NotFoundError'||e.name==='NotReadableError')say(e.name==='NotFoundError'?'Máy chưa có micro. Cắm micro hoặc tai nghe rồi thu lại.':'Micro đang bị ứng dụng khác dùng. Tắt ứng dụng đó rồi thu lại.');
  else say(st==='denied'?'Trang này đã bị từ chối quyền micro. Mở mục Permissions của trang để cho phép lại, hoặc dùng cách dưới đây.':'Chưa dùng được micro ở đây. Nếu vừa bấm Cho phép, đợi trang tải lại rồi bấm Thu giọng lần nữa. Nếu đang ở trong app Claude trên điện thoại: chép link, mở app Chrome, dán vào ô địa chỉ. Hoặc thu bằng máy ghi âm, giọng sẽ nằm ngay tại vạch trắng.');
  const b=el('div','row');b.style.marginTop='10px';
  const c=el('button','','Chép link');c.onclick=async()=>{try{await navigator.clipboard.writeText(LINK);c.textContent='Đã chép'}catch{const i=el('input');i.type='text';i.readOnly=true;i.value=LINK;c.replaceWith(i);i.select()}};
  const l=el('label','btn','Thu bằng máy ghi âm'),f=el('input');f.type='file';f.accept='audio/*';f.setAttribute('capture','');f.hidden=true;f.onchange=()=>{const x=f.files[0];if(x){say('');insert(x)}};l.append(f);b.append(l,c);$('msg').append(b);
}
async function addClip(blob,start,skip,max=1e9){
  const t=await decode(blob),len=Math.min(t.buf.duration-skip,max,dur-start);if(!(len>.2))throw Error('ngắn');
  const id=uid();takes.set(id,t);try{await put('T|'+key+'|'+id,blob)}catch{say('Trình duyệt không lưu tạm được giọng thu. Nhớ xuất trước khi đóng trang.')}
  mark();clear(start,start+len);const c={id:uid(),take:id,start,skip,len,gain:1};S.clips.push(c);if(!S.volSet)S.vol=35;sel={k:'clips',id:c.id};render();
  if(Math.max(...t.peaks)<.02)say('Bản thu gần như không có tiếng. Kiểm tra micro đang chọn trong Chrome.');
}
function clear(a,b){ // chỗ thu đè thì đoạn cũ nhường chỗ
  const out=[];for(const c of S.clips){const e=c.start+c.len;if(e<=a||c.start>=b){out.push(c);continue}
    if(a-c.start>.1)out.push({...c,len:a-c.start});if(e-b>.1)out.push({...c,id:uid(),start:b,skip:c.skip+b-c.start,len:e-b})}S.clips=out}
async function insert(f){if(!f||busy||rec)return;try{await addClip(f,video.currentTime,0)}catch{say('Không đọc được file ghi âm này. Dùng file mp3, m4a hoặc wav.')}}
$('afile').onchange=e=>{insert(e.target.files[0]);e.target.value=''};
async function mix(rate,ch,o,v,vol){
  const c=new OfflineAudioContext(ch,Math.max(1,Math.ceil(dur*rate)),rate),add=(b,at,off,len,g)=>{const s=c.createBufferSource(),n=c.createGain();s.buffer=b;n.gain.value=g;s.connect(n).connect(c.destination);s.start(at,off,len)};
  if(o&&orig)add(orig,0,0,dur,vol);if(v)for(const k of S.clips)add(takes.get(k.take).buf,k.start,k.skip,k.len,k.gain);return c.startRendering()}

/* ---------- cắt, xóa ---------- */
const picked=()=>sel&&S[sel.k].find(x=>x.id===sel.id);
$('cut').onclick=()=>{
  if(busy||rec)return;const t=video.currentTime,p=picked();
  if(p&&sel.k==='subs'&&t>p.a+.1&&t<p.b-.1){const w=p.vi.split(' '),n=clamp(Math.round(w.length*(t-p.a)/(p.b-p.a)),1,w.length-1);if(w.length<2)return say('Câu chỉ có một chữ, không cắt được.');mark();const q={...p,id:uid(),a:t,vi:w.slice(n).join(' '),en:''};p.vi=w.slice(0,n).join(' ');p.b=t;S.subs.push(q);return render()}
  const c=S.clips.find(c=>t>c.start+.05&&t<c.start+c.len-.05);if(!c)return say('Đưa vạch trắng tới giữa đoạn giọng cần cắt rồi bấm Cắt.');
  mark();const d=t-c.start,q={...c,id:uid(),start:t,skip:c.skip+d,len:c.len-d};c.len=d;S.clips.push(q);sel={k:'clips',id:q.id};say('');render();replay()};
$('del').onclick=()=>{if(busy||rec)return;if(!picked())return say('Bấm chọn một đoạn trên timeline rồi bấm Xóa.');mark();S[sel.k]=S[sel.k].filter(x=>x.id!==sel.id);sel=null;say('');render();replay()};
addEventListener('keydown',e=>{if($('work').hidden||/INPUT|TEXTAREA/.test(e.target.tagName)&&!/range|checkbox/.test(e.target.type))return;
  const z=(e.ctrlKey||e.metaKey)&&e.key.toLowerCase();
  if(e.code==='Space'){if(/BUTTON|SUMMARY/.test(e.target.tagName))e.target.blur();e.preventDefault();toggle()}
  else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();$('del').click()}
  else if(z==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}else if(z==='y'){e.preventDefault();$('redo').click()}});
addEventListener('keyup',e=>{if(e.code==='Space'&&e.target.tagName==='BUTTON')e.preventDefault()});

/* ---------- phụ đề tự động ---------- */
function findRuns(x){
  const H=160,n=Math.floor(x.length/H),d=new Float32Array(n);for(let i=0;i<n;i++){let e=0;for(let j=i*H;j<(i+1)*H;j++)e+=x[j]*x[j];d[i]=10*Math.log10(e/H+1e-10)}
  const sm=d.map((_,i)=>{const p=d.subarray(Math.max(0,i-2),i+3);let s=0;for(const v of p)s+=v;return s/p.length}),so=[...sm].filter(v=>v>-90).sort((a,b)=>a-b),lo=so[Math.floor(so.length*.1)],hi=so[Math.floor(so.length*.95)];
  if(!(hi>-55))return[];const thr=Math.max(hi-32,Math.min(lo+8,hi-12)),runs=[],out=[];
  for(let i=0;i<n;i++)if(sm[i]>thr){const t=i/100,l=runs.at(-1);if(l&&t-l[1]<.3)l[1]=t+.01;else runs.push([t,t+.01])}
  for(let[a,b]of runs){if(b-a<=.12)continue;while(b-a>15){let m=0,v=1e9;for(let i=Math.floor((a+8)*100);i<(a+15)*100&&i<n;i++)if(sm[i]<v){v=sm[i];m=i}out.push([a,m/100]);a=m/100}out.push([a,b])}
  return out}
function group(runs){const g=[];for(const r of runs){const l=g.at(-1),gap=l&&r[0]-l.at(-1)[1];if(l&&r[1]-l[0][0]<=15&&(gap<.6||l.at(-1)[1]-l[0][0]<1&&gap<1.2))l.push(r);else g.push([r])}return g}
function clean(t){
  t=t.normalize('NFC').replace(/\s+/g,' ').trim().replace(/[.,]+$/,'');
  if(/(đăng ký|subscribe).{0,30}(kênh|channel)|ghiền mì gõ|cảm ơn (các bạn|quý vị) đã (theo dõi|xem)/i.test(t)&&t.length<90)return'';
  t=t.replace(/((?:\S+ ){0,5}\S+)(?: \1){3,}/g,'$1');
  for(const l of $('dict').value.split('\n')){const[a,b]=l.split('=').map(s=>s?.trim().normalize('NFC'));if(a&&b!=null)t=t.replace(new RegExp('(?<![\\p{L}\\p{N}])'+a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','giu'),()=>b)}
  return t}
function toLines(text,runs){const w=text.split(' ').filter(Boolean),tot=runs.reduce((s,r)=>s+r[1]-r[0],0),res=[];let acc=0,i0=0;
  runs.forEach((r,k)=>{acc+=r[1]-r[0];const i1=k===runs.length-1?w.length:Math.round(w.length*acc/tot),ws=w.slice(i0,i1);i0=i1;if(!ws.length)return;const parts=Math.ceil(ws.join(' ').length/34),d=(r[1]-r[0])/ws.length;let a=0;
    for(let p=1;p<=parts;p++){const b=Math.round(ws.length*p/parts);if(b>a)res.push({id:uid(),a:r[0]+a*d,b:r[0]+b*d,vi:ws.slice(a,b).join(' '),en:''});a=b}});return res}
function tidy(){S.subs.sort((a,b)=>a.a-b.a);S.subs.forEach((s,i)=>{const n=S.subs[i+1];s.b=Math.min(dur,Math.max(s.b,s.a+.3));if(n&&s.b>n.a)s.b=Math.max(s.a+.05,n.a)})}
let worker=null;
async function loadModel(){
  const files={};let got=0,abort=new AbortController();$('cancel').onclick=()=>abort.abort();
  const one=async(n,js)=>{
    const c=await get('M1|'+n);if(c){got+=c.byteLength;progress('Đang nạp bộ nghe',got/MSIZE);return c}
    for(let i=0;;i++){const g0=got;try{const r=await fetch('m/'+n+(js?'.json':'.bin'),{signal:abort.signal});if(!r.ok)throw Error('tải '+r.status);const rd=r.body.getReader(),ps=[];
      for(;;){const{done,value}=await rd.read();if(done)break;ps.push(value);got+=value.length;progress(`Đang tải bộ nghe, chỉ lần đầu: ${(got/1e6).toFixed(0)} / ${(MSIZE/1e6).toFixed(0)} MB`,got/MSIZE)}
      const b=await new Blob(ps).arrayBuffer();put('M1|'+n,b).catch(()=>{});return b}catch(e){got=g0;if(abort.signal.aborted)throw Error('dừng');if(i>=3)throw Error('Mất kết nối khi tải bộ nghe. Kiểm tra mạng rồi bấm lại.');await wait(1500*(i+1))}}};
  for(const[name,parts]of MODEL){const bs=[];for(const p of parts)bs.push(await one(p));let b=new Blob(bs);if(name==='ort.wasm')b=await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).blob();files[name]=await b.arrayBuffer()}
  for(const j of MJSON)files[j+'.json']=await one(j,true);
  progress('Đang khởi động bộ nghe',1);const src=await(await fetch('nghe.js')).text();
  worker=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));await ask({type:'nap',files},Object.values(files));
}
const ask=(msg,tr,on)=>new Promise((ok,no)=>{const kill=e=>{worker?.terminate();worker=null;no(e)};
  worker.onmessage=({data:d})=>{if(d.type==='chu')on(d);else if(d.type==='loi')kill(Error(d.text));else ok()};worker.onerror=e=>kill(Error(e.message||'bộ nghe không chạy được'));$('cancel').onclick=()=>kill(Error('dừng'));worker.postMessage(msg,tr)});
async function job(f){if(busy||rec)return;busy='làm';say('');video.pause();lock();try{await f()}catch(e){if(e.message==='dừng')say('Đã dừng.',true);else{console.error(e);say('Chưa xong: '+(e.message||e))}}busy='';progress(null);$('cancel').onclick=null;render()}
$('auto').onclick=()=>job(async()=>{
  const v=S.clips.length>0;if(!v&&!orig)return say('Chưa có giọng. Bấm Thu giọng trước, rồi tạo phụ đề.');
  progress('Đang chuẩn bị',0);const x=(await mix(16000,1,!v,v,1)).getChannelData(0),gs=group(findRuns(x));if(!gs.length)return say('Không nghe thấy tiếng nói.');
  if(!worker)await loadModel();
  const chunks=gs.map(g=>x.slice(Math.max(0,(g[0][0]-.15)*16000|0),(g.at(-1)[1]+.2)*16000|0));progress('Đang nghe, câu đầu hơi lâu',0);
  const old=S.subs,fresh=[];mark();const back=()=>{S.subs=old;undo.pop()};
  try{await ask({type:'nghe',chunks},chunks.map(c=>c.buffer),d=>{fresh.push(...toLines(clean(d.text),gs[d.i]));S.subs=[...fresh];tidy();render();progress(`Đang nghe đoạn ${d.i+1}/${d.n}`,(d.i+1)/d.n)})}catch(e){if(!fresh.length)back();throw e}
  if(!fresh.length){back();return say('Có âm thanh nhưng không nghe ra lời nói.')}
  say(`Xong ${S.subs.length} câu. Xem lại tên thiết bị và số.`,true)});
function fix(sample){job(async()=>{
  if(!S.subs.length)return say('Chưa có phụ đề.');progress('Claude đang soát chữ',.4);const c=new AbortController();$('cancel').onclick=()=>c.abort();
  const list=S.subs.map(s=>({id:s.id,vi:s.vi}));let r;
  try{r=await sample.json('Đây là phụ đề do máy nghe từ video kỹ thuật phòng cháy chữa cháy (PCCC) tại Việt Nam. Với từng câu: sửa chính tả, tên thiết bị, thuật ngữ, số và mã (ví dụ "đi ai chín ba không một" thành "DI-9301"), giữ nguyên lời nói, không thêm dấu chấm cuối; thêm bản dịch tiếng Anh ngắn, đúng nghĩa kỹ thuật vào "en". Không chắc thì giữ nguyên. Không gộp, không bỏ câu nào. Chỉ trả về JSON là mảng [{"id","vi","en"}].\n\n'+JSON.stringify(list),{signal:c.signal,cache:false})}
  catch(e){if(c.signal.aborted)throw Error('dừng');throw Error('Claude chưa soát được ('+(e.message||e.code)+'). Có thể nhắn Claude trong khung chat.')}
  const m=new Map((Array.isArray(r)?r:[]).map(o=>[o?.id,o]));let n=0;mark();for(const s of S.subs){const o=m.get(s.id);if(!o)continue;if(typeof o.vi==='string'&&o.vi.trim()){if(o.vi.trim()!==s.vi)n++;s.vi=o.vi.trim()}if(typeof o.en==='string')s.en=o.en.trim()}
  say(`Đã soát ${m.size}/${S.subs.length} câu, sửa ${n} câu. Không ưng thì bấm Hoàn tác.`,true)})}
try{$('dict').value=localStorage.getItem('dict')??DICT}catch{$('dict').value=DICT}
$('dict').oninput=()=>{try{localStorage.setItem('dict',$('dict').value)}catch{}};

/* ---------- vẽ giao diện ---------- */
function lock(){const b=!!busy||!!rec;for(const i of['auto','fix','export','show','cut','del','add','addT'])$(i).disabled=b||!file;$('undo').disabled=b||!undo.length;$('redo').disabled=b||!redo.length;$('rec').disabled=!!busy||!file;$('rec').textContent=rec?'Dừng thu':'Thu giọng';for(const l of document.querySelectorAll('label.btn'))l.classList.toggle('off',b);$('panel').inert=b}
function input(o,k,ph,cls,after){const i=el('input',cls);i.type='text';i.value=o[k]||'';i.placeholder=ph;i.setAttribute('aria-label',ph);let m=false;i.onfocus=()=>{m=false};i.oninput=()=>{if(!m){mark();lock();m=true}o[k]=i.value;after?.();save()};return i}
function pick(k,id,go){sel={k,id};const p=picked();if(go&&p){const a=p.a??p.start,b=p.b??p.start+p.len;if(video.currentTime<a||video.currentTime>=b)seek(a+.02)}paintSel()}
function paintSel(){document.querySelectorAll('[data-id]').forEach(e=>e.classList.toggle('sel',e.dataset.id===sel?.id));const c=sel?.k==='clips'&&picked();$('gainR').hidden=!c;if(c){$('gain').value=c.gain*100;$('gainT').textContent=Math.round(c.gain*100)+'%'}}
function render(){
  S.subs.sort((a,b)=>a.a-b.a);S.clips.sort((a,b)=>a.start-b.start);if(sel&&!picked())sel=null;
  $('en').checked=S.en;$('vol').value=S.vol;$('volT').textContent=S.vol+'%';video.volume=S.vol/100;$('volR').hidden=!orig;
  $('list').replaceChildren(...S.subs.map(s=>{const d=el('div','item');d.dataset.id=s.id;const t=el('button','t',fmt(s.a));t.onclick=()=>{pick('subs',s.id);seek(s.a+.02)};
    const v=input(s,'vi','Tiếng Việt','',()=>{const b=$('ls').querySelector(`[data-id="${s.id}"] span`);if(b)b.textContent=s.vi});v.addEventListener('focus',()=>pick('subs',s.id,video.paused));d.append(t,v);if(S.en)d.append(input(s,'en','Tiếng Anh','en'));return d}));
  if(!S.subs.length)$('list').append(el('p','note','Chưa có câu nào. Thu giọng xong thì bấm Tạo tự động.'));
  $('tlist').replaceChildren(...S.titles.map(t=>{const d=el('div','item');d.dataset.id=t.id;const b=el('button','t',fmt(t.a));b.onclick=()=>{pick('titles',t.id);seek(t.a+.02)};
    const f=el('div','fields');f.append(input(t,'l1','Tên thiết bị, nội dung chính','',()=>{const b=$('lt').querySelector(`[data-id="${t.id}"] span`);if(b)b.textContent=t.l1}),input(t,'l2','Câu hỏi, dòng phụ'),input(t,'l3','Tiếng Anh','en'));f.querySelectorAll('input').forEach(i=>i.addEventListener('focus',()=>pick('titles',t.id)));
    const l=el('label'),c=el('input');c.type='checkbox';c.checked=!!t.sig;c.onchange=()=>{mark();t.sig=c.checked;render()};l.append(c,' Kèm @haidangfire');f.append(l);d.append(b,f);return d}));
  if(!S.titles.length)$('tlist').append(el('p','note','Tự thêm, hoặc nhắn Claude trong khung chat viết tiêu đề.'));
  $('hint').textContent=S.clips.length?'Kéo để dời, kéo hai mép để cắt ngắn. Thu đè lên chỗ sai thì giọng cũ tại đó tự nhường chỗ.':'Đưa vạch trắng tới chỗ cần nói rồi bấm Thu giọng.';
  timeline();paintSel();lock();if(key)save();
}
function timeline(){
  const W=Math.ceil(dur*px);$('track').style.width=W+'px';
  const stp=[.5,1,2,5,10,30,60].find(s=>s*px>=64)||60,r=[];for(let t=0;t<dur;t+=stp){const s=el('span','',stp<1?fmt(t):`${t/60|0}:${String(t%60).padStart(2,'0')}`);s.style.left=t*px+'px';r.push(s)}$('ruler').replaceChildren(...r);
  const lane=(id,k,A,B)=>$(id).replaceChildren(...S[k].map(o=>{
    const d=el('div','b');d.dataset.id=o.id;const p=()=>{d.style.left=A(o)*px+'px';d.style.width=Math.max(8,(B(o)-A(o))*px-1)+'px'};p();
    if(k==='clips'){const c=el('canvas');d.append(c);wave(c,takes.get(o.take).peaks,o.skip,o.len)}else d.append(el('span','',k==='subs'?o.vi:o.l1||'Tiêu đề'));
    d.append(el('i'),el('i'));
    d.onpointerdown=e=>{if(busy||rec)return;pick(k,o.id);const h=[...d.querySelectorAll('i')].indexOf(e.target),a0=A(o),b0=B(o),sk=o.skip,i=S[k].indexOf(o),lo=k==='titles'?0:i?B(S[k][i-1]):0,hi=k==='titles'||!S[k][i+1]?dur:A(S[k][i+1]);
      drag(d,e,dt=>{let a=a0,b=b0;
        if(h===0)a=clamp(a0+dt,k==='clips'?Math.max(lo,a0-sk):lo,b0-.15);else if(h===1)b=clamp(b0+dt,a0+.15,k==='clips'?Math.min(hi,a0+takes.get(o.take).buf.duration-sk):hi);
        else if(k==='clips'){a=clamp(a0+dt,0,Math.max(0,dur-.2));b=a+b0-a0}else{const q=clamp(dt,lo-a0,Math.max(lo-a0,hi-b0));a=a0+q;b=b0+q}
        if(k==='clips'){o.start=a;o.len=b-a;if(h===0)o.skip=sk+a-a0}else{o.a=a;o.b=b}p()},
        ()=>{if(k==='clips'){const a=o.start,b=a+o.len;S.clips=S.clips.filter(c=>c!==o);clear(a,b);S.clips.push(o)}render();replay()},()=>{if(k!=='clips')pick(k,o.id,true)})};
    return d}));
  lane('lt','titles',o=>o.a,o=>o.b);lane('ls','subs',o=>o.a,o=>o.b);lane('lv','clips',o=>o.start,o=>o.start+o.len);
  const c=$('lo');c.style.width=W+'px';c.hidden=!orig;$('track').style.height=(orig?190:162)+'px';if(orig){origPeaks(orig);wave(c,orig.peaks,0,dur,'#8c8078')}
}
function origPeaks(b){if(b.peaks)return;const x=b.getChannelData(0),n=Math.ceil(b.duration*50),p=new Float32Array(n),k=x.length/n;for(let i=0;i<n;i++){let m=0;for(let j=i*k|0;j<(i+1)*k;j+=8)m=Math.max(m,Math.abs(x[j]));p[i]=m}b.peaks=p}
function wave(c,p,skip,len,col='#5e2c0c'){const w=Math.min(8000,Math.max(8,len*px|0)),h=48;c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle=col;for(let i=0;i<w;i++){const v=p[Math.floor((skip+len*i/w)*50)]||0,y=Math.max(1,Math.min(1,v*1.4)*h*.9);g.fillRect(i,(h-y)/2,1,y)}}
function drag(d,e,move,done,click){e.preventDefault();d.setPointerCapture(e.pointerId);const x=e.clientX;let on=false;
  d.onpointermove=v=>{if(!on&&Math.abs(v.clientX-x)<4)return;if(!on){on=true;mark()}move((v.clientX-x)/px)};
  d.onpointerup=d.onpointercancel=()=>{d.onpointermove=d.onpointerup=d.onpointercancel=null;on?done():click()}}
$('ruler').onpointerdown=e=>{if(rec||busy)return;const r=$('ruler'),go=v=>seek((v.clientX-$('track').getBoundingClientRect().left)/px);r.setPointerCapture(e.pointerId);go(e);r.onpointermove=go;r.onpointerup=r.onpointercancel=()=>r.onpointermove=null};
for(const i of['lt','ls','lv','lo'])$(i).addEventListener('click',e=>{if(e.target===$(i)){sel=null;paintSel();seek((e.clientX-$('track').getBoundingClientRect().left)/px)}});
$('zoom').oninput=()=>{const t=video.currentTime,b=$('tl'),o=t*px-b.scrollLeft;px=+$('zoom').value;timeline();paintSel();b.scrollLeft=t*px-o};
$('en').onchange=()=>{mark();S.en=$('en').checked;render()};
$('vol').onpointerdown=$('gain').onpointerdown=()=>mark();
$('vol').oninput=()=>{S.vol=+$('vol').value;S.volSet=true;$('volT').textContent=S.vol+'%';video.volume=S.vol/100;save()};
$('gain').oninput=()=>{const c=picked();if(c){c.gain=$('gain').value/100;$('gainT').textContent=$('gain').value+'%';save()}};$('gain').onchange=replay;
$('add').onclick=()=>{const a=video.currentTime,n=S.subs.find(s=>s.a>a),b=Math.min(a+2,n?n.a:dur);if(b-a<.2||S.subs.some(s=>a>=s.a&&a<s.b))return say('Chỗ này đã có câu khác. Dời vạch trắng tới khoảng trống.');say('');mark();const s={id:uid(),a,b,vi:'',en:''};S.subs.push(s);sel={k:'subs',id:s.id};render();$('list').querySelector(`[data-id="${s.id}"] input`).focus()};
$('addT').onclick=()=>{mark();const t={id:uid(),a:0,b:dur,l1:'',l2:'',l3:'',sig:true,x:TIT.x,y:TIT.y};S.titles.push(t);sel={k:'titles',id:t.id};render();$('tlist').querySelector(`[data-id="${t.id}"] input`).focus()};

/* ---------- chữ trên hình ---------- */
const fonts=()=>Promise.all(['400 40px Inter','500 40px Inter','italic 400 40px Inter','600 40px Lora'].map(f=>document.fonts.load(f,'Tiếng Việt ắộữđ'))).catch(()=>{});
function draw(g,W,H,t){
  const k=Math.min(W,H)/1080,bx=[],fit=(f,s,tx,m)=>{let n=s*k;g.font=f(n);const w=g.measureText(tx).width;if(w>m){n*=m/w;g.font=f(n)}return n};
  const shade=()=>{g.shadowColor='rgba(0,0,0,.75)';g.shadowBlur=5*k;g.shadowOffsetY=2*k;g.textBaseline='alphabetic'};
  for(const o of S.titles){if(t<o.a||t>=o.b)continue;const x=(o.x??TIT.x)*W,y=(o.y??TIT.y)*H;let yy=y,mw=0;g.save();shade();g.textAlign='left';
    for(const[tx,f,s,c]of[[o.l1,n=>`600 ${n}px Lora, serif`,66,'#fff'],[o.l2,n=>`400 ${n}px Inter, sans-serif`,40,'#fff'],[o.l3,n=>`italic 400 ${n}px Inter, sans-serif`,33,'rgb(236,150,120)'],[o.sig?'@haidangfire':'',n=>`500 ${n}px Inter, sans-serif`,28.5,'#fff']]){
      if(!tx?.trim())continue;const n=fit(f,s,tx,Math.max(200*k,W-x-45*k));yy+=n*1.12;g.fillStyle=c;g.fillText(tx,x,yy);mw=Math.max(mw,g.measureText(tx).width);yy+=n*.26}
    g.restore();if(mw)bx.push({k:'titles',o,x,y,w:mw,h:yy-y})}
  const s=S.subs.find(s=>t>=s.a&&t<s.b);
  if(s){const X=(s.x??S.x)*W,Y=(s.y??S.y)*H-SUB.h*k;let top=Y,L=W,R=0,bot=Y;
    for(const tx of[s.vi,S.en?s.en:'']){if(!tx?.trim())continue;const n=fit(n=>`400 ${n}px Inter, sans-serif`,SUB.font,tx,(SUB.maxW-2*SUB.pad)*k),w=g.measureText(tx).width+2*SUB.pad*k,cx=clamp(X,w/2,Math.max(w/2,W-w/2));
      g.fillStyle=SUB.bg;g.beginPath();g.roundRect(cx-w/2,top,w,SUB.h*k,SUB.r*k);g.fill();g.save();shade();g.fillStyle='#fff';g.textAlign='center';g.fillText(tx,cx,top+SUB.h*k/2+n*.36);g.restore();
      L=Math.min(L,cx-w/2);R=Math.max(R,cx+w/2);bot=top+SUB.h*k;top=bot+SUB.gap*k}
    if(R>L)bx.push({k:'subs',o:s,x:L,y:Y,w:R-L,h:bot-Y})}
  return bx}
const outSize=(w,h)=>{const k=1080/Math.min(w,h);return[2*Math.round(w*k/2),2*Math.round(h*k/2)]};
const over=$('over'),at=e=>{const r=over.getBoundingClientRect();return[(e.clientX-r.left)*over.width/r.width,(e.clientY-r.top)*over.height/r.height]};
const hit=e=>{const[x,y]=at(e);return[...boxes].reverse().find(b=>x>=b.x-20&&x<=b.x+b.w+20&&y>=b.y-20&&y<=b.y+b.h+20)};
over.onpointermove=e=>{over.style.cursor=hit(e)?'move':'default'};
over.onpointerdown=e=>{
  if(rec)return;const b=!busy&&hit(e);if(!b)return toggle();
  e.preventDefault();over.setPointerCapture(e.pointerId);video.pause();pick(b.k,b.o.id);const[x0,y0]=at(e),o=b.o,W=over.width,H=over.height,sub=b.k==='subs',ox=sub?o.x??S.x:o.x??TIT.x,oy=sub?o.y??S.y:o.y??TIT.y,keep=over.onpointermove;let on=false;
  over.onpointermove=v=>{const[x,y]=at(v);if(!on&&Math.hypot(x-x0,y-y0)<8)return;if(!on){on=true;mark()}
    let nx=ox+(x-x0)/W,ny=oy+(y-y0)/H;if(sub){if(Math.abs(nx-.5)<.02)nx=.5;nx=clamp(nx,.05,.95);ny=clamp(ny,.05,.99);if($('all').checked){S.x=nx;S.y=ny;for(const s of S.subs){delete s.x;delete s.y}}else{o.x=nx;o.y=ny}}else{o.x=clamp(nx,0,.9);o.y=clamp(ny,0,.95)}};
  over.onpointerup=over.onpointercancel=()=>{over.onpointermove=keep;over.onpointerup=over.onpointercancel=null;if(on){lock();save()}}};
let last;
function tick(){
  requestAnimationFrame(tick);if(!file||!video.videoWidth)return;const[W,H]=outSize(video.videoWidth,video.videoHeight),t=video.currentTime;if(over.width!==W||over.height!==H){over.width=W;over.height=H}
  const g=over.getContext('2d');g.clearRect(0,0,W,H);boxes=draw(g,W,H,t);
  if(!busy&&sel)for(const b of boxes)if(b.o.id===sel.id){g.strokeStyle='#fff';g.lineWidth=3;g.setLineDash([10,8]);g.strokeRect(b.x-10,b.y-10,b.w+20,b.h+20);g.setLineDash([])}
  $('time').textContent=`${fmt(t)} / ${fmt(dur)}`;$('head').style.left=t*px+'px';
  if(rec?.mr){let r=$('rec1');if(!r){r=el('div');r.id='rec1';$('lv').append(r)}r.style.left=rec.start*px+'px';r.style.width=Math.max(0,t-rec.start)*px+'px'}
  if(!video.paused){const b=$('tl'),x=t*px;if(x<b.scrollLeft||x>b.scrollLeft+b.clientWidth*.85)b.scrollLeft=x-b.clientWidth*.15}
  const id=S.subs.find(s=>t>=s.a&&t<s.b)?.id;if(id!==last){last=id;if(id&&!video.paused){const i=$('list').querySelector(`[data-id="${id}"]`),p=$('panel');if(i&&p.scrollHeight>p.clientHeight&&getComputedStyle(p).maxHeight!=='none')p.scrollTop+=i.getBoundingClientRect().top-p.getBoundingClientRect().top-90}}
}
tick();fonts();

/* ---------- xuất ---------- */
async function saveFile(blob,name){
  const d=await window.claude?.use?.('downloads');if(!d)throw Error('ở đây không lưu file được, mở trang bằng Chrome trên máy tính');
  try{await d.save({filename:name,data:blob});return true}catch(e){if(e.code==='declined'||e.code==='rate_limited')return false;throw e}}
$('export').onclick=()=>job(async()=>{
  progress('Đang chuẩn bị xuất',0);let stop=false;$('cancel').onclick=()=>stop=true;const M=await lib();await fonts();
  const input=new M.Input({source:new M.BlobSource(file),formats:M.ALL_FORMATS});let out,blob,codec,W,H;
  try{
    const vt=await input.getPrimaryVideoTrack();if(!vt||!(await vt.canDecode()))throw Error('trình duyệt không giải mã được video này. Dùng Chrome mới nhất hoặc quay ở định dạng H.264.');
    [W,H]=outSize(await vt.getDisplayWidth(),await vt.getDisplayHeight());const bitrate=Math.round(clamp(95e6*8/dur-2e5,3e6,12e6));
    codec=await M.getFirstEncodableVideoCodec(['avc','hevc','vp9','av1'],{width:W,height:H,bitrate});if(!codec)throw Error('trình duyệt không xuất được video. Dùng Chrome mới nhất.');
    out=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target:new M.BufferTarget()});
    const cv=new OffscreenCanvas(W,H),g=cv.getContext('2d',{alpha:false}),vs=new M.CanvasSource(cv,{codec,bitrate,keyFrameInterval:2});out.addVideoTrack(vs,{frameRate:30});let as=null;
    if(orig||S.clips.length){
      if(!(await M.canEncodeAudio('aac',{numberOfChannels:2,sampleRate:RATE,bitrate:192000}))&&!globalThis.MediabunnyAacEncoder){globalThis.Mediabunny??=M;await new Promise((ok,no)=>{const s=document.createElement('script');s.src=AAC;s.onload=ok;s.onerror=()=>no(Error('mất kết nối mạng'));document.head.append(s)});MediabunnyAacEncoder.registerAacEncoder()}
      as=new M.AudioBufferSource({codec:'aac',bitrate:192000});out.addAudioTrack(as)}
    await out.start();const au=as&&await mix(RATE,2,true,true,S.vol/100);let ai=0,prev=-1;
    const feed=async t=>{while(au&&ai<au.length&&ai/RATE<t){const n=Math.min(RATE,au.length-ai),b=new AudioBuffer({length:n,numberOfChannels:2,sampleRate:RATE});for(let c=0;c<2;c++){const d=au.getChannelData(c).slice(ai,ai+n);for(let i=0;i<n;i++)d[i]=clamp(d[i],-1,1);b.copyToChannel(d,c)}await as.add(b);ai+=n}};
    for await(const s of new M.VideoSampleSink(vt).samples()){const t=Math.max(0,s.timestamp);if(stop){s.close();throw Error('dừng')}if(prev>=0&&t-prev<.025){s.close();continue}prev=t;s.draw(g,0,0,W,H);const d=Math.max(s.duration||0,1/30);s.close();draw(g,W,H,t);await vs.add(t,d);await feed(t+1);progress(`Đang xuất ${Math.min(99,Math.round(t/dur*100))}%`,t/dur)}
    vs.close();await feed(1e9);as?.close();await out.finalize();blob=new Blob([out.target.buffer],{type:'video/mp4'});
  }catch(e){try{await out?.cancel()}catch{}throw e}finally{input.dispose()}
  const name=file.name.replace(/\.[^.]+$/,'')+'-xong.mp4',info=`${W}×${H}, ${(blob.size/1e6).toFixed(1)} MB.`+(codec==='avc'?'':` Máy này không có H.264 nên dùng ${codec}, TikTok có thể không nhận.`);
  progress('Bấm đồng ý để lưu file',1);
  const done=await saveFile(blob,name);say(done?'Đã xuất '+info:'Video đã xong, chưa lưu. ',true);
  if(!done){const b=el('button','main','Lưu video');b.onclick=async()=>{try{if(await saveFile(blob,name))say('Đã xuất '+info,true)}catch(e){say('Chưa lưu được: '+(e.message||e.code))}};$('msg').append(b)}
});
addEventListener('beforeunload',e=>{if(busy||rec)e.preventDefault()});
addEventListener('pagehide',()=>{flush()});
get('last').then(f=>{if(f&&!file)open(f,true)});
lock();
}

{
const MB='https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';
const AAC='https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.66.8/dist/bundles/mediabunny-aac-encoder.min.js';
const RATE=48000,$=id=>document.getElementById(id),video=$('video'),over=$('over');
// Kiểu chữ của kênh, tính trên khung có cạnh ngắn 1080
// Cỡ chữ tính theo số như CapCut, 1 cỡ = 5 điểm ảnh; tối đa WORDS chữ một hàng
const SUB={f:n=>`600 ${n}px "Hanken Grotesk", Inter, sans-serif`,unit:5.2,size:11,r:14,gap:10,pad:22,maxW:940,bg:'rgba(30,30,30,.25)',x:.5,y:2056/2560},EN=.7,enF=n=>`500 ${n}px Inter, sans-serif`,WORDS=8; // tiếng Anh = 70% cỡ tiếng Việt, luôn 1 hàng
const TIT={x:45/1080,y:202/1920};
const LINK='https://claude.ai/artifact/LAaUbk2obggSSRfzLc8sgv';
const DICT='cổ khóa = ổ khóa\nmodun = module\nmô đun = module\nmô-đun = module\nkẹt mạng = cạc mạng\nhojiki = Hochiki\nhô chi ki = Hochiki\nlatitu = Latitude';
const WORD='Hochiki, Hochiki Latitude, GST, Horing, Notifier, Nohmi, Cooper, Eaton, VESDA, Siemens, Bosch, Simplex, Edwards, Granit, DI-9301, module, loop, panel, cạc mạng (network card), tủ trung tâm, tủ hiển thị phụ, đầu báo khói, đầu báo nhiệt, đầu báo beam, báo khói kiểu hút (ASD), nút nhấn khẩn, chuông, còi đèn, địa chỉ, base, điện trở cuối đường dây (EOL), nguồn 24V, ắc quy, ổ khóa, reset, silence, disable, enable, program, read address, address, trouble, fault, supervisory, pre-alarm, NAC, relay, input, output, sprinkler, alarm valve, van báo động, flow switch, công tắc dòng chảy, tamper switch, bơm bù (jockey), bơm điện, bơm diesel, tủ bơm, aerosol, FM-200, quạt hút khói, tăng áp cầu thang, van chặn lửa';
const MODEL=[['encoder_model_quantized.onnx',['enc0','enc1','enc2']],['decoder_model_merged_quantized.onnx',['dec0','dec1','dec2','dec3','dec4']],['ort.wasm',['ort']]];
const MJSON=['config','generation_config','preprocessor_config','tokenizer','tokenizer_config'],MSIZE=258e6;

const mySize=()=>{try{return+localStorage.getItem('size')||SUB.size}catch{return SUB.size}};
const empty=()=>({subs:[],titles:[],clips:[],vol:100,volSet:false,en:false,x:SUB.x,y:SUB.y,size:mySize(),bg:false});
let S=empty(),takes=new Map(),undo=[],redo=[],sel=null,file=null,key='',dur=0,orig=null,busy='',rec=null,px=70,ac=null,mb=null,boxes=[],T=0;
const cur=()=>video.paused?T:video.currentTime;
const ctx=()=>ac??=new AudioContext({sampleRate:RATE}),lib=async()=>mb??=await import(MB);
const uid=()=>Math.random().toString(36).slice(2,10),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const fmt=t=>`${Math.floor(t/60)}:${(t%60).toFixed(1).padStart(4,'0')}`;
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const icon=(id,n,label)=>{const b=$(id);b.querySelector('use').setAttribute('href','#i-'+n);if(label)b.setAttribute('aria-label',label)};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let sayT;
function say(t,ok){clearTimeout(sayT);if(ok&&t)sayT=setTimeout(()=>{if(!$('msg').querySelector('button'))say('')},7000);$('msg').hidden=!t;$('msg').textContent=t||'';$('msg').className=ok?'ok':''}
function progress(t,f){$('prog').hidden=t==null;if(t!=null){$('ptext').textContent=t;$('bar').style.width=(f*100||0)+'%'}}

/* ---------- lưu trên máy ---------- */
const idb=new Promise((ok,no)=>{const r=indexedDB.open('ban-dung',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});idb.catch(()=>{});
const store=async(mode,f)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction('p',mode),q=f(t.objectStore('p'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
const put=(k,v)=>store('readwrite',s=>s.put(v,k)),get=k=>store('readonly',s=>s.get(k)).catch(()=>null);
let saveT,warned=false;
function save(remote=true){clearTimeout(saveT);saveT=setTimeout(flush,500);if(remote)push()}
async function flush(){clearTimeout(saveT);if(!key)return;try{await put('S|'+key,structuredClone(S))}catch{if(!warned){warned=true;say('Trình duyệt không cho lưu tạm. Nhớ xuất video trước khi đóng trang.')}}}

/* ---------- nối với Claude trong chat ---------- */
let db=null,doc=null,off=null,rev='',pushT,pushing=false,again=false,assets=null,anh=null,nen=null;
const docId=async k=>[...new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(k)))].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
function push(){clearTimeout(pushT);if(doc)pushT=setTimeout(send,1500)}
async function send(){
  if(!doc)return;if(pushing){again=true;return}pushing=true;
  try{rev=uid();await doc.set({name:file.name,dur,w:video.videoWidth,h:video.videoHeight,by:'trang',rev,at:new Date().toISOString(),anh,nen,mic,S:JSON.parse(JSON.stringify(S))})}
  catch(e){console.warn('chưa lưu lên Claude',e)}
  pushing=false;if(again){again=false;push()}
}
async function link(){
  off?.();off=null;doc=null;anh=nen=null;if(!db)return;
  const k=key,d=db.doc('duan/'+await docId(k));if(k!==key)return;
  let first=true;
  off=d.onSnapshot(s=>{
    const v=s.exists?s.data():null;if(k!==key)return;
    if(first){if(s.metadata?.fromCache&&!v)return;first=false;doc=d;anh=v?.anh||null;nen=v?.nen||null;if(!v||v.by!=='claude'){push();return}}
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
  c.use('sample').then(s=>{ask4=s;$('fix').hidden=$('trs').hidden=!s;$('fix').onclick=()=>job(()=>check(false));$('trs').onclick=()=>job(()=>check(true));$('chatB').hidden=$('chatC').hidden=!s});
})();
$('show').onclick=()=>job(async()=>{
  progress('Đang chụp hình trong video',0);const n=12,vw=video.videoWidth,vh=video.videoHeight,w=270,h=Math.round(w*vh/vw),c=new OffscreenCanvas(w*4,h*3),g=c.getContext('2d');
  await seekWait(T);const[W,H]=outSize(vw,vh),f=new OffscreenCanvas(W,H);f.getContext('2d').drawImage(video,0,0,W,H);
  for(let i=0;i<n;i++){const t=dur*(i+.5)/n;await seekWait(t);const x=i%4*w,y=(i/4|0)*h;g.drawImage(video,x,y,w,h);g.fillStyle='#000a';g.fillRect(x,y,74,28);g.fillStyle='#fff';g.font='20px Inter';g.fillText(fmt(t),x+6,y+21);progress('Đang chụp hình trong video',i/n)}
  await seekWait(T);const up=async(k,q)=>(await assets.upload(await k.convertToBlob({type:'image/jpeg',quality:q}))).id;
  anh=await up(c,.8);nen={id:await up(f,.95),t:T};await send();
  say('Đã gửi 12 hình trong video và khung hình đang dừng (để làm ảnh bìa). Ra khung chat Claude bên ngoài nhắn: làm ảnh bìa.',true);
});
const seekWait=t=>new Promise(r=>{const d=()=>{clearTimeout(z);video.removeEventListener('seeked',d);r()},z=setTimeout(d,3000);video.addEventListener('seeked',d);video.currentTime=t});

/* ---------- hoàn tác ---------- */
function mark(){undo.push(JSON.stringify(S));if(undo.length>100)undo.shift();redo=[]}
function step(a,b){if(busy||rec||!a.length)return;b.push(JSON.stringify(S));S=JSON.parse(a.pop());render();replay()}
$('undo').onclick=()=>step(undo,redo);$('redo').onclick=()=>step(redo,undo);

/* ---------- mở video ---------- */
async function open(f,again){
  if(!f||busy||rec)return;await flush();say('');video.pause();stopVoice();busy='mở';lock();progress('Đang mở video',.1);T=0;
  // chép video vào bộ nhớ của trang: file trong thư viện điện thoại có thể bị khóa giữa chừng, làm mất hình
  if(!again)try{await put('last',f);const c=await get('last');if(c?.size===f.size)f=c}catch{console.warn('không lưu được video')}
  file=f;key=f.name+'|'+f.size;orig=null;film=null;filmImg=null;S=empty();takes=new Map();undo=[];redo=[];sel=null;
  try{
    if(video.src)URL.revokeObjectURL(video.src);video.src=URL.createObjectURL(f);
    await new Promise((ok,no)=>{video.onloadedmetadata=ok;video.onerror=()=>no()});if(!video.videoWidth)throw 0;
  }catch{file=null;key='';busy='';progress(null);$('work').hidden=true;$('drop').hidden=false;lock();if(again){put('last',null).catch(()=>{});return}return say('Trình duyệt không đọc được video này. Dùng Chrome mới nhất. Nếu vẫn lỗi, chỉnh máy quay sang định dạng H.264 (Tương thích nhất).')}
  dur=video.duration;$('drop').hidden=true;$('work').hidden=false;$('show').hidden=!assets;T=0;video.currentTime=.001;video.onerror=recover;
  const s=await get('S|'+key);
  if(s){S={...empty(),...s};const need=new Set(S.clips.map(c=>c.take));
    for(const id of need){const b=await get('T|'+key+'|'+id);if(b)try{takes.set(id,await decode(b))}catch{}}
    S.clips=S.clips.filter(c=>takes.has(c.take))}
  render();
  try{orig=await decodeOrig()}catch(e){console.warn('không đọc được tiếng gốc',e)}
  film=await get('F|'+key);if(!film)try{film=await makeFilm()}catch(e){console.warn('không tạo được dải hình',e)}
  if(film)try{filmImg=await createImageBitmap(film.blob)}catch{filmImg=null}
  busy='';progress(null);render();link();log=await get('C|'+key)||[];paintLog();
}
let film=null,filmImg=null;
async function makeFilm(){ // hình nhỏ cho dải video trên timeline
  const M=await lib(),input=new M.Input({source:new M.BlobSource(file),formats:M.ALL_FORMATS});
  try{const tr=await input.getPrimaryVideoTrack();if(!tr||!(await tr.canDecode()))return null;const n=clamp(Math.ceil(dur),4,40),h=112,w=Math.round(h*video.videoWidth/video.videoHeight),c=new OffscreenCanvas(w*n,h),g=c.getContext('2d'),at=Array.from({length:n},(_,i)=>dur*(i+.5)/n);let i=0;
    for await(const f of new M.CanvasSink(tr,{width:w,height:h,fit:'fill',poolSize:1}).canvasesAtTimestamps(at)){if(f)g.drawImage(f.canvas,i*w,0);i++;progress('Đang tạo dải hình',i/n)}
    const v={blob:await c.convertToBlob({type:'image/jpeg',quality:.7}),n,w,h};put('F|'+key,v).catch(()=>{});return v}finally{input.dispose()}
}
function drawFilm(){const c=$('lf'),W=Math.min(8000,Math.max(8,dur*px|0)),H=56;c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#2b2b2b';g.fillRect(0,0,W,H);
  if(film&&filmImg){const tw=Math.max(6,H*film.w/film.h*W/(dur*px));for(let x=0;x<W;x+=tw)g.drawImage(filmImg,clamp(Math.floor((x+tw/2)/W*film.n),0,film.n-1)*film.w,0,film.w,film.h,x,0,tw-1,H)}
  if(orig){origPeaks(orig);g.fillStyle='#ffffffb0';for(let x=0;x<W;x++){const h=Math.min(1,(orig.peaks[Math.floor(x/W*dur*50)]||0)*1.4)*16;if(h>.5)g.fillRect(x,H-h,1,h)}}}
let recT=0;
function recover(){ // trình duyệt nhả video giữa chừng thì nạp lại tại chỗ
  if(!file||Date.now()-recT<3000)return;recT=Date.now();const u=video.src;video.src=URL.createObjectURL(file);URL.revokeObjectURL(u);video.onloadedmetadata=()=>{seeking=false;ask4seek()}}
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
addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('over');const f=e.dataTransfer.files[0];if(!f)return;if(f.type.startsWith('audio/')&&file)insert(f);else open(f)});

/* ---------- phát thử ---------- */
let playing=[];
function stopVoice(){playing.forEach(s=>{try{s.stop()}catch{}});playing=[]}
function replay(){
  stopVoice();if(video.paused||rec)return;const c=ctx(),t=video.currentTime;c.resume();
  for(const k of S.clips){if(k.start+k.len<=t)continue;const s=c.createBufferSource(),g=c.createGain(),o=Math.max(0,t-k.start);s.buffer=takes.get(k.take).buf;g.gain.value=k.gain;s.connect(g).connect(c.destination);s.start(c.currentTime+Math.max(0,k.start-t),k.skip+o,k.len-o);playing.push(s)}
}
video.onplaying=replay;video.onwaiting=stopVoice;
video.onplay=()=>icon('play','pause','Dừng');video.onpause=()=>{T=clamp(video.currentTime,0,dur);stopVoice();icon('play','phat','Phát');keep()};
// Tua: chỉ gửi lệnh mới khi lệnh trước xong, và giữ hình cũ trong lúc chờ để không bị mất hình
let seeking=false,seekAt=0;const hold=document.createElement('canvas');let held=false;
function keep(){if(video.readyState<2||video.seeking)return;const w=over.width,h=over.height;if(!w)return;if(hold.width!==w||hold.height!==h){hold.width=w;hold.height=h}try{hold.getContext('2d').drawImage(video,0,0,w,h);held=true}catch{}}
function ask4seek(){if(busy||rec||!video.paused)return;if(seeking&&performance.now()-seekAt<1500)return;if(Math.abs(video.currentTime-T)<.015)return;seeking=true;seekAt=performance.now();video.currentTime=Math.min(T,Math.max(0,dur-.02))}
video.onseeked=()=>{seeking=false;if(video.paused){if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(()=>{if(video.paused)keep()});else keep();if(Math.min(T,dur-.02)-video.currentTime>.03||video.currentTime-T>.03)ask4seek()}else replay()};
const toggle=()=>{if(rec)return stopRec();if(busy)return;if(!video.paused)return video.pause();if(T>=dur-.08)T=0;video.currentTime=T;video.play().catch(()=>{})};
$('play').onclick=toggle;
const seek=t=>{if(rec||busy)return;video.pause();T=clamp(t,0,dur);follow();ask4seek()};

/* ---------- thu giọng ---------- */
$('rec').onclick=()=>rec?stopRec():startRec();
async function startRec(){
  if(busy)return;say('');if(!navigator.mediaDevices?.getUserMedia)return noMic({name:'NoApi'});
  video.pause();if(T>=dur-.3)T=0;follow();
  const me=rec={};lock();let st;await flush();
  try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}})}
  catch(e){endRec();return noMic(e)}
  const close=()=>st.getTracks().forEach(t=>t.stop());
  for(let i=3;i;i--){$('count').hidden=false;$('count').textContent=i;await wait(700);if(me.stop){close();return endRec()}}
  await seekWait(T);$('count').hidden=true;$('live').hidden=false;
  const start=T,mr=new MediaRecorder(st),parts=[];let t0=0,t1=0;me.mr=mr;me.start=start;lock();video.muted=true;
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
let lastTake='',mic=null,ask4=null;
async function noMic(e){
  let st='';try{st=await(await window.claude?.use?.('permissions'))?.state?.('microphone')||''}catch{}
  mic={loi:e.name,quyen:String(st),may:navigator.userAgent};push(); // để Claude biết vướng ở đâu
  if(e.name==='NotFoundError'||e.name==='NotReadableError')say(e.name==='NotFoundError'?'Máy chưa có micro. Cắm micro hoặc tai nghe rồi thu lại.':'Micro đang bị ứng dụng khác dùng. Tắt ứng dụng đó rồi thu lại.');
  else say(st==='denied'?'Trang này đã bị từ chối quyền micro. Mở mục Permissions của trang để cho phép lại, hoặc dùng cách dưới đây.':'Chưa dùng được micro ở đây. Nếu vừa bấm Cho phép, đợi trang tải lại rồi bấm thu lần nữa. Nếu đang ở trong app Claude trên điện thoại: chép link, mở app Chrome, dán vào ô địa chỉ. Hoặc thu bằng máy ghi âm, giọng sẽ nằm ngay tại vạch trắng.');
  const b=el('div','row');b.style.marginTop='10px';
  const c=el('button','','Chép link');c.onclick=async()=>{try{await navigator.clipboard.writeText(LINK);c.textContent='Đã chép'}catch{const i=el('input');i.type='text';i.readOnly=true;i.value=LINK;c.replaceWith(i);i.select()}};
  const l=el('label','btn','Thu bằng máy ghi âm'),f=el('input');f.type='file';f.accept='audio/*';f.setAttribute('capture','');f.hidden=true;f.onchange=()=>{const x=f.files[0];if(x){say('');insert(x)}};l.append(f);b.append(l,c);$('msg').append(b);
}
async function addClip(blob,start,skip,max=1e9){
  const t=await decode(blob),len=Math.min(t.buf.duration-skip,max,dur-start);if(!(len>.2))throw Error('ngắn');
  const id=uid();takes.set(id,t);try{await put('T|'+key+'|'+id,blob)}catch{say('Trình duyệt không lưu tạm được giọng thu. Nhớ xuất trước khi đóng trang.')}
  mark();clear(start,start+len);const c={id:uid(),take:id,start,skip,len,gain:1};S.clips.push(c);if(!S.volSet)S.vol=35;lastTake=c.id;render();
  if(Math.max(...t.peaks)<.02)say('Bản thu gần như không có tiếng. Kiểm tra micro đang chọn trong Chrome.');
}
function clear(a,b){ // chỗ thu đè thì đoạn cũ nhường chỗ
  const out=[];for(const c of S.clips){const e=c.start+c.len;if(e<=a||c.start>=b){out.push(c);continue}
    if(a-c.start>.1)out.push({...c,len:a-c.start});if(e-b>.1)out.push({...c,id:uid(),start:b,skip:c.skip+b-c.start,len:e-b})}S.clips=out}
async function insert(f){if(!f||busy||rec)return;try{await addClip(f,cur(),0)}catch{say('Không đọc được file ghi âm này. Dùng file mp3, m4a hoặc wav.')}}
$('afile').onchange=e=>{insert(e.target.files[0]);e.target.value=''};
async function mix(rate,ch,o,v,vol){
  const c=new OfflineAudioContext(ch,Math.max(1,Math.ceil(dur*rate)),rate),add=(b,at,off,len,g)=>{const s=c.createBufferSource(),n=c.createGain();s.buffer=b;n.gain.value=g;s.connect(n).connect(c.destination);s.start(at,off,len)};
  if(o&&orig)add(orig,0,0,dur,vol);if(v)for(const k of S.clips)add(takes.get(k.take).buf,k.start,k.skip,k.len,k.gain);return c.startRendering()}

/* ---------- cắt, xóa ---------- */
const picked=()=>sel&&S[sel.k].find(x=>x.id===sel.id);
$('cut').onclick=()=>{
  if(busy||rec)return;const t=cur(),p=picked();
  if(p&&sel.k==='subs'&&t>p.a+.1&&t<p.b-.1){const w=p.vi.split(' '),n=clamp(Math.round(w.length*(t-p.a)/(p.b-p.a)),1,w.length-1);if(w.length<2)return say('Câu chỉ có một chữ, không cắt được.');mark();const q={...p,id:uid(),a:t,vi:w.slice(n).join(' '),en:''};p.vi=w.slice(0,n).join(' ');p.b=t;S.subs.push(q);return render()}
  const c=S.clips.find(c=>t>c.start+.05&&t<c.start+c.len-.05);if(!c)return say('Đưa vạch trắng tới giữa đoạn giọng cần cắt rồi bấm Cắt.');
  mark();const d=t-c.start,q={...c,id:uid(),start:t,skip:c.skip+d,len:c.len-d};c.len=d;S.clips.push(q);sel={k:'clips',id:q.id};say('');render();replay()};
$('del').onclick=()=>{if(busy||rec)return;if(!picked())return say('Chạm chọn một đoạn trên timeline rồi bấm Xóa.');mark();S[sel.k]=S[sel.k].filter(x=>x.id!==sel.id);sel=null;say('');render();replay()};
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
  runs.forEach((r,k)=>{acc+=r[1]-r[0];const i1=k===runs.length-1?w.length:Math.round(w.length*acc/tot),ws=w.slice(i0,i1);i0=i1;if(!ws.length)return;const parts=Math.ceil(ws.length/WORDS),d=(r[1]-r[0])/ws.length;let a=0;
    for(let p=1;p<=parts;p++){const b=Math.round(ws.length*p/parts);if(b>a)res.push({id:uid(),a:r[0]+a*d,b:r[0]+b*d,vi:ws.slice(a,b).join(' '),en:''});a=b}});
  // nhịp nghỉ ngắn làm vụn câu: gộp lại cho đủ một hàng
  const nw=x=>x.vi.split(' ').length,m=[];for(const x of res){const l=m.at(-1);if(l&&x.a-l.b<1&&nw(l)+nw(x)<=WORDS){l.vi+=' '+x.vi;l.b=x.b}else m.push(x)}return m}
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
  if(ask4)return check(S.en,true);
  say(`Xong ${S.subs.length} câu. Xem lại tên thiết bị và số.`,true)});
async function frames(){ // 4 hình rõ trong video để Claude hiểu đang nói về thiết bị nào
  const vw=video.videoWidth,vh=video.videoHeight,k=Math.min(1,900/Math.max(vw,vh)),w=Math.round(vw*k),h=Math.round(vh*k),c=new OffscreenCanvas(w*2,h*2),g=c.getContext('2d');
  for(let i=0;i<4;i++){await seekWait(dur*[.06,.35,.6,.88][i]);g.drawImage(video,i%2*w,(i>>1)*h,w,h)}
  await seekWait(T);return c.convertToBlob({type:'image/jpeg',quality:.85})}
const bare=w=>w.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function retime(lines){ // khớp câu Claude ngắt lại với mốc giây của lời máy nghe; null nếu lệch quá nhiều
  const o=S.subs.flatMap(s=>{const w=s.vi.split(/\s+/).filter(bare),d=(s.b-s.a)/w.length;return w.map((x,i)=>({w:bare(x),a:s.a+i*d,b:s.a+(i+1)*d}))}),n=lines.flatMap((l,k)=>l.vi.split(/\s+/).filter(bare).map(x=>({w:bare(x),k})));
  const N=o.length,M=n.length;if(!N||!M||N*M>4e6)return null;const D=Array.from({length:N+1},()=>new Uint16Array(M+1));for(let i=N-1;i>=0;i--)for(let j=M-1;j>=0;j--)D[i][j]=o[i].w===n[j].w?D[i+1][j+1]+1:Math.max(D[i+1][j],D[i][j+1]);
  if(D[0][0]<Math.max(N,M)*.5)return null;
  let i=0,j=0;const fill=(i1,j1)=>{const c=j1-j,q=i1-i;for(let z=0;z<c;z++){const p=t=>{const e=i+q*t/c,f=Math.min(N-1,Math.floor(e));return q?(e>=N?o[N-1].b:o[f].a+(o[f].b-o[f].a)*(e-f)):i<N?o[i].a:o[N-1].b};n[j+z].a=p(z);n[j+z].b=Math.max(p(z),q&&z===c-1?o[i1-1].b:p(z+1))}};
  while(i<N||j<M){let x=i,y=j;while(x<N&&y<M&&o[x].w!==n[y].w)D[x+1][y]>=D[x][y+1]?x++:y++;if(x>=N||y>=M){x=N;y=M}fill(x,y);i=x;j=y;while(i<N&&j<M&&o[i].w===n[j].w){n[j].a=o[i].a;n[j].b=o[i].b;i++;j++}}
  const out=lines.map((l,k)=>{const w=n.filter(x=>x.k===k);return{id:uid(),a:w[0].a,b:w.at(-1).b,vi:l.vi,en:l.en||'',...(l.ngo?{ngo:true}:{})}});
  return out.every((s,k)=>s.b>s.a&&(!k||s.a>=out[k-1].a))?out:null}
async function check(en,split){ // Claude sửa chỗ máy nghe sai theo nội dung video; en: dịch luôn tiếng Anh
  if(!S.subs.length)return say('Chưa có phụ đề.');en=en||S.en;progress(en?'Claude đang soát và dịch':'Claude đang soát lại chữ',.3);const c=new AbortController();$('cancel').onclick=()=>c.abort();
  const opt={signal:c.signal,cache:false,modelTier:'complex'};try{if((await ask4.limits()).images)opt.images=[await frames()]}catch(e){console.warn('không gửi được hình',e)}
  if(c.signal.aborted)throw Error('dừng');progress(en?'Claude đang soát và dịch':'Claude đang soát lại chữ',.6);
  const tit=S.titles.map(t=>[t.l1,t.l2,t.l3].filter(Boolean).join(' / ')).join('; '),hoc=learned().slice(-40).map(([a,b])=>`"${a}" → "${b}"`).join('\n');
  const list=split?S.subs.map(s=>s.vi):S.subs.map(s=>({id:s.id,vi:s.vi}));let r;
  try{r=await ask4.json(`Bạn soát phụ đề cho kênh kỹ thuật phòng cháy chữa cháy (PCCC) Việt Nam. Người nói là kỹ sư miền Nam, hay chen từ tiếng Anh và tên hãng. Phụ đề do máy nghe tạo ra: máy chỉ viết được âm tiếng Việt nên từ tiếng Anh, tên hãng, mã thiết bị thường bị viết sai thành chữ nghe na ná.
Ví dụ: "lỗi tủ có kẹt mạng không xác định" → "lỗi tủ có cạc mạng không xác định"; "trên hojiki latitu ha thì" → "trên Hochiki Latitude ha thì"; "đi ai chín ba không một" → "DI-9301".

Cách làm:
1. Đọc liền cả bài trước, kết hợp ${opt.images?'hình ghép 4 khung trong video (đọc chữ trên màn hình, tên thiết bị), ':''}tiêu đề và tên file để hiểu video nói về gì.
2. Sửa từng câu cho đúng điều người nói thật sự nói. Ưu tiên từ kỹ thuật hợp nghĩa có âm gần giống. ${split?'Máy cắt câu theo hơi thở nên hay đứt ý: hãy ngắt lại cả bài theo Ý. Mỗi câu trọn một cụm nghĩa; ý ngắn thì 3–4 chữ, ý dài thì tới 8–9 chữ. Không cắt đôi từ ghép, tên thiết bị, số với đơn vị. Không để chữ nối (thì, là, và, của, mà) đứng lẻ cuối câu. Không bỏ sót lời nào.':'Được chuyển một hai chữ giữa hai câu liền nhau nếu bị cắt giữa cụm từ.'}
3. Giữ giọng nói đời thường (ha, nha, nè, thì, á), không viết lại cho hay, không thêm ý, không thêm dấu chấm cuối câu.
4. Không đủ căn cứ thì để nguyên và đặt "ngo": true. Không được bịa số, mã.
${en?'5. Thêm "en": bản dịch tiếng Anh ngắn, một dòng, tối đa 45 ký tự, đúng nghĩa kỹ thuật. Dịch đủ mọi câu.':''}

Từ hay dùng: ${$('words').value}
${hoc?'Người nói từng sửa tay (trái là máy nghe, phải là đúng):\n'+hoc+'\n':''}Tiêu đề: ${tit||'chưa có'}. Tên file: ${file.name}.

${split?`Chỉ trả về một mảng JSON các câu đã ngắt lại, đúng thứ tự nói, dạng {"vi"${en?',"en"':''},"ngo"}.`:`Chỉ trả về một mảng JSON đủ ${list.length} câu, đúng thứ tự, dạng {"id","vi"${en?',"en"':''},"ngo"}.`}

${JSON.stringify(list)}`,opt)}
  catch(e){if(c.signal.aborted||e.code==='cancelled')throw Error('dừng');
    const why={not_granted:'chưa được cho phép dùng Claude, tải lại trang rồi bấm Cho phép',rate_limited:'đang hết lượt, lát nữa bấm Claude soát lại',invalid_json:'câu trả lời bị lỗi, bấm Claude soát lại'}[e.code]||e.message||e.code;return say(`Phụ đề đã có ${S.subs.length} câu nhưng Claude chưa soát được: ${why}.`)}
  if(split){const ls=(Array.isArray(r)?r:[]).filter(o=>typeof o?.vi==='string'&&o.vi.split(/\s+/).some(bare)).map(o=>({vi:o.vi.normalize('NFC').trim(),en:typeof o.en==='string'?o.en.trim():'',ngo:o.ngo===true})),q=ls.length&&retime(ls);
    if(!q)return say('Claude trả lời lệch nhiều so với lời máy nghe nên E giữ nguyên bản máy nghe. Bấm Claude soát lại.');
    mark();S.subs=q;tidy();if(en)S.en=true;const g=q.filter(s=>s.ngo).length;return say(`Xong ${q.length} câu, Claude đã sửa chữ và ngắt theo ý.`+(g?` ${g} câu viền vàng là chưa chắc, A xem lại.`:''),true)}
  const m=new Map((Array.isArray(r)?r:[]).map(o=>[o?.id,o]));let n=0,g=0;mark();
  for(const s of S.subs){const o=m.get(s.id);if(!o)continue;const v=typeof o.vi==='string'?o.vi.normalize('NFC').trim():'';if(v){if(v!==s.vi)n++;s.vi=v}if(en&&typeof o.en==='string')s.en=o.en.trim();if(o.ngo===true){s.ngo=true;g++}else delete s.ngo}
  if(en)S.en=true;
  say(`Claude đã soát ${m.size}/${S.subs.length} câu, sửa ${n} câu.`+(g?` ${g} câu viền vàng là chưa chắc, A xem lại.`:'')+' Không ưng thì bấm Hoàn tác.',true)}
$('words').value=WORD;try{$('words').value=localStorage.getItem('tu')||WORD}catch{}
$('words').oninput=()=>{try{localStorage.setItem('tu',$('words').value)}catch{}};
try{const d=localStorage.getItem('dict');$('dict').value=d?[...new Set([...d.split('\n'),...DICT.split('\n')])].join('\n'):DICT}catch{$('dict').value=DICT}
$('dict').oninput=()=>{try{localStorage.setItem('dict',$('dict').value)}catch{}};

/* ---------- vẽ giao diện ---------- */
/* ---------- khung chat: Claude sửa thẳng trên bàn dựng ---------- */
let log=[];
function paintLog(wait){const d=$('log');d.textContent='';
  for(const m of log.length?log:[{who:'claude',t:'A cần sửa gì cứ nhắn. Ví dụ: "sửa câu 3 thành...", "tiêu đề to hơn", "dịch tiếng Anh", "chữ thấp xuống".'}]){const e=el('div','ms '+m.who);e.textContent=m.t;if(m.n)e.append(Object.assign(el('small'),{textContent:m.n}));d.append(e)}
  if(wait){const e=el('div','ms claude');e.textContent='Claude đang xem và sửa...';d.append(e)}
  d.scrollTop=d.scrollHeight}
function addLog(who,t,n){log.push({who,t,n});log=log.slice(-60);if(key)put('C|'+key,log).catch(()=>{});paintLog()}
async function shot(){await seekWait(T);const vw=video.videoWidth,vh=video.videoHeight,k=Math.min(1,1100/Math.max(vw,vh)),c=new OffscreenCanvas(Math.round(vw*k),Math.round(vh*k)),g=c.getContext('2d');g.drawImage(video,0,0,c.width,c.height);draw(g,c.width,c.height,T);return c.convertToBlob({type:'image/jpeg',quality:.85})}
const num=(v,a,b)=>typeof v==='number'&&isFinite(v)?clamp(v,a,b):null,txt=v=>typeof v==='string'?v.normalize('NFC').trim():null;
function apply(r){ // áp phần Claude trả về, trả về số chỗ đã đổi thật
  const old=JSON.stringify(S),o=JSON.parse(old),did=[],arr=x=>Array.isArray(x)?x.filter(v=>v&&typeof v==='object'):[],ids=x=>new Set((Array.isArray(x)?x:[]).map(String));
  const time=(q,v)=>{const a=num(v.a,0,dur),b=num(v.b,0,dur);if(a!=null)q.a=a;if(b!=null)q.b=b;if(q.b-q.a<.2)q.b=Math.min(dur,q.a+.2)};
  const count=(name,l,x,add,set)=>{let sua=0,them=0;const g=ids(x),n0=l.length,keep=l.filter(q=>!g.has(q.id));
    for(const v of arr(add)){let q=keep.find(q=>q.id===v.id);const was=q&&JSON.stringify(q);if(!q){if(v.id!=null)continue;q=name==='tiêu đề'?{id:uid(),a:0,b:dur,l1:'',l2:'',l3:'',sig:false,size:1,x:TIT.x,y:TIT.y}:{id:uid(),a:T,b:Math.min(dur,T+2),vi:'',en:''};keep.push(q);them++}set(q,v);time(q,v);if(was&&was!==JSON.stringify(q))sua++}
    if(sua)did.push(`sửa ${sua} ${name}`);if(them)did.push(`thêm ${them} ${name}`);if(n0+them>keep.length)did.push(`xóa ${n0+them-keep.length} ${name}`);return keep.sort((p,q)=>p.a-q.a)};
  const pos=(q,v)=>{const x=num(v.x,0,1),y=num(v.y,0,1);if(x!=null&&y!=null){q.x=x;q.y=y}};
  S.subs=count('câu phụ đề',S.subs,r.xoa_cau,r.cau,(q,v)=>{for(const k of['vi','en']){const t=txt(v[k]);if(t!=null)q[k]=t}if(txt(v.vi))delete q.ngo;pos(q,v)});
  S.titles=count('tiêu đề',S.titles,r.xoa_tieu_de,r.tieu_de,(q,v)=>{for(const k of['l1','l2','l3']){const t=txt(v[k]);if(t!=null)q[k]=t}if(typeof v.sig==='boolean')q.sig=v.sig;q.size=num(v.size,.6,1.6)??q.size;pos(q,v)});
  const c=r.chung&&typeof r.chung==='object'?r.chung:{};S.size=num(c.size,6,20)??S.size;for(const k of['bg','en'])if(typeof c[k]==='boolean')S[k]=c[k];
  const x=num(c.x,0,1),y=num(c.y,0,1);if(x!=null||y!=null){S.x=x??S.x;S.y=y??S.y;for(const q of S.subs){delete q.x;delete q.y}}
  const vol=num(c.vol,0,100);if(vol!=null&&vol!==S.vol){S.vol=vol;S.volSet=true}
  if(['size','bg','en','x','y','vol'].some(k=>o[k]!==S[k]))did.push('chỉnh kiểu chữ, vị trí hoặc âm lượng chung');
  const gone=ids(r.xoa_giong),n0=S.clips.length;S.clips=S.clips.filter(q=>!gone.has(q.id));if(S.clips.length<n0)did.push(`xóa ${n0-S.clips.length} đoạn giọng`);
  let g=0;for(const v of arr(r.giong)){const q=S.clips.find(q=>q.id===v.id);if(!q)continue;const was=JSON.stringify(q),st=num(v.start,0,Math.max(0,dur-.1));q.gain=num(v.gain,0,3)??q.gain;if(st!=null&&st!==q.start){S.clips=S.clips.filter(k=>k!==q);clear(st,st+q.len);q.start=st;q.len=Math.min(q.len,dur-st);S.clips.push(q)}if(JSON.stringify(q)!==was)g++}
  if(g)did.push(`chỉnh ${g} đoạn giọng`);
  if(did.length){undo.push(old);if(undo.length>100)undo.shift();redo=[]}
  return did}
async function chat(q){
  addLog('toi',q);paintLog(true);progress('Claude đang sửa',.5);const c=new AbortController();$('cancel').onclick=()=>c.abort();const opt={signal:c.signal,cache:false,modelTier:'complex'};
  try{
    try{const m=(await ask4.limits()).images;if(m)opt.images=[await shot(),...(m.maxCount>1?[await frames()]:[])]}catch(e){console.warn('không gửi được hình',e)}
    if(c.signal.aborted)throw{code:'cancelled'};
    const f2=v=>+v.toFixed(2),st={cau:S.subs.map((s,i)=>({stt:i+1,id:s.id,a:f2(s.a),b:f2(s.b),vi:s.vi,en:s.en||'',...(s.x!=null?{x:f2(s.x),y:f2(s.y)}:{})})),tieu_de:S.titles.map(t=>({id:t.id,a:f2(t.a),b:f2(t.b),l1:t.l1,l2:t.l2,l3:t.l3,size:t.size||1,sig:!!t.sig,x:f2(t.x??TIT.x),y:f2(t.y??TIT.y)})),giong:S.clips.map(k=>({id:k.id,start:f2(k.start),dai:f2(k.len),gain:k.gain})),chung:{size:S.size,bg:!!S.bg,en:!!S.en,x:f2(S.x),y:f2(S.y),vol:S.vol}};
    const r=await ask4.json(`Bạn là Claude, phụ dựng video cho anh Đăng, kênh TikTok kỹ thuật phòng cháy chữa cháy @haidangfire, ngay trong trang "Bàn dựng video". Xưng "em", gọi "anh". Anh hay nhắn bằng giọng nói nên chữ có thể sai chính tả, hãy hiểu theo ý.
Làm đúng điều anh nhờ, không tự sửa thêm chỗ khác. Phụ đề giữ giọng nói đời thường, mỗi câu trọn một ý (3–9 chữ), không dấu chấm cuối. Tiếng Anh một dòng, tối đa 45 ký tự. Không bịa số, mã, tên thiết bị. Không chắc ý anh thì hỏi lại trong "loi" và không đổi gì. Dịch tiếng Anh thì dịch đủ mọi câu, ngắn, đúng kỹ thuật, và đặt chung.en = true.
${opt.images?'Hình 1 là khung hình đang dừng, có chữ như khi xuất. Hình 2 (nếu có) ghép 4 khung trong video.':'Không có hình kèm theo.'}

Việc làm được ở đây: sửa, thêm, xóa câu phụ đề và tiêu đề; đổi mốc giây, cỡ chữ, vị trí, nền mờ, hiện tiếng Anh; dời, xóa, chỉnh to nhỏ đoạn giọng; âm lượng tiếng gốc. Việc khác (cắt video, ảnh bìa, hiệu ứng, đọc giọng máy) thì nói rõ là khung này chưa làm được; ảnh bìa thì bảo anh bấm "Gửi hình cho ảnh bìa" rồi nhắn trong khung chat Claude bên ngoài.

Chỉ trả về một đối tượng JSON, chỉ ghi khóa có thay đổi, "loi" luôn có:
{"loi":"một hai câu ngắn nói em đã làm gì",
"cau":[{"id","vi","en","a","b","x","y"}], "xoa_cau":["id"],
"tieu_de":[{"id","l1","l2","l3","a","b","size","sig","x","y"}], "xoa_tieu_de":["id"],
"giong":[{"id","start","gain"}], "xoa_giong":["id"],
"chung":{"size","bg","en","x","y","vol"}}
Thêm mới thì bỏ "id". a, b, start là giây. l1 dòng lớn, l2 dòng phụ, l3 dòng tiếng Anh. chung.size: cỡ phụ đề 6–20 (thường 11); size của tiêu đề: hệ số 0.6–1.6. x, y từ 0 đến 1: phụ đề tính theo tâm khung chữ (mặc định ${SUB.x}, ${f2(SUB.y)}), tiêu đề tính theo góc trên bên trái (mặc định ${f2(TIT.x)}, ${f2(TIT.y)}). gain 0–3, vol 0–100.

Video dài ${f2(dur)} giây, đang dừng ở ${f2(T)}.${sel?' Anh đang chọn id '+sel.id+'.':''} Từ hay dùng: ${$('words').value}

Trò chuyện trước đó:
${log.slice(-9,-1).map(m=>(m.who==='toi'?'Anh: ':'Em: ')+m.t).join('\n')||'(chưa có)'}

Bàn dựng hiện tại:
${JSON.stringify(st)}

Anh nhắn: ${q}`,opt);
    if(!r||typeof r!=='object'||Array.isArray(r))throw{code:'invalid_json'};
    const did=apply(r);addLog('claude',txt(r.loi)||(did.length?'Em sửa xong rồi.':'Em chưa đổi gì.'),did.length?'Đã '+did.join(', ')+'.':'Chưa đổi gì trên video.');
  }catch(e){if(!e.code)console.error(e);
    addLog('claude',e.code==='cancelled'?'Đã dừng, chưa đổi gì.':'Em chưa sửa được: '+({not_granted:'trang chưa được phép dùng Claude. Tải lại trang rồi bấm Cho phép.',rate_limited:'đang hết lượt dùng, anh thử lại sau.',invalid_json:'câu trả lời bị lỗi, anh nhắn lại giúp em.',session_expired:'anh đăng nhập lại Claude giúp em.'}[e.code]||e.message||'lỗi kết nối, anh thử lại.'))}
}
$('chatF').onsubmit=e=>{e.preventDefault();const q=$('chatI').value.trim();if(!q||busy||rec||!ask4||!file)return;$('chatI').value='';job(()=>chat(q))};
$('chatI').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('chatF').requestSubmit()}};
function lock(){const b=!!busy||!!rec;for(const i of['auto','fix','trs','export','show','cut','del','add','addT'])$(i).disabled=b||!file;$('undo').disabled=b||!undo.length;$('redo').disabled=b||!redo.length;$('rec').disabled=!!busy||!file;icon('rec',rec?'stop':'mic',rec?'Dừng thu':'Bấm để thu');$('rec').classList.toggle('on',!!rec);$('recH').textContent=rec?(rec.mr?'Đang thu. Bấm để dừng':'Chuẩn bị...'):'Bấm để ghi âm, bấm lần nữa để dừng';for(const l of document.querySelectorAll('label.btn'))l.classList.toggle('off',b);for(const e of document.querySelectorAll('#panel section'))e.inert=b}
const learned=()=>{try{return JSON.parse(localStorage.getItem('hoc'))||[]}catch{return[]}};
function learn(a,b){a=a?.trim();b=b?.trim();if(!a||!b||a===b)return;const l=learned().filter(x=>x[0]!==a);l.push([a,b]);try{localStorage.setItem('hoc',JSON.stringify(l.slice(-60)))}catch{}}
function input(o,k,ph,cls,after){const i=el('input',cls);i.type='text';i.value=o[k]||'';i.placeholder=ph;i.setAttribute('aria-label',ph);let m=false;i.onfocus=()=>{m=false};i.oninput=()=>{if(!m){mark();lock();m=true}o[k]=i.value;after?.();save()};return i}
function area(t){const a=el('textarea');a.rows=2;a.value=t.l1||'';a.placeholder='Nội dung chính (xuống hàng tùy ý)';a.setAttribute('aria-label','Nội dung chính');let m=false;a.onfocus=()=>{m=false};a.oninput=()=>{if(!m){mark();lock();m=true}t.l1=a.value;const b=$('lt').querySelector(`[data-id="${t.id}"] span`);if(b)b.textContent=t.l1;save()};return a}
function pick(k,id,go){sel={k,id};const p=picked();if(go&&p){const a=p.a??p.start,b=p.b??p.start+p.len;if(cur()<a||cur()>=b)seek(a+.02)}paintSel()}
function paintSel(){document.querySelectorAll('[data-id]').forEach(e=>e.classList.toggle('sel',e.dataset.id===sel?.id));document.body.classList.toggle('picked',!!sel);for(const b of document.querySelectorAll('#ctx [data-k]'))b.hidden=!sel||!b.dataset.k.includes(sel.k);const c=sel?.k==='clips'&&picked();$('gainR').hidden=!c;if(c){$('gain').value=c.gain*100;$('gainT').textContent=Math.round(c.gain*100)+'%'}}
function render(){
  S.subs.sort((a,b)=>a.a-b.a);S.clips.sort((a,b)=>a.start-b.start);if(sel&&!picked())sel=null;
  $('en').checked=S.en;$('vol').value=S.vol;$('volT').textContent=S.vol+'%';video.volume=S.vol/100;$('volR').hidden=!orig;$('size').value=S.size??=SUB.size;$('sizeT').textContent=S.size;
  $('list').replaceChildren(...S.subs.map(s=>{const d=el('div','item');d.dataset.id=s.id;const t=el('button','t',fmt(s.a));t.onclick=()=>{pick('subs',s.id);seek(s.a+.02)};
    const v=input(s,'vi','Tiếng Việt','',()=>{const b=$('ls').querySelector(`[data-id="${s.id}"] span`);if(b)b.textContent=s.vi});let v0='';v.addEventListener('focus',()=>{v0=s.vi;pick('subs',s.id,true)});v.addEventListener('blur',()=>{if(v0!==s.vi){learn(v0,s.vi);delete s.ngo;d.classList.remove('ngo')}});if(s.ngo){d.classList.add('ngo');d.title='Claude chưa chắc câu này'}d.append(t,v);if(S.en)d.append(input(s,'en','Tiếng Anh','en'));return d}));
  if(!S.subs.length)$('list').append(el('p','note','Chưa có câu nào. Thu giọng xong thì bấm Tạo tự động.'));
  $('tlist').replaceChildren(...S.titles.map(t=>{const d=el('div','item');d.dataset.id=t.id;const b=el('button','t',fmt(t.a));b.onclick=()=>{pick('titles',t.id);seek(t.a+.02)};
    const f=el('div','fields');f.append(area(t),input(t,'l2','Câu hỏi, dòng phụ'),input(t,'l3','Tiếng Anh','en'));f.querySelectorAll('input,textarea').forEach(i=>i.addEventListener('focus',()=>pick('titles',t.id)));
    const l=el('label'),c=el('input');c.type='checkbox';c.checked=!!t.sig;c.onchange=()=>{mark();t.sig=c.checked;render()};l.append(c,' Kèm @haidangfire');const z=el('label'),q=el('input');q.type='range';q.min=60;q.max=160;q.value=(t.size||1)*100;q.style.width='130px';q.onpointerdown=()=>mark();q.oninput=()=>{t.size=q.value/100;save()};z.append('Cỡ ',q);f.append(z,l);d.append(b,f);return d}));
  if(!S.titles.length)$('tlist').append(el('p','note','Tự thêm, hoặc nhắn Claude trong khung chat viết tiêu đề.'));
  $('noV').hidden=S.clips.length>0;$('noS').hidden=S.subs.length>0;$('bg').checked=!!S.bg;
  timeline();paintSel();lock();if(key)save();
}
let nodes=[];
function ruler(){const stp=[.5,1,2,5,10,30,60].find(s=>s*px>=64)||60,r=[];for(let t=0;t<dur;t+=stp){const s=el('span','',stp<1?fmt(t):`${t/60|0}:${String(t%60).padStart(2,'0')}`);s.style.left=t*px+'px';r.push(s)}$('ruler').replaceChildren(...r)}
function layout(){$('track').style.width=$('lf').style.width=Math.ceil(dur*px)+'px';ruler();for(const n of nodes)n.p()} // chỉ dời chỗ, không dựng lại
function follow(){const b=$('tl');if(Math.abs(b.scrollLeft-cur()*px)>.6)b.scrollLeft=cur()*px}
function timeline(){
  nodes=[];
  const lane=(id,k,A,B)=>$(id).replaceChildren(...S[k].map(o=>{
    const d=el('div','b'),q=el('div','in');d.dataset.id=o.id;d.append(q);
    if(k==='clips'){const c=el('canvas');q.append(c);wave(c,takes.get(o.take).peaks,o.skip,o.len)}else q.append(el('span','',k==='subs'?o.vi:o.l1||'Tiêu đề'));
    d.append(el('i'),el('i'));const n={d,o,k,A,B,p(){d.style.left=A(o)*px+'px';d.style.width=Math.max(6,(B(o)-A(o))*px-1)+'px'}};d._n=n;n.p();nodes.push(n);return d}));
  lane('lt','titles',o=>o.a,o=>o.b);lane('ls','subs',o=>o.a,o=>o.b);lane('lv','clips',o=>o.start,o=>o.start+o.len);
  drawFilm();
  layout();follow();
}
function origPeaks(b){if(b.peaks)return;const x=b.getChannelData(0),n=Math.ceil(b.duration*50),p=new Float32Array(n),k=x.length/n;for(let i=0;i<n;i++){let m=0;for(let j=i*k|0;j<(i+1)*k;j+=8)m=Math.max(m,Math.abs(x[j]));p[i]=m}b.peaks=p}
function wave(c,p,skip,len,col='#9fe9f2'){const w=Math.min(8000,Math.max(8,len*px|0)),h=48;c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle=col;for(let i=0;i<w;i++){const v=p[Math.floor((skip+len*i/w)*50)]||0,y=Math.max(1,Math.min(1,v*1.4)*h*.9);g.fillRect(i,(h-y)/2,1,y)}}
/* Thao tác timeline kiểu CapCut: vuốt để tua, nhấn giữ 0,4 giây mới dời được đoạn, chụm hai ngón để phóng */
let lifted=false,pinch=null,holdT=0;
const tl=$('tl');
function lift(n,h,e){ // bắt đầu dời (h=-1) hoặc kéo mép trái/phải (h=0/1)
  lifted=true;clearTimeout(holdT);navigator.vibrate?.(15);const{o,k,A,B,d}=n;d.classList.add('lift');
  const a0=A(o),b0=B(o),sk=o.skip,i=S[k].indexOf(o),lo=k==='titles'?0:i?B(S[k][i-1]):0,hi=k==='titles'||!S[k][i+1]?dur:A(S[k][i+1]),x0=e.clientX,s0=tl.scrollLeft,r=tl.getBoundingClientRect();
  let x=x0,on=false,run=0,edge=0;
  const move=()=>{
    let dt=(x-x0+tl.scrollLeft-s0)/px,a=a0,b=b0;if(!on){if(Math.abs(x-x0)<3)return;on=true;mark()}
    if(h<0&&!edge)for(const p of[T,...(k==='clips'?S.clips.filter(c=>c!==o).flatMap(c=>[c.start,c.start+c.len]):[])]){if(Math.abs(a0+dt-p)*px<8){dt=p-a0;break}if(Math.abs(b0+dt-p)*px<8){dt=p-b0;break}} // hít vào vạch trắng, mép đoạn khác
    if(h===0)a=clamp(a0+dt,k==='clips'?Math.max(lo,a0-sk):lo,b0-.15);else if(h===1)b=clamp(b0+dt,a0+.15,k==='clips'?Math.min(hi,a0+takes.get(o.take).buf.duration-sk):hi);
    else if(k==='clips'){a=clamp(a0+dt,0,Math.max(0,dur-.2));b=a+b0-a0}else{const q=clamp(dt,lo-a0,Math.max(lo-a0,hi-b0));a=a0+q;b=b0+q}
    if(k==='clips'){o.start=a;o.len=b-a;if(h===0)o.skip=sk+a-a0;if(h>=0)wave(d.querySelector('canvas'),takes.get(o.take).peaks,o.skip,o.len)}else{o.a=a;o.b=b}n.p()};
  const auto=()=>{run=requestAnimationFrame(auto);edge=x<r.left+36?-1:x>r.right-36?1:0;if(edge&&on){tl.scrollLeft+=edge*7;move()}};auto();
  const mv=v=>{if(v.pointerId!==e.pointerId)return;x=v.clientX;move()},up=v=>{if(v.pointerId!==e.pointerId)return;cancelAnimationFrame(run);removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);d.classList.remove('lift');lifted=false;
    if(!on)return;if(k==='clips'){const a=o.start,b=a+o.len;S.clips=S.clips.filter(c=>c!==o);clear(a,b);if(a+o.len>dur)o.len=dur-a;S.clips.push(o)}render()};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
}
tl.addEventListener('pointerdown',e=>{
  if(busy||rec||lifted||pinch||!e.isPrimary||e.button)return;if(!video.paused)video.pause();
  const d=e.target.closest('.b'),h=e.target.tagName==='I'?[...d.querySelectorAll('i')].indexOf(e.target):-1;if(h>=0){e.preventDefault();return lift(d._n,h,e)}
  const x=e.clientX,y=e.clientY,s=tl.scrollLeft,mouse=e.pointerType==='mouse';let moved=false,last=e;clearTimeout(holdT);
  const end=()=>{clearTimeout(holdT);removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',end)};
  const mv=v=>{if(v.pointerId!==e.pointerId)return;last=v;if(!moved&&Math.hypot(v.clientX-x,v.clientY-y)>8){moved=true;clearTimeout(holdT)}if(moved&&mouse)tl.scrollLeft=s-(v.clientX-x)};
  const up=()=>{end();if(moved)return;if(d)return pick(d._n.k,d._n.o.id);sel=null;paintSel();if(e.target.id==='ruler')seek((x-$('track').getBoundingClientRect().left)/px)};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',end);
  if(d)holdT=setTimeout(()=>{if(moved)return;end();pick(d._n.k,d._n.o.id);lift(d._n,-1,last)},400);
});
tl.addEventListener('contextmenu',e=>e.preventDefault());
tl.addEventListener('scroll',()=>{if(busy||rec||!video.paused||Math.abs(tl.scrollLeft-T*px)<1.5)return;T=clamp(tl.scrollLeft/px,0,dur);ask4seek()},{passive:true});
tl.addEventListener('wheel',e=>{if(busy||rec)return;if(!video.paused)video.pause();if(e.ctrlKey){e.preventDefault();return zoom(px*Math.exp(-e.deltaY/200))}if(!e.deltaX){e.preventDefault();tl.scrollLeft+=e.deltaY}},{passive:false});
const gap2=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
tl.addEventListener('touchstart',e=>{if(e.touches.length===2&&!lifted){clearTimeout(holdT);pinch={d:gap2(e),px}}},{passive:true});
document.addEventListener('touchmove',e=>{if((lifted||pinch)&&e.cancelable)e.preventDefault();if(pinch&&e.touches.length===2)zoom(pinch.px*gap2(e)/pinch.d,true)},{passive:false});
for(const n of['touchend','touchcancel'])document.addEventListener(n,()=>{if(pinch){pinch=null;timeline();paintSel()}});
let zT;function zoom(v,quick){px=clamp(v,8,260);$('zoom').value=px;layout();follow();clearTimeout(zT);if(!quick)zT=setTimeout(()=>{timeline();paintSel()},200)}
$('zoom').oninput=()=>zoom(+$('zoom').value);
/* Bảng phụ đề, tiêu đề, âm thanh */
function tab(n){for(const s of document.querySelectorAll('#panel section'))s.hidden=s.dataset.s!==n;for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('on',b.dataset.tab===n&&document.body.classList.contains('open'));}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{const again=b.classList.contains('on')&&matchMedia('(max-width:820px)').matches;document.body.classList.toggle('open',!again);tab(b.dataset.tab);fitStage()};
$('noS').onclick=()=>{document.body.classList.add('open');tab('sub')};
$('close').onclick=()=>{document.body.classList.remove('open');tab(document.querySelector('#panel section:not([hidden])').dataset.s)};
$('size').onpointerdown=()=>mark();$('size').oninput=()=>{S.size=+$('size').value;$('sizeT').textContent=S.size;try{localStorage.setItem('size',S.size)}catch{}save()};
$('bg').onchange=()=>{mark();S.bg=$('bg').checked;render()};
const moved=()=>{const p=picked();if(!p)return false;const far=(x,y,a,b)=>Math.abs(x-a)>.004||Math.abs(y-b)>.004;return sel.k==='subs'?far(p.x??S.x,p.y??S.y,SUB.x,SUB.y):sel.k==='titles'&&far(p.x??TIT.x,p.y??TIT.y,TIT.x,TIT.y)};
$('home').onclick=()=>{const p=picked();if(!p||busy)return;mark();if(sel.k==='titles'){p.x=TIT.x;p.y=TIT.y}else if(p.x==null||$('all').checked){S.x=SUB.x;S.y=SUB.y;for(const s of S.subs){delete s.x;delete s.y}}else{p.x=SUB.x;p.y=SUB.y}render()};
$('back').onclick=()=>{sel=null;paintSel()};
$('edit').onclick=()=>{const p=picked();if(!p)return;const n=sel.k==='clips'?'aud':sel.k==='titles'?'tit':'sub';document.body.classList.remove('rec');document.body.classList.add('open');tab(n);const i=$('panel').querySelector(`[data-id="${p.id}"] input,[data-id="${p.id}"] textarea`);i?.scrollIntoView({block:'center'});i?.focus({preventScroll:true})};
$('recO').onclick=$('noV').onclick=()=>{if(!busy)document.body.classList.add('rec')};
$('recX').onclick=()=>{if(rec)return stopRec();document.body.classList.remove('rec')};
$('recD').onclick=()=>{if(rec)return stopRec();if(busy||!S.clips.some(c=>c.id===lastTake))return say('Chưa có đoạn nào vừa thu.');$('undo').click()};
$('en').onchange=()=>{mark();S.en=$('en').checked;render()};
$('vol').onpointerdown=$('gain').onpointerdown=()=>mark();
$('vol').oninput=()=>{S.vol=+$('vol').value;S.volSet=true;$('volT').textContent=S.vol+'%';video.volume=S.vol/100;save()};
$('gain').oninput=()=>{const c=picked();if(c){c.gain=$('gain').value/100;$('gainT').textContent=$('gain').value+'%';save()}};$('gain').onchange=replay;
$('add').onclick=()=>{const a=cur(),n=S.subs.find(s=>s.a>a),b=Math.min(a+2,n?n.a:dur);if(b-a<.2||S.subs.some(s=>a>=s.a&&a<s.b))return say('Chỗ này đã có câu khác. Dời vạch trắng tới khoảng trống.');say('');mark();const s={id:uid(),a,b,vi:'',en:''};S.subs.push(s);sel={k:'subs',id:s.id};render();document.body.classList.add('open');tab('sub');$('list').querySelector(`[data-id="${s.id}"] input`).focus()};
$('addT').onclick=()=>{mark();const t={id:uid(),a:0,b:dur,l1:'',l2:'',l3:'',sig:false,size:1,x:TIT.x,y:TIT.y};S.titles.push(t);sel={k:'titles',id:t.id};render();document.body.classList.remove('rec');document.body.classList.add('open');tab('tit');$('tlist').querySelector(`[data-id="${t.id}"] textarea`).focus()};
$('ghost').onclick=()=>{if(!busy&&!rec)$('addT').click()};

/* ---------- chữ trên hình ---------- */
const fonts=()=>Promise.all(['400 40px Inter','500 40px Inter','italic 400 40px Inter','600 40px Lora','600 40px "Hanken Grotesk"'].map(f=>document.fonts.load(f,'Tiếng Việt ắộữđ'))).catch(()=>{});
function draw(g,W,H,t){
  const k=Math.min(W,H)/1080,bx=[],fit=(f,s,tx,m)=>{let n=s*k;g.font=f(n);const w=g.measureText(tx).width;if(w>m){n*=m/w;g.font=f(n)}return n};
  const shade=()=>{g.shadowColor='rgba(0,0,0,.75)';g.shadowBlur=5*k;g.shadowOffsetY=2*k;g.textBaseline='alphabetic'};
  for(const o of S.titles){if(t<o.a||t>=o.b)continue;const x=(o.x??TIT.x)*W,y=(o.y??TIT.y)*H;let yy=y,mw=0;g.save();shade();g.textAlign='left';
    const z=o.size||1,lora=n=>`600 ${n}px Lora, serif`,n1=66*k*z,mx=Math.min(720*z*k,W-x-45*k);g.font=lora(n1);
    const big=(o.l1||'').split('\n').flatMap(p=>{const out=[];let c='';for(const w of p.trim().split(/\s+/)){const n=c?c+' '+w:w;if(c&&g.measureText(n).width>mx){out.push(c);c=w}else c=n}if(c)out.push(c);return out});
    // khoảng cách dòng đo theo video đã đăng
    const put=(tx,f,s,c,gap)=>{if(!tx?.trim())return;const n=fit(f,s*z,tx,Math.max(200*k,W-x-45*k));yy+=yy===y?n:gap*z*k;g.fillStyle=c;g.fillText(tx,x,yy);mw=Math.max(mw,g.measureText(tx).width)};
    for(const l of big)put(l,lora,66,'#fff',67);
    put(o.l2,n=>`400 ${n}px Inter, sans-serif`,40,'#fff',50);put(o.l3,n=>`italic 400 ${n}px Inter, sans-serif`,33,'rgb(236,150,120)',44);put(o.sig?'@haidangfire':'',n=>`500 ${n}px Inter, sans-serif`,28.5,'#fff',42);yy+=12*k;
    g.restore();if(mw)bx.push({k:'titles',o,x,y,w:mw,h:yy-y})}
  const s=S.subs.find(s=>t>=s.a&&t<s.b);
  if(s){const n=(S.size||SUB.size)*SUB.unit*k,lh=n*1.2,X=(s.x??S.x)*W,base=(s.y??S.y)*H,pad=SUB.pad*k,mx=Math.min(SUB.maxW*k,W*.94)-2*pad;let L=W,R=0,t0=0,b0=0;
    const wide=x=>g.measureText(x).width,rows=tx=>{g.font=SUB.f(n);const w=tx.trim().split(/\s+/);if(wide(w.join(' '))<=mx||w.length<2)return[w.join(' ')]; // dài thì chia các hàng cho đều
      for(let q=2;;q++){const lim=wide(w.join(' '))/q;let out=[],c=[];for(const x of w){if(c.length&&out.length<q-1&&wide([...c,x].join(' '))>Math.min(mx,lim*1.12)){out.push(c.join(' '));c=[]}c.push(x)}out.push(c.join(' '));if(q>=w.length||out.every(l=>wide(l)<=mx))return out}};
    const box=(ls,top,f,m)=>{g.font=f(m);const lh=m*1.2,w=Math.max(...ls.map(wide))+2*pad,h=ls.length*lh+m*.45,cx=clamp(X,w/2,Math.max(w/2,W-w/2));
      if(S.bg){g.fillStyle=SUB.bg;g.beginPath();g.roundRect(cx-w/2,top,w,h,SUB.r*k);g.fill()}g.save();shade();g.fillStyle='#fff';g.textAlign='center';ls.forEach((l,i)=>g.fillText(l,cx,top+m*.225+lh*(i+.5)+m*.36));g.restore();L=Math.min(L,cx-w/2);R=Math.max(R,cx+w/2);return top+h};
    const vi=s.vi.trim()?rows(s.vi):[],en=S.en&&s.en?.trim()?s.en.trim().replace(/\s+/g,' '):'';let ne=n*EN;if(en){g.font=enF(ne);const w=wide(en),room=W*.96-2*pad;if(w>room)ne*=room/w}
    const gap=(S.bg?SUB.gap:0)*k,hv=vi.length?vi.length*lh+n*.45:0,he=en?ne*1.65+gap:0;
    t0=clamp(base-hv,0,Math.max(0,H-hv-he));b0=t0;if(vi.length)b0=box(vi,t0,SUB.f,n);if(en)b0=box([en],b0+(vi.length?gap:0),enF,ne);
    if(R>L)bx.push({k:'subs',o:s,x:L,y:t0,w:R-L,h:b0-t0})}
  return bx}
const outSize=(w,h)=>{const k=1080/Math.min(w,h);return[2*Math.round(w*k/2),2*Math.round(h*k/2)]};
const at=e=>{const r=over.getBoundingClientRect();return[(e.clientX-r.left)*over.width/r.width,(e.clientY-r.top)*over.height/r.height]};
const hit=e=>{const[x,y]=at(e);return[...boxes].reverse().find(b=>{const m=over.width*.03;return x>=b.x-m&&x<=b.x+b.w+m&&y>=b.y-m&&y<=b.y+b.h+m})};
over.onpointermove=e=>{over.style.cursor=hit(e)?'move':'default'};
over.onpointerdown=e=>{
  if(rec||busy)return;const b=hit(e);if(!b){sel=null;return paintSel()}
  e.preventDefault();over.setPointerCapture(e.pointerId);video.pause();pick(b.k,b.o.id);const[x0,y0]=at(e),o=b.o,W=over.width,H=over.height,sub=b.k==='subs',ox=sub?o.x??S.x:o.x??TIT.x,oy=sub?o.y??S.y:o.y??TIT.y,hover=over.onpointermove;let on=false;
  over.onpointermove=v=>{const[x,y]=at(v);if(!on&&Math.hypot(x-x0,y-y0)<8)return;if(!on){on=true;mark()}
    let nx=ox+(x-x0)/W,ny=oy+(y-y0)/H;if(sub){if(Math.abs(nx-.5)<.02)nx=.5;nx=clamp(nx,.05,.95);ny=clamp(ny,.05,.99);if($('all').checked){S.x=nx;S.y=ny;for(const s of S.subs){delete s.x;delete s.y}}else{o.x=nx;o.y=ny}}else{o.x=clamp(nx,0,.9);o.y=clamp(ny,0,.95)}};
  over.onpointerup=over.onpointercancel=()=>{over.onpointermove=hover;over.onpointerup=over.onpointercancel=null;if(on){lock();save()}}};
let last,pw=0,ph=0;
function fitStage(){ // hình vừa khung; vẽ đúng cỡ đang hiện cho nhẹ máy
  if(!video.videoWidth)return;const s=$('sbox'),k=Math.min(s.clientWidth/video.videoWidth,s.clientHeight/video.videoHeight);if(!(k>0))return;
  const w=Math.floor(video.videoWidth*k),h=Math.floor(video.videoHeight*k),d=Math.min(2,devicePixelRatio||1);$('stage').style.width=w+'px';$('stage').style.height=h+'px';pw=Math.round(w*d);ph=Math.round(h*d);if(over.width!==pw||over.height!==ph){over.width=pw;over.height=ph}}
const fitRO=new ResizeObserver(()=>{fitStage();if(file)follow()});fitRO.observe($('sbox'));fitRO.observe($('tl'));video.addEventListener('loadedmetadata',fitStage);
function tick(){
  requestAnimationFrame(tick);if(!file||!video.videoWidth||!pw)return;const W=over.width,H=over.height,t=cur();
  const g=over.getContext('2d');g.clearRect(0,0,W,H);if(held&&video.paused&&!busy&&(video.seeking||video.readyState<2))g.drawImage(hold,0,0,W,H);boxes=draw(g,W,H,t);
  if(!busy&&sel)for(const b of boxes)if(b.o.id===sel.id){const m=W*.015;g.strokeStyle='#fff';g.lineWidth=Math.max(1,W/400);g.setLineDash([W/60,W/80]);g.strokeRect(b.x-m,b.y-m,b.w+2*m,b.h+2*m);g.setLineDash([])}
  $('time').textContent=`${fmt(t)} / ${fmt(dur)}`;$('ghost').hidden=!!busy||!!rec||!video.paused||S.titles.length>0;$('home').hidden=!!busy||!!rec||!moved();$('home').style.bottom=sel?.k==='subs'&&(picked()?.y??S.y)>.7?'42%':'';if(!video.paused)follow();
  if(rec?.mr){let r=$('rec1');if(!r){r=el('div');r.id='rec1';$('lv').append(r)}r.style.left=rec.start*px+'px';r.style.width=Math.max(0,t-rec.start)*px+'px'}
  const id=S.subs.find(s=>t>=s.a&&t<s.b)?.id;if(id!==last){last=id;if(id&&!video.paused){const i=$('list').querySelector(`[data-id="${id}"]`),p=$('panel');if(i&&p.scrollHeight>p.clientHeight&&getComputedStyle(p).maxHeight!=='none')p.scrollTop+=i.getBoundingClientRect().top-p.getBoundingClientRect().top-90}}
}
document.body.classList.toggle('open',!matchMedia('(max-width:820px)').matches);tab('sub');tick();fonts();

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
  const done=await saveFile(blob,name);say(done?'Đã xuất '+info+' Cần ảnh bìa: dừng ở khung hình đẹp, vào Nhờ Claude rồi bấm Gửi hình cho ảnh bìa.':'Video đã xong, chưa lưu. ',true);
  if(!done){const b=el('button','main','Lưu video');b.onclick=async()=>{try{if(await saveFile(blob,name))say('Đã xuất '+info,true)}catch(e){say('Chưa lưu được: '+(e.message||e.code))}};$('msg').append(b)}
});
addEventListener('beforeunload',e=>{if(busy||rec)e.preventDefault()});
addEventListener('pagehide',()=>{flush()});
get('last').then(f=>{if(f&&!file)open(f,true)});
lock();
}

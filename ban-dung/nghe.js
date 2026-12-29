// Nghe tiếng Việt (PhoWhisper-small), chạy riêng để giao diện không bị đứng.
// Trang gửi sẵn các file của bộ nghe qua tin nhắn 'nap'.
let asr;
const LIB='https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
onmessage=async({data:d})=>{try{
  if(d.type==='nap'){
    const T=await import(LIB),F=d.files;
    T.env.allowLocalModels=false;T.env.useBrowserCache=false;T.env.useWasmCache=true;
    T.env.fetch=async(u,o)=>{
      const s=String(u?.url||u),n=s.split('/').pop().split('?')[0];
      const k=n.endsWith('.wasm')?'ort.wasm':n;
      if(F[k])return new Response(F[k],{status:200,headers:{'content-length':F[k].byteLength}});
      if(s.includes('huggingface.co'))return new Response('',{status:404});
      return fetch(u,o);
    };
    asr=await T.pipeline('automatic-speech-recognition','huuquyet/PhoWhisper-small',{device:'wasm',dtype:{encoder_model:'q8',decoder_model_merged:'q8'}});
    postMessage({type:'san'});
  }else{
    for(let i=0;i<d.chunks.length;i++){
      const r=await asr(d.chunks[i],{language:'vi',task:'transcribe',max_new_tokens:200});
      postMessage({type:'chu',i,n:d.chunks.length,text:r.text});
    }
    postMessage({type:'xong'});
  }
}catch(e){postMessage({type:'loi',text:String(e?.message||e)})}};

let vision
function startVision(){
 if(vision)return vision
 ort.env.wasm.numThreads=1
 ort.env.wasm.proxy=false
 ort.env.wasm.wasmPaths=chrome.runtime.getURL('')
 const get=file=>fetch(chrome.runtime.getURL(file))
 vision=Promise.all([
  ort.InferenceSession.create(chrome.runtime.getURL('vision.onnx'),{executionProviders:['wasm']}),
  get('labels.json').then(r=>r.json()),
  get('labels.bin').then(r=>r.arrayBuffer()).then(b=>new Float32Array(b))
 ])
 return vision
}
async function classifyArt(canvas){
 const [session,labels,vectors]=await startVision()
 const ctx=new OffscreenCanvas(224,224).getContext('2d')
 ctx.imageSmoothingQuality='high'
 ctx.fillStyle="white"
 ctx.fillRect(0,0,224,224)
 ctx.drawImage(canvas,0,0,224,224)
 const pixels=ctx.getImageData(0,0,224,224).data
 const area=224*224, input=new Float32Array(area*3)
 for(let ch=0;ch<3;ch++){
   const mean=[.48145466,.4578275,.40821073][ch],sd=[.26862954,.26130258,.27577711][ch]
   for(let i=0;i<area;i++)input[ch*area+i]=(pixels[4*i+ch]/255-mean)/sd
 }
 const output=await session.run({pixel_values:new ort.Tensor('float32',input,[1,3,224,224])})
 const vec=output.image_embeds.data
 const norm=Math.hypot(...vec)
 const ranked=labels.map((name,index)=>{
   let dot=0
   for(let j=0;j<512;j++)dot+=vec[j]*vectors[index*512+j]
   return {name,score:dot/norm}
 }).sort((a,b)=>b.score-a.score)
 return ranked.slice(0,3)
}

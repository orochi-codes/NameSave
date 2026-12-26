let model,worker,queue=Promise.resolve()
const path=file=>chrome.runtime.getURL(file)
async function read({url,ext,ocr,dimensions:original}){
 if(!/^(https?:|data:)/.test(url)||!/^(png|jfif|jpe?g|webp|gif|bmp|avif|txt|md|csv)$/i.test(ext))return
 const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(1600)})
 if(!r.ok||Number(r.headers.get('content-length'))>16000000)return {reason:'Source unavailable '+r.status}
 const reader=r.body.getReader(),parts=[]
 let size=0
 while(true){
   const {done,value}=await reader.read()
   if(done)break
   if((size+=value.length)>16000000){await reader.cancel();return}
   parts.push(value)
 }
 const blob=new Blob(parts,{type:r.headers.get('content-type')||''})
 if(/^(txt|md|csv)$/i.test(ext)){
   if(blob.type.startsWith('text/html'))return
   return (await blob.slice(0,1024).text()).trim().split(/\r?\n/)[0]
 }
 const bitmap=await createImageBitmap(blob)
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 const dimensions=original||bitmap.width+"x"+bitmap.height
 const scale=Math.min(1,850/Math.max(bitmap.width,bitmap.height))
 c.width=Math.max(1,bitmap.width*scale)
 c.height=Math.max(1,bitmap.height*scale)
 ctx.fillStyle='white'
 ctx.fillRect(0,0,c.width,c.height)
 ctx.drawImage(bitmap,0,0,c.width,c.height)
 bitmap.close()
 model??=tf.setBackend('wasm').then(ok=>ok||tf.setBackend('cpu')).then(()=>mobilenet.load({version:2,alpha:1,modelUrl:path('model.json'),inputRange:[0,1]}))
 const choices=await model.then(m=>m.classify(c,10)).catch(()=>{model=null;return [{probability:0}]})
 const [best]=choices
 const canine=choices.filter(x=>dogs.has(x.className))
 if(dogs.has(best.className)&&canine.reduce((sum,x)=>sum+x.probability,0)>.6){
   if(best.probability>.45)return best.className.split(',')[0]
   return 'dog'
 }
 if(best.probability>=0.55)return best.className.split(',')[0]
 if(ocr){
   try{
     worker??=Tesseract.createWorker('eng',1,{workerPath:path('worker.min.js'),workerBlobURL:false,corePath:path('tesseract-core-lstm.wasm.js'),langPath:path(''),cacheMethod:'none'})
     const engine=await worker
     await engine.setParameters({tessedit_pageseg_mode:'11'})
     const {data}=await engine.recognize(c,{}, {blocks:true,text:true})
     const lines=(data.blocks||[]).flatMap(b=>b.paragraphs).flatMap(p=>p.lines)
       .map(line=>{
         const words=line.words.filter(w=>w.confidence>=85&&/^[a-z0-9][a-z0-9'-]*[.!?]?$/i.test(w.text))
         const text=words.map(w=>w.text).join(' ')
         const height=line.bbox.y1-line.bbox.y0
         if(words.length<2||words.length<line.words.length*.85||!/[a-z]{4}/i.test(text)||height<c.height*.025)return null
         return {text,height}
       }).filter(Boolean).sort((a,b)=>b.height-a.height)
     if(lines.length)return lines[0].text
   }catch(e){worker=null;console.warn(e)}
 }

 // When no subject is reliable, describe only measurable properties.
 const swatch=document.createElement('canvas')
 swatch.width=swatch.height=32
 const sample=swatch.getContext('2d')
 sample.drawImage(c,0,0,32,32)
 const rgb=sample.getImageData(0,0,32,32).data
 const bins={}
 for(let i=0;i<rgb.length;i+=4){
   const [r,g,b]=rgb.subarray(i,i+3)
   const high=Math.max(r,g,b),d=high-Math.min(r,g,b)
   const hue=(6+(high===r?(g-b)/d:high===g?2+(b-r)/d:4+(r-g)/d))%6
   const color=high<40?'black':d<25?(high>225?'white':high<95?'charcoal':'gray'):
     ['red','orange','yellow','green','green','teal','cyan','blue','blue','purple','pink','red'][Math.round(hue*2)%12]
   bins[color]=(bins[color]||0)+1
 }
 const palette=Object.keys(bins).sort((a,b)=>bins[b]-bins[a]).filter(k=>bins[k]>110).slice(0,2)
 const format=c.width===c.height?'square':c.width>c.height?'landscape':'portrait'
 return [...palette,format,dimensions].join('-')
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg.type!=='read')return
 const start=Date.now()
 queue=queue.then(()=>Date.now()-start<2000?read(msg):null).catch(e=>{console.warn(e);return {reason:e.name+" during recognition"}})
 queue.then(value=>reply(value||null))
 return true
})

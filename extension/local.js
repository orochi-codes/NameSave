let model,worker,queue=Promise.resolve()
const path=file=>chrome.runtime.getURL(file)
async function read({url,ext,ocr,dimensions:original,key,gemini=false,preview=false}){
 if(!/^(https?:|data:)/.test(url)||!/^(png|jfif|jpe?g|webp|gif|bmp|avif|txt|md|csv)$/i.test(ext))return
 const trusted=preview&&gemini&&/^https:\/\/([a-z0-9-]+\.)+googleusercontent\.com\//i.test(url)
 const r=await fetch(url,{credentials:trusted?'include':'omit',signal:AbortSignal.timeout(trusted?8000:1600)})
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
 const core=await rustCore
 const swatch=new OffscreenCanvas(32,32)
 const sample=swatch.getContext('2d')
 sample.drawImage(c,0,0,32,32)
 const fallback=describe(core,sample.getImageData(0,0,32,32).data,...dimensions.split('x').map(Number))
 if(key&&!gemini)chrome.runtime.sendMessage({type:'quick',key,fallback}).catch(()=>{})
 if(gemini){
   const top=await classifyArt(c).catch(()=>[])
   const [first,second]=top
   if(first&&first.score>=0.245&&first.name!=='blank image'){
     // Closely ranked icon variants support the category, not a specific glyph.
     if(first.name.includes('icon')&&top.filter(x=>x.name.includes('icon')).length>=2){
       if(c.width>c.height*1.25&&top.some(x=>x.name==='app icon collection'))return 'app icon collection'
       return 'app icon'
     }
     const sameFamily=['icon','jersey','logo','shirt'].some(k=>first.name.includes(k)&&second.name.includes(k))
     if((sameFamily||first.score-second.score>=0.008)&&!['dog','cat','text document','advertising poster'].includes(first.name))return first.name
   }
 }
 model??=tf.setBackend('wasm').then(ok=>ok||tf.setBackend('cpu')).then(()=>mobilenet.load({version:2,alpha:1,modelUrl:path('model.json'),inputRange:[0,1]}))
 const choices=await model.then(m=>m.classify(c,10)).catch(()=>{model=null;return [{probability:0}]})
 const [best]=choices
 const canine=choices.filter(x=>dogs.has(x.className))
 const kind=core.subject(best.probability,canine.reduce((sum,x)=>sum+x.probability,0),Number(dogs.has(best.className)))
 if(kind===2)return 'dog'
 if(kind===1)return best.className.split(',')[0]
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
         if(!core.headline(words.length,line.words.length,height,c.height)||!/[a-z]{4}/i.test(text))return null
         return {text,height}
       }).filter(Boolean).sort((a,b)=>b.height-a.height)
     if(lines.length)return lines[0].text
   }catch(e){worker=null;console.warn(e)}
 }

 return gemini?null:fallback
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg.type==='warmVision'){startVision().catch(()=>{vision=null});return}
 if(msg.type!=='read')return
 const start=Date.now()
 queue=queue.then(()=>Date.now()-start<2000?read(msg):null).catch(e=>{console.warn(e);return {reason:e.name+" during recognition"}})
 queue.then(value=>reply(value||null))
 return true
})

const pending=new Map()
const gemini=location.hostname==='gemini.google.com'
let lastPreview,enabled=true
if(gemini)chrome.runtime.sendMessage({type:'warm'}).catch(()=>{})
chrome.storage.local.get({enabled:true}).then(s=>enabled=s.enabled)
chrome.storage.onChanged.addListener(changes=>{
 if(changes.enabled){enabled=changes.enabled.newValue!==false;pending.clear();lastPreview=null}
})
function retain(url){
 if(!enabled||typeof url!=='string'||!url.startsWith('blob:'+location.origin+'/')||pending.has(url))return
 if(pending.size>=3)pending.delete(pending.keys().next().value)
 pending.set(url,fetch(url).then(r=>r.blob()).catch(()=>null))
 if(gemini){
  const record=pending.get(url)
  record.preview=record.then(async file=>{
   if(!file?.type.startsWith('image/')||file.size>16000000)return
   const bmp=await createImageBitmap(file)
   try{
     return snapshot(bmp)
   }finally{bmp.close()}
  }).catch(()=>null)
 }
 setTimeout(()=>pending.delete(url),12000)
}
if(gemini)window.addEventListener('namesave:blob',e=>retain(e.detail))
function prepareImage(img,selected){
 const src=img.currentSrc||img.src
 if(!enabled||!src||img.naturalWidth<140||img.naturalHeight<100)return
 if(!selected&&lastPreview===src)return
 lastPreview=src
 try{
   const msg={type:'gemini',src,selected}
   try{Object.assign(msg,snapshot(img))}catch{
     if(!/^https:/.test(src))return
   }
   chrome.runtime.sendMessage(msg).catch(()=>{})
 }catch{}
}
function snapshot(photo){
 const canvas=document.createElement('canvas')
 const w=photo.naturalWidth||photo.width,h=photo.naturalHeight||photo.height,scale=Math.min(1,850/Math.max(w,h))
 canvas.width=Math.max(1,Math.round(w*scale))
 canvas.height=Math.max(1,Math.round(h*scale))
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='white'
 ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(photo,0,0,canvas.width,canvas.height)
 return {data:canvas.toDataURL('image/jpeg',.92),dimensions:w+'x'+h}
}
if(gemini)window.addEventListener('pointerover',e=>{
 if(e.isTrusted&&e.target instanceof HTMLImageElement)prepareImage(e.target,false)
},true)


const chatHost=/(^|\.)(facebook\.com|messenger\.com|gemini\.google\.com|chatgpt\.com|web\.whatsapp\.com|claude\.ai|flow\.google\.com)$/.test(location.hostname)
let recent
function remember(event){
 if(!event.isTrusted)return
 const control=event.target.closest?.('button,[role=button],[role=menuitem],a')
 let img=event.target.closest?.('img')
 if(!img&&control&&(/download|save image/i.test([control.title,control.ariaLabel,control.innerText].join(' '))||(gemini&&/more options|more actions/i.test(control.ariaLabel)))){
   // Only associate a control with one unambiguous visible image.
   for(let el=control.parentElement;el&&(!gemini||el!==document.body);el=el.parentElement){
     const candidates=Array.from(el.querySelectorAll('img')).filter(i=>{
       const r=i.getBoundingClientRect()
       return r.width>=140&&r.height>=100&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth
     })
     if(candidates.length){if(candidates.length===1)img=candidates[0];break}
   }
 }
 if(gemini&&control&&!img&&/more options|more actions/i.test(control.ariaLabel)){
   const r=control.getBoundingClientRect()
   img=Array.from(document.images).find(i=>{
     const b=i.getBoundingClientRect()
     return b.width>=140&&b.height>=100&&b.left<=r.left&&b.right>=r.left&&b.top<=r.top&&b.bottom>=r.top
   })
 }
 if(img&&gemini&&control)prepareImage(img,true)
 if(img&&!gemini)recent={url:img.currentSrc||img.src,time:Date.now()}
}
if(chatHost){
 window.addEventListener('contextmenu',remember,true)
 window.addEventListener('click',event=>{
   remember(event)
   const a=event.target.closest?.('a[download]')
   if(!a?.href.startsWith('blob:'+location.origin+'/'))return
   retain(a.href)
 },true)
}
async function pixels(src){
 if(!src)return
 if(/^https:\/\//.test(src))return {preview:src}
 if(!src.startsWith('blob:'+location.origin+'/')&&!src.startsWith('data:image/'))return
 const source=pending.get(src)||fetch(src).then(r=>r.blob())
 pending.delete(src)
 if(source.preview)return source.preview
 const b=await source
 if(!b||b.size>16000000)return
 if(gemini&&b.type.startsWith('image/')){
   const bmp=await createImageBitmap(b)
   try{return snapshot(bmp)}finally{bmp.close()}
 }
 return new Promise(resolve=>{
   const reader=new FileReader()
   reader.onload=()=>resolve({data:reader.result})
   reader.onerror=()=>resolve()
   reader.readAsDataURL(b)
 })
}
chrome.runtime.onMessage.addListener(({urls,pin,filename,allowRecent},sender,reply)=>{
 if(pin&&/(^|\.)pinterest\.com$/.test(location.hostname)){
   const link=Array.from(document.links).find(a=>a.pathname==='/pin/'+pin+'/'&&a.querySelector('img'))
   const photo=link?.querySelector('img')
   const src=photo?.currentSrc||photo?.src
   if(src&&/^https:\/\/i\.pinimg\.com\//.test(src))reply(src)
   return
 }
 if(!urls)return
 const img=Array.from(document.images).find(i=>urls.includes(i.currentSrc||i.src))
 const link=Array.from(document.links).find(a=>urls.includes(a.href))
 const alt=img?.alt||link?.title||link?.innerText?.trim().slice(0,100)
 const blob=urls.find(u=>u.startsWith('blob:')&&new URL(u).origin===location.origin)
 if(chatHost||blob){
   const matched=chatHost&&Array.from(document.images).find(i=>{
     try{
       const u=new URL(i.currentSrc||i.src)
       return /\.fbcdn\.net$/.test(u.hostname)&&u.pathname.split('/').pop()===filename
     }catch{return false}
   })
   const fallback=matched?.currentSrc||(allowRecent&&recent&&Date.now()-recent.time<12000&&recent.url)
   if(allowRecent)recent=null
   ;(async()=>{
     const result=blob&&await pixels(blob).catch(()=>null)
     return result||await pixels(fallback)|| (alt?{alt}:null)
   })().then(reply,()=>reply(null))
   return true
 }
 if(img||link)reply({alt})
})

// A browser image document already has the decoded pixels. No second network request.
if(document.contentType.startsWith('image/')&&document.images.length===1){
 const photo=document.images[0]
 chrome.storage.local.get({enabled:true}).then(async({enabled})=>{
   if(!enabled)return
   await photo.decode()
   return chrome.runtime.sendMessage({type:'standalone',...snapshot(photo)})
 }).catch(()=>{})
}

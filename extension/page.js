// A generated download link may be detached and its blob revoked immediately.
const pending=new Map()

const chatHost=/(^|\.)(facebook\.com|messenger\.com|gemini\.google\.com|chatgpt\.com|web\.whatsapp\.com|claude\.ai|flow\.google\.com)$/.test(location.hostname)
let recent
function remember(event){
 if(!event.isTrusted)return
 const control=event.target.closest?.('button,[role=button],[role=menuitem],a')
 let img=event.target.closest?.('img')
 if(!img&&control&&/download|save image/i.test([control.title,control.ariaLabel,control.innerText].join(' '))){
   // Only associate a control with one unambiguous visible image.
   for(let el=control.parentElement;el;el=el.parentElement){
     const candidates=Array.from(el.querySelectorAll('img')).filter(i=>{
       const r=i.getBoundingClientRect()
       return r.width>=140&&r.height>=100&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth
     })
     if(candidates.length){if(candidates.length===1)img=candidates[0];break}
   }
 }
 if(img)recent={url:img.currentSrc||img.src,time:Date.now()}
}
if(chatHost){
 window.addEventListener('contextmenu',remember,true)
 window.addEventListener('click',event=>{
   remember(event)
   const a=event.target.closest?.('a[download]')
   if(!a?.href.startsWith('blob:'+location.origin+'/'))return
   const url=a.href
   if(pending.size>=3)pending.delete(pending.keys().next().value)
   pending.set(url,fetch(url).then(r=>r.blob()).catch(()=>null))
   setTimeout(()=>pending.delete(url),12000)
 },true)
}
async function pixels(src){
 if(!src)return
 if(/^https:\/\//.test(src))return {preview:src}
 if(!src.startsWith('blob:'+location.origin+'/')&&!src.startsWith('data:image/'))return
 const source=pending.get(src)||fetch(src).then(r=>r.blob())
 pending.delete(src)
 const b=await source
 if(!b||b.size>16000000)return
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
   const canvas=document.createElement('canvas')
   const w=photo.naturalWidth,h=photo.naturalHeight,scale=Math.min(1,850/Math.max(w,h))
   canvas.width=Math.max(1,Math.round(w*scale))
   canvas.height=Math.max(1,Math.round(h*scale))
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='white'
   ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(photo,0,0,canvas.width,canvas.height)
   return chrome.runtime.sendMessage({type:'standalone',data:canvas.toDataURL('image/jpeg',.92),dimensions:w+'x'+h})
 }).catch(()=>{})
}

importScripts('names.js','core.js')
let creating
const status=text=>chrome.action.setTitle({title:'NameSave - '+text})
async function ready(){
 if(!await chrome.offscreen.hasDocument()){
   creating??=chrome.offscreen.createDocument({url:'local.html',reasons:['BLOBS','WORKERS'],justification:'Read downloaded images locally and run OCR'}).finally(()=>creating=null)
   await creating
 }
}
// Store only short-lived names or pending work, never the image bytes.
const prepared=new Map(),quick=new Map(),diagnostics=new Map()
chrome.storage.onChanged.addListener(()=>{prepared.clear()})
chrome.tabs.onRemoved.addListener(id=>{prepared.delete(id);diagnostics.delete(id)})
chrome.tabs.onUpdated.addListener((id,change)=>{if(change.url)prepared.delete(id)})
async function recognize(message,onQuick){
 const key=crypto.randomUUID()
 quick.set(key,onQuick)
 try{
   await ready()
   return await chrome.runtime.sendMessage({...message,type:'read',key})
 }finally{quick.delete(key)}
}
chrome.runtime.onMessage.addListener((msg,sender)=>{
 if(msg.type==='warm'&&sender.url?.startsWith('https://gemini.google.com/')){
   chrome.storage.local.get({enabled:true}).then(async s=>{
     if(s.enabled){await ready();await chrome.runtime.sendMessage({type:'warmVision'})}
   }).catch(()=>{})
   return
 }
 if(msg.type==='quick'&&sender.url===chrome.runtime.getURL('local.html')){
   quick.get(msg.key)?.(clean(msg.fallback))
   return
 }
 const gemini=msg.type==='gemini'&&sender.url?.startsWith('https://gemini.google.com/')
 if((msg.type!=='standalone'&&!gemini)||!sender.tab||sender.frameId!==0)return
 const id=sender.tab.id,url=sender.url.split('#')[0],now=Date.now()
 if(gemini)diagnostics.set(id,(msg.selected?'Selected ':'Hover ')+(msg.data?'canvas':new URL(msg.src).hostname))
 const existing=prepared.get(id)
 if(gemini&&existing?.src===msg.src&&now-existing.time<60000){
   if(msg.selected)existing.selected=now
   return
 }
 const entry={url,src:msg.src,time:now,selected:msg.selected?now:0}
 entry.job=(async()=>{
   const {enabled,ocr}=await chrome.storage.local.get({enabled:true,ocr:true})
   if(!enabled)return
   const result=await recognize({url:msg.data||msg.src,ext:'jpg',gemini,ocr,preview:gemini,dimensions:msg.dimensions},name=>entry.fast=name)
   if(gemini){
     diagnostics.set(id,diagnostics.get(id)+' '+(typeof result==='string'?'ready':result?.reason||'no subject'))
     status(typeof result==='string'?'Preview ready':result?.reason||'Preview unavailable')
   }
   if(typeof result==='string')return clean(result)
 })().catch(()=>null)
 prepared.set(id,entry)
 entry.job.then(name=>{if(!name&&prepared.get(id)===entry)prepared.delete(id)})
 if(prepared.size>20)prepared.delete(prepared.keys().next().value)
})
async function analyze(item,ext,budget={}){
 const {enabled,ocr}=await chrome.storage.local.get({enabled:true,ocr:true})
 if(!enabled)return
 const urls=[item.finalUrl,item.url].filter(Boolean)

 const generated=budget.gemini
 const candidates=generated?[...prepared.values()].filter(e=>e.selected&&Date.now()-e.selected<10000):[]
 for(const entry of prepared.values()){
   const direct=!generated&&!entry.src&&urls.some(u=>u.split('#')[0]===entry.url)
   const selected=generated&&entry.selected&&Date.now()-entry.selected<10000&&
     (item.referrer===entry.url||((!item.referrer||item.referrer==='https://gemini.google.com/')&&candidates.length===1))
   if(Date.now()-entry.time<180000&&(direct||selected)){
     if(selected)entry.selected=0
     budget.entry=entry
     const name=await entry.job
     if(name){if(!budget.done)status('Ready from image');return name}
   }
 }
 let page,preview
 const pin=item.filename.match(/^(\d{8,})\./)?.[1]
 if(pin&&[...urls,item.referrer].some(u=>/^(blob:)?https:\/\/([\w-]+\.)*(pinterest\.com|pinimg\.com)\//i.test(u))){
   const tabs=await chrome.tabs.query({url:'https://*.pinterest.com/*'})
   for(const t of tabs){
     preview=await chrome.tabs.sendMessage(t.id,{pin}).catch(()=>null)
     if(preview)break
   }
 }
 const image=/^(png|jfif|jpe?g|webp|gif|bmp|avif)$/i.test(ext)
 const blob=urls.find(u=>u.startsWith('blob:'))
 const source=new URL(blob||item.referrer||urls[0])
 const origin=source.origin
 if(generated)budget.info=source.protocol+' '+urls[0].split(':')[0]+' '+candidates.length+' '+[...diagnostics.values()].slice(-1).join('')
 const facebook=urls.some(u=>/^https:\/\/[\w.-]+\.fbcdn\.net\//i.test(u))
 if(!preview&&(blob||item.referrer||facebook||generated)){
   const patterns=generated?['https://gemini.google.com/*']:[]
   if(/^https?:/.test(origin))patterns.push(origin+'/*')
   if(facebook)patterns.push('https://*.facebook.com/*','https://*.messenger.com/*')
   const tabs=patterns.length?await chrome.tabs.query({url:patterns}):[]
   tabs.sort((a,b)=>Number(b.active)-Number(a.active))
   for(const tab of tabs.slice(0,6)){
     const allowRecent=image&&tab.active&&(!item.referrer||tab.url===item.referrer||new URL(tab.url).origin===origin)
     page=await chrome.tabs.sendMessage(tab.id,{urls,filename:item.filename,allowRecent}).catch(()=>null)
     if(page?.data||page?.preview||(!image&&page?.alt))break
   }
 }
 await ready()
 status(preview?'Reading matched pin':page?.data?'Reading temporary image':'Reading '+urls[0].split(':')[0]+' source')
 const read=url=>recognize({url,ext,ocr,gemini:generated,dimensions:page?.dimensions},name=>budget.fast=name)
 const primary=preview||page?.data||(blob&&page?.preview)||urls[0]
 let result=await read(primary)
 if((!result||result.reason)&&page?.preview&&primary!==page.preview)result=await read(page.preview)
 if(budget.done)return
 if(result?.reason){status(result.reason+' '+(budget.info||''));return}
 status(result?'Recognized content':'Image unavailable '+(budget.info||''))
 return clean(result)||(!image?clean(page?.alt):'')
}
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
 const m=/^([^/\\]+)\.(png|jfif|jpe?g|webp|gif|bmp|avif|txt|md|csv|pdf|docx?|xlsx?|pptx?|zip|mp4|mp3)$/i.exec(item.filename)
 if(!m||!placeholder(m[1])||item.byExtensionId||item.fileSize>16000000){suggest();return}
 let done=false
 function finish(name){
   if(done)return
   done=true
   budget.done=true
   clearTimeout(timer)
   if(name)suggest({filename:name+'.'+m[2],conflictAction:'uniquify'})
   else suggest()
 }
 status('Checking download')
 const gemini=/^gemini[_ -]/i.test(item.filename)||[item.url,item.finalUrl,item.referrer].some(u=>/^(blob:)?https:\/\/gemini\.google\.com\//i.test(u))
 const budget={gemini}
 const rapid=()=>gemini?undefined:budget.entry?.fast||budget.fast
 const timer=setTimeout(()=>{
   const fast=rapid()
   status(fast?'Quick image description':'Image not ready '+(budget.info||''))
   finish(fast)
 },gemini?2400:1800)
 analyze(item,m[2],budget).then(name=>finish(name||rapid()),e=>{if(!done)status('Could not read download '+e.name);finish(rapid())})
 return true
})

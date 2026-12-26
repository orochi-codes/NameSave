importScripts('names.js')
let creating
const status=text=>chrome.action.setTitle({title:'NameSave - '+text})
async function ready(){
 if(!await chrome.offscreen.hasDocument()){
   creating??=chrome.offscreen.createDocument({url:'local.html',reasons:['BLOBS','WORKERS'],justification:'Read downloaded images locally and run OCR'}).finally(()=>creating=null)
   await creating
 }
}
// Store only short-lived names or pending work, never the image bytes.
const prepared=new Map()
chrome.storage.onChanged.addListener(()=>prepared.clear())
chrome.tabs.onRemoved.addListener(id=>prepared.delete(id))
chrome.tabs.onUpdated.addListener((id,change)=>{if(change.url)prepared.delete(id)})
chrome.runtime.onMessage.addListener((msg,sender)=>{
 if(msg.type!=='standalone'||!sender.tab||sender.frameId!==0)return
 const id=sender.tab.id,url=sender.url.split('#')[0]
 const job=(async()=>{
   const {enabled,ocr}=await chrome.storage.local.get({enabled:true,ocr:true})
   if(!enabled)return
   await ready()
   const result=await chrome.runtime.sendMessage({type:'read',url:msg.data,ext:'jpg',ocr,dimensions:msg.dimensions})
   if(typeof result==='string')return clean(result)
 })().catch(()=>null)
 const entry={url,job,time:Date.now()}
 prepared.set(id,entry)
 job.then(name=>{if(!name&&prepared.get(id)===entry)prepared.delete(id)})
 if(prepared.size>20)prepared.delete(prepared.keys().next().value)
})
async function analyze(item,ext){
 const {enabled,ocr}=await chrome.storage.local.get({enabled:true,ocr:true})
 if(!enabled)return
 const urls=[item.finalUrl,item.url].filter(Boolean)
 for(const entry of prepared.values()){
   if(Date.now()-entry.time<180000&&urls.some(u=>u.split('#')[0]===entry.url)){
     const name=await entry.job
     if(name){status('Ready from image tab');return name}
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
 const facebook=urls.some(u=>/^https:\/\/[\w.-]+\.fbcdn\.net\//i.test(u))
 if(!preview&&(blob||item.referrer||facebook)){
   const patterns=[]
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
 const read=url=>chrome.runtime.sendMessage({type:'read',url,ext,ocr})
 const primary=preview||page?.data||(blob&&page?.preview)||urls[0]
 let result=await read(primary)
 if((!result||result.reason)&&page?.preview&&primary!==page.preview)result=await read(page.preview)
 if(result?.reason){status(result.reason);return}
 status(result?'Recognized content':'Image unavailable')
 return clean(result)||(!image?clean(page?.alt):'')
}
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
 const m=/^([^/\\]+)\.(png|jfif|jpe?g|webp|gif|bmp|avif|txt|md|csv|pdf|docx?|xlsx?|pptx?|zip|mp4|mp3)$/i.exec(item.filename)
 if(!m||!placeholder(m[1])||item.byExtensionId||item.fileSize>16000000){suggest();return}
 let done=false
 function finish(name){
   if(done)return
   done=true
   clearTimeout(timer)
   if(name)suggest({filename:name+'.'+m[2],conflictAction:'uniquify'})
   else suggest()
 }
 status('Checking download')
 const timer=setTimeout(()=>{status('Analysis timed out');finish()},3000)
 analyze(item,m[2]).then(finish,e=>{status('Could not read download '+e.name);finish()})
 return true
})

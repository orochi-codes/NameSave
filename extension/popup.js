chrome.storage.local.get({enabled:true,ocr:true}).then(settings=>{
 for(const key in settings){
   const el=document.getElementById(key)
   el.checked=settings[key]
   el.onchange=()=>chrome.storage.local.set({[key]:el.checked})
 }
})

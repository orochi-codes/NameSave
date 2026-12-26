const rustCore=WebAssembly.instantiateStreaming(fetch(chrome.runtime.getURL('namesave.wasm')))
 .then(({instance})=>instance.exports)
const colorNames=['','black','white','charcoal','gray','red','orange','yellow','green','teal','cyan','blue','purple','pink']
function describe(core,rgba,width,height){
 const data=new Uint8Array(core.memory.buffer,core.pixels(),4096)
 data.set(rgba)
 const pair=core.colors()
 const shape=width===height?'square':width>height?'landscape':'portrait'
 return [colorNames[pair&255],colorNames[pair>>8],shape,width+'x'+height].filter(Boolean).join('-')
}

const fs=require('node:fs'),assert=require('node:assert/strict')
const core=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('extension/namesave.wasm'))).exports
let seed=42
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24)
const data=new Uint8Array(core.memory.buffer,core.pixels(),4096)
for(let i=0;i<1000;i++){
 const levels=Array.from({length:1+(rand()%12)},()=>[rand(),rand(),rand(),255])
 const bins=new Map()
 for(let j=0;j<4096;j+=4){
  const pixel=levels[rand()%levels.length]
  data.set(pixel,j)
  const [r,g,b]=pixel,h=Math.max(r,g,b),d=h-Math.min(r,g,b)
  const hue=(6+(h===r?(g-b)/d:h===g?2+(b-r)/d:4+(r-g)/d))%6
  const color=h<40?1:d<25?(h>225?2:h<95?3:4):[5,6,7,8,8,9,10,11,11,12,13,5][Math.round(hue*2)%12]
  bins.set(color,(bins.get(color)||0)+1)
 }
 const [a=0,b=0]=[...bins.keys()].sort((a,b)=>bins.get(b)-bins.get(a)).filter(k=>bins.get(k)>110)
 assert.equal(core.colors(),a|(b<<8))
}
console.log('1000 palette comparisons passed')

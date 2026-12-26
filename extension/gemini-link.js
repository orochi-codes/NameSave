// A detached anchor never bubbles through document. Let the isolated script
// retain the exact blob before the site revokes it, without delaying the click.
(()=>{
 const native=HTMLAnchorElement.prototype.click
 HTMLAnchorElement.prototype.click=function click(){
   if(this instanceof HTMLAnchorElement&&this.href.startsWith('blob:'+location.origin+'/')){
     window.dispatchEvent(new CustomEvent('namesave:blob',{detail:this.href}))
   }
   return native.apply(this,arguments)
 }
})()

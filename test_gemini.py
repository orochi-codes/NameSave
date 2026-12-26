"""No login or external Gemini requests. Emulate a detached download link and immediate URL revocation."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,time,json,sys,base64
with sync_playwright() as p,tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
 x=Path('extension').resolve()
 profile=Path(d)/'Default'
 profile.mkdir()
 (profile/'Preferences').write_text(json.dumps({'download':{'default_directory':d,'prompt_for_download':False}}))
 c=p.chromium.launch_persistent_context(d,channel='chromium',headless=True,downloads_path=d,args=[f'--disable-extensions-except={x}',f'--load-extension={x}'])
 w=(c.service_workers or [c.wait_for_event('serviceworker')])[0]
 a=c.new_page()
 c.new_cdp_session(a).send('Browser.setDownloadBehavior',{'behavior':'default'})
 a.route('**/*',lambda r:r.fulfill(content_type='text/html',body="""<title>Unrelated title</title><img width="200" height="150" alt="Unrelated"><section><img width="370"><button aria-label="More options">...</button></section><aside><button onclick="save()">Download</button></aside><script>
 function save(){
 const link=document.createElement('a')
 link.download='Gemini_Generated_Image_ae22c3b78ca9821d.jpg'
 link.href=URL.createObjectURL(window.file)
 link.click()
 URL.revokeObjectURL(link.href)
 }
 </script>"""))
 a.goto('https://gemini.google.com/app/test')
 raw=Path(sys.argv[1]).read_bytes()
 a.evaluate("""async data=>{window.file=await (await fetch('data:image/jpeg;base64,'+data)).blob();let i=document.querySelector('section img');i.src=URL.createObjectURL(file);await i.decode()}""",base64.b64encode(raw).decode())
 w.evaluate('''()=>{const original=analyze;self.times=[];self.analyze=async(...args)=>{let start=performance.now();let result=await original(...args);times.push(Math.round(performance.now()-start));return result}}''')
 # A freshly started model can exceed the deadline. Leave the original
 # intact in that case. Explicit menu downloads below must identify the dog.
 for n in range(3):
  if n:
   a.locator('section img').hover()
   a.locator('section button').click()
   w.evaluate('''async()=>{for(let i=0;i<80;i++){const item=[...prepared.values()].find(x=>x.selected);if(item)return await item.job;await new Promise(r=>setTimeout(r,50))}}''')
  t=time.monotonic()
  a.locator('aside button').click()
  for _ in range(130):
   files=w.evaluate("async()=> (await chrome.downloads.search({state:'complete',orderBy:['-startTime']})).map(i=>i.filename)")
   if len(files)>n:break
   a.wait_for_timeout(40)
  path=Path(files[0])
  print(n,path.name,round((time.monotonic()-t)*1000),'ms',w.evaluate('()=>chrome.action.getTitle({})'),flush=True)
  assert path.parent==Path(d) and path.read_bytes()==raw
  if '--baseline' not in sys.argv:
   assert 'landscape' not in path.name and 'portrait' not in path.name and 'square' not in path.name
   if n: assert path.name.startswith('samoyed')
 print('Analysis durations (ms)',w.evaluate('()=>times'))
 c.close()

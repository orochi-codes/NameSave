from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
import sys,json,tempfile,time,base64
class Site(BaseHTTPRequestHandler):
 def do_GET(self):
  image=self.path.endswith('.jpg')
  self.send_response(200)
  self.send_header('Content-Type','image/jpeg' if image else 'text/html')
  self.end_headers()
  self.wfile.write(photo if image else b'<body>unrelated page title</body>')
photo=Path(sys.argv[1]).read_bytes()
server=ThreadingHTTPServer(('127.0.0.1',0),Site)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p,tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
 profile=Path(d)/'Default'
 profile.mkdir()
 (profile/'Preferences').write_text(json.dumps({'download':{'default_directory':d,'prompt_for_download':False}}))
 x=Path("extension").resolve()
 c=p.chromium.launch_persistent_context(d,channel='chromium',headless=True,downloads_path=d,args=[f'--disable-extensions-except={x}',f'--load-extension={x}'])
 w=(c.service_workers or [c.wait_for_event('serviceworker')])[0]
 a=c.new_page()
 a.goto(f'http://127.0.0.1:{server.server_port}/')
 url=a.evaluate("""()=>{let c=document.createElement('canvas');c.width=700;c.height=160;let g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,700,160);g.fillStyle='black';g.font='bold 64px Arial';g.fillText('Summer Market',50,100);return c.toDataURL()}""")
 c.new_cdp_session(a).send('Browser.setDownloadBehavior',{'behavior':'default'})
 for source,filename,expected,raw in [
     (a.url+'sample.jpg','received_12903842154231.jpg','samoyed',photo),
     (url,'image.png','summer-market',base64.b64decode(url.split(',')[1])),
     (a.url+'sample.jpg','snowy-dog.jpg','snowy-dog',photo)]:
  blob=a.evaluate("async src=>URL.createObjectURL(await (await fetch(src)).blob())",source)
  b=c.new_page()
  start=time.perf_counter()
  b.goto(blob)
  b.locator('img').evaluate('i=>i.decode()')
  b.wait_for_timeout(int(sys.argv[2]) if len(sys.argv)>2 else 650)
  t=time.perf_counter()
  b.evaluate("""filename=>{const link=document.createElement('a');link.download=filename;link.href=location.href;document.body.append(link);link.click()}""",filename)
  for _ in range(100):
   files=w.evaluate("url=>chrome.downloads.search({url,state:'complete'}).then(items=>items.map(i=>i.filename))",blob)
   if files:break
   b.wait_for_timeout(40)
  ms=round((time.perf_counter()-t)*1000)
  path=Path(files[0])
  print(filename,'=>',path.name,ms,'ms after click,',round((time.perf_counter()-start)*1000),'ms since open',flush=True)
  assert path.parent==Path(d) and path.read_bytes()==raw
  assert path.stem==expected,(expected,path.stem)
  assert ms<3000,ms
  b.close()
 c.close()

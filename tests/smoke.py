from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 import os
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
 p=b.new_page(viewport={'width':1600,'height':720})
 p.on('pageerror',lambda e:print('ERROR',e))
 p.on('console',lambda e:print(e.text[:130]))
 # Exercise the optional identification header with a reserved, offline URL.
 p.route('**/catalog.js',lambda route: route.fulfill(
  content_type='text/javascript',
  body=route.fetch().text().replace("const projectURL = ''", "const projectURL = 'https://example.org/roomdial'")))
 p.goto('http://127.0.0.1:8765/');p.wait_for_timeout(900)
 p.evaluate("$('showLyrics').click()");p.wait_for_timeout(450)
 def layout():
  return p.evaluate("""()=>{const box=id=>$(id).getBoundingClientRect();return [parseFloat(getComputedStyle($('title')).fontSize),box('bars').height,box('rail').width,document.querySelector('section').clientWidth]}""")
 p.click('#settings')
 p.fill('#client','1'*32)
 calls=[]
 def mock(route):
  req=route.request
  calls.append((req.method,req.url.split('?')[0]))
  headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'}
  if req.method=='OPTIONS': return route.fulfill(status=204,headers=headers)
  if '/authorize?' in req.url:
   from urllib.parse import parse_qs,urlsplit
   state=parse_qs(urlsplit(req.url).query)['state'][0]
   return route.fulfill(status=302,headers={'Location':'http://127.0.0.1:8765/?state='+state+'&code=fake'})
  if '/api/token' in req.url:return route.fulfill(json=dict(access_token='fake',refresh_token='fake',expires_in=3600),headers=headers)
  if req.method!='GET':return route.fulfill(status=204,headers=headers)
  t=dict(name='Test Track',uri='a',artists=[dict(name='Test Artist')],duration_ms=150000,album=dict(images=[dict(url='lake.webp')]))
  if '/queue' in req.url:return route.fulfill(json={'currently_playing':t,'queue':[dict(name='Queue Test',artists=[])]},headers=headers)
  return route.fulfill(json=dict(item=t,is_playing=True,progress_ms=136000,device=dict(name='Test Speaker')),headers=headers)
 p.route('https://*.spotify.com/**',mock)
 p.click('#login');p.wait_for_timeout(1800)
 print(calls,p.inner_text('#title'),p.inner_text('#up'))
 assert p.inner_text('#title')=='Test Track' and 'Queue Test' in p.inner_text('#up')
 p.click('#settings')
 p.check('#showLyrics')
 p.set_input_files('#lrcFiles',[dict(name='Test Artist - Test Track.lrc',mimeType='text/plain',buffer=b'[00:00.00]A new day\n[02:15.00]<02:15.00>Only <02:16.00>today <02:20.00>again\n[02:22.00]\n[02:25.00]Some extra words for a very long test line to fit on this screen'),dict(name='bad.lrc',mimeType='text/plain',buffer=b'wrong')])
 p.wait_for_timeout(200)
 print(p.inner_text('#lrcStatus'))
 assert '1 imported, 1 skipped' in p.inner_text('#lrcStatus')
 p.click('#close')
 for m in [False,True]:
  p.evaluate('(m)=>{minimal=m;applyMinimal();update(item,false,136100)}',m)
  p.wait_for_timeout(500)
  assert p.inner_text('#lyrics .active .lit').strip()=='today'
  assert p.is_visible('#lyrics .active') and p.is_hidden('#device')
  area=layout()
  p.evaluate("update(item,false,143000)");p.wait_for_timeout(500)
  assert layout()[1]>area[1] and not p.is_visible('#lyrics .active')
  p.evaluate("update(item,false,145500)");p.wait_for_timeout(400)
  assert p.evaluate("document.querySelector('#lyrics .active').scrollWidth <= $('lyrics').clientWidth")
  p.evaluate("update(item,false,1000)");p.wait_for_timeout(350)
  assert p.inner_text('#lyrics .active')=='A new day'
 p.evaluate('minimal=false;applyMinimal();update(item,true,136000)')
 p.set_input_files('#lrcFiles',dict(name='test.lyricsfile.yaml',mimeType='text/plain',buffer=b'''version: "1.0"
metadata: {artist: Test Artist, title: Test Track}
lines:
  - text: An open window
    start_ms: 135000
    end_ms: 138000
    words:
      - {text: "An ", start_ms: 135000}
      - {text: "open ", start_ms: 136000}
      - {text: window, start_ms: 137000}
'''))
 p.wait_for_timeout(400)
 p.evaluate('update(item,false,136200)');p.wait_for_timeout(400)
 assert p.inner_text('#lyrics .active .lit').strip()=='open'
 p.evaluate('update(item,false,138200)');p.wait_for_timeout(400)
 assert p.locator('#lyrics .active').count()==0
 print('YAML, explicit line end and LRC fallback passed')
 print(p.evaluate("""async()=>{
 const t=parseTtml('<tt xmlns="http://www.w3.org/ns/ttml"><body><p begin="0:01.000" end="0:05.000"><span begin="0:01.000">All</span> <span begin="0:02.000">clear</span></p></body></tt>');
 if(!t[0].timed||t[0].words[1].start!==2000||t[0].words[0].text!=='All ')throw Error('TTML');
 const real=window.fetch;let calls=[];
 const song={name:'Demo',artists:[{name:'Test'}],duration_ms:200000,id:'1234567890123456789012'};
 const row={trackName:'Demo',artistName:'Test',duration:200,hasSyncedLyrics:true,id:42,hasWordSync:true};
 try{
 window.fetch=async(url,opt)=>{if(url.startsWith('https://lrclib.net/')!==!!opt.headers['Lrclib-Client'])throw Error('header scope');
 calls.push(opt.method);return new Response(JSON.stringify([row]))};
 const inspect=()=>inspectCatalog(song,new AbortController().signal);
 if(!(await inspect()).includes('#42')||calls.length!==1)throw Error('first');
 row.duration=212;
 if(!(await inspect()).includes('AMLL TTML found')||calls.join()!=='GET,GET,HEAD')throw Error('fallback');
 return 'TTML, wrong duration rejection, LRCLIB priority and AMLL fallback passed'
 }finally{window.fetch=real}
 }"""))
 p.evaluate("update(item,true,136000)")
 p.click('#play');p.wait_for_timeout(400);assert ('PUT','https://api.spotify.com/v1/me/player/pause') in calls
 p.click('#settings');p.click('#logout');assert p.evaluate('!localStorage.refresh')
 print('OK')
 print(p.evaluate("""async()=>{
  store.folderOn='1';live=true; $('showLyrics').checked=true;$('preview').checked=false;
  let reads=0, checks=0;
  const track=id=>({id,uri:'spotify:track:'+id,name:id,artists:[{name:'Demo'}],duration_ms:180000});
  let playingId='alpha',queued='beta',pos=1000;
  folderHandle={queryPermission:async()=>'granted',async *entries(){
    for(const id of ['alpha','beta','gamma'])yield ['Demo - '+id+'.lrc',{kind:'file',async getFile(){
      reads++;return new File(['[00:00.00]'+id],id+'.lrc')
    }}]
  }};
  api=async path=>path==='/queue'?(checks++,{queue:[track(queued)],currently_playing:track(playingId)}):{item:track(playingId),progress_ms:pos,is_playing:true};
  const cycle=async()=>{await poll();clearTimeout(timer);await Promise.all([...inFlight.values()]);renderLyrics(pos)};
  await cycle();await cycle();
  if(checks!==1||reads!==2||!memory.has('track:beta'))throw Error('early '+checks+' '+reads);
  queued='gamma';pos=161000;await cycle();
  if(checks!==2||reads!==3||!memory.has('track:gamma'))throw Error('refresh');
  playingId='gamma';pos=1000;await cycle();
  if(reads!==3||currentCue.words[0].text!=='gamma')throw Error('handoff');
  memory.clear();folderHandle=null;await warmSong(track('gamma'));
  if(!memory.has('track:gamma'))throw Error('offline cache');
  return $('cacheStats').textContent;
 }"""))
 p.reload();p.wait_for_timeout(600)
 assert p.evaluate("async()=>!!(await cachedFile('track:beta'))")
 assert p.evaluate("""async()=>{await resetCache();return !(await cachedFile('track:beta'))&&localRows({name:'Test Track',artists:[{name:'Test Artist'}]}).length>0}""")
 print('Queue changed, offline, restart and clearing passed')

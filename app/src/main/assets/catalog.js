'use strict';
const clean=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const wordRows=rows=>rows.some(row=>row.timed);
function timedRows(lines){
 if(!Array.isArray(lines)||lines.length>4096)throw Error();
 const rows=[];
 let budget=262144;
 for(const line of lines){
  const list=line?.words;
  const start=line?.start_ms??list?.[0]?.start_ms;
  if(!Number.isFinite(start))continue;
  let words=[],timed=false;
  if(Array.isArray(list)&&list.length&&list.length<=512){
   if((budget-=list.length)<0)throw Error();
   if(list.every((w,i)=>typeof w?.text==='string'&&Number.isFinite(w.start_ms)&&(!i||w.start_ms>=list[i-1].start_ms))){
    words=list.map(w=>({start:w.start_ms,text:w.text}));
    timed=true;
   }
  }
  if(!timed&&typeof line.text==='string'&&line.text.trim())words=[{start,text:line.text}];
  for(const w of words)if((budget-=w.text.length)<0)throw Error();
  rows.push({start,words,timed,end:Number.isFinite(line.end_ms)&&line.end_ms>start?line.end_ms:undefined});
 }
 if(!rows.some(r=>r.words.length))throw Error();
 return rows.sort((a,b)=>a.start-b.start);
}
function ttmlTime(s){
 if(!s)return;
 if(/^\d+(\.\d+)?ms$/.test(s))return parseFloat(s);
 if(/^\d+(\.\d+)?s$/.test(s))return Math.round(parseFloat(s)*1000);
 if(/^(\d+:)?\d+:\d+(\.\d+)?$/.test(s))return Math.round(s.split(':').reduce((t,n)=>60*t+Number(n),0)*1000);
}
function parseTtml(text){
 if(/<!DOCTYPE/i.test(text))throw Error();
 const xml=new DOMParser().parseFromString(text,'application/xml');
 if(xml.documentElement.localName!=='tt')throw Error();
 const lines=[];
 for(const p of xml.getElementsByTagNameNS('*','p')){
  let plain='',words=[];
  function walk(el){
   for(const node of el.childNodes){
    if(node.nodeType===3){
     const t=node.data.replace(/\s+/g,' ');
     plain+=t;if(words.length)words[words.length-1].text+=t;
    }else if(node.localName==='span' && !Array.from(node.attributes).some(a=>a.localName==='role'&&/bg|translat|roman/i.test(a.value))){
     const start_ms=ttmlTime(node.getAttribute('begin'));
     if(start_ms==null)walk(node);
     else{words.push({text:node.textContent,start_ms});plain+=node.textContent}
    }
   }
  }
  walk(p);
  lines.push({text:plain,words,start_ms:ttmlTime(p.getAttribute('begin')),end_ms:ttmlTime(p.getAttribute('end'))});
 }
 return timedRows(lines);
}
function importTimed(file,text,parseOnly=false){
 let artist,title,rows,kind;
 const stem=file.name.replace(/(?:\.lyricsfile)?\.(?:yaml|yml|lyricsfile|ttml|lrc)$/i,'');
 const split=stem.indexOf(' - ');
 if(/\.lrc$/i.test(file.name)){
  artist=text.match(/^\s*\[ar:([^\]]+)\]/im)?.[1];title=text.match(/^\s*\[ti:([^\]]+)\]/im)?.[1];
  rows=parseLrc(text);kind='lrc';
 }else if(/\.ttml$/i.test(file.name)){
  rows=parseTtml(text);kind='ttml';
 }else if(/\.(yaml|yml|lyricsfile)$/i.test(file.name)){
  const doc=jsyaml.load(text,{schema:jsyaml.JSON_SCHEMA});
  artist=doc.metadata?.artist;title=doc.metadata?.title;rows=timedRows(doc.lines);kind='yaml';
 }else throw Error();
 if(split>0){artist=artist||stem.slice(0,split);title=title||stem.slice(split+3)}
 if(parseOnly){if(!rows.some(c=>c.words.length))throw Error();return rows}
 if(!artist?.trim()||!title?.trim()||!rows.some(c=>c.words.length))throw Error();
 const key=lyricKey(artist,title);
 if(kind==='lrc')store.setItem(key,text);
 else store.setItem(lrcPrefix+kind+':'+key,JSON.stringify(rows));
}
function localRows(song){
 const keys=[...new Set([song.artists?.[0]?.name,artists(song)].filter(Boolean).map(a=>lyricKey(a,song.name)))];
 let fallback=[];
 for(const kind of ['yaml','ttml','lrc'])for(const key of keys){
  const raw=store.getItem(kind==='lrc'?key:lrcPrefix+kind+':'+key);
  if(!raw)continue;
  try{
   const rows=kind==='lrc'?parseLrc(raw):JSON.parse(raw);
   if(wordRows(rows))return rows;
   if(!fallback.length)fallback=rows;
  }catch{}
 }
 return fallback;
}
// Optional public contact for LRCLIB. Set to your published repository URL.
const projectURL = 'https://github.com/thedestroyer1101/RoomDial';
let pendingCatalog,blockedUntil=0;
async function catalogFetch(url,signal,method='GET'){
 const headers={};
 if(new URL(url).origin==='https://lrclib.net'){
  if(!projectURL)throw Error('No public project URL configured');
  headers['Lrclib-Client']='RoomDial v0.1 ('+projectURL+')';
 }
 const r=await fetch(url,{method,signal,headers,credentials:'omit',referrerPolicy:'no-referrer'});
 if(r.status===429||r.status===503)blockedUntil=Date.now()+1000*(Number(r.headers.get('Retry-After'))||60);
 if(r.status===404&&method==='HEAD')return false;
 if(!r.ok)throw Error();
 return method==='HEAD'?true:r.json();
}
async function inspectCatalog(song,signal){
 const artist=song.artists?.[0]?.name;
 if(!artist||!song.name||!song.duration_ms)return 'Missing track details';
 if(Date.now()<blockedUntil)return 'Catalog rate limit · try later';
 const q=new URLSearchParams({track_name:song.name,artist_name:artist});
 let result='LRCLIB unavailable';
 try{
  const records=await catalogFetch('https://lrclib.net/api/v2/search?'+q,signal);
  const matches=records.filter(r=>clean(r.trackName)===clean(song.name)&&[clean(artist),clean(artists(song))].includes(clean(r.artistName))&&Math.abs(r.duration*1000-song.duration_ms)<=2000&&!r.instrumental);
  const score=r=>(clean(r.albumName)===clean(song.album?.name)?0:3000)+Math.abs(r.duration*1000-song.duration_ms);
  const best=matches.filter(r=>r.hasWordSync===true).sort((a,b)=>score(a)-score(b))[0];
  if(best)return 'LRCLIB · word timing listed · #'+best.id;
  result=matches.some(r=>r.hasSyncedLyrics)?'LRCLIB · line timing only':'LRCLIB · no timed match';
 }catch{if(signal.aborted)throw Error()}
 const id=song.id||song.uri?.split(':').pop();
 if(!/^[a-zA-Z0-9]{22}$/.test(id))return result+' · no Spotify track ID';
 try{
  const exists=await catalogFetch('https://raw.githubusercontent.com/amll-dev/amll-ttml-db/main/spotify-lyrics/'+id+'.ttml',signal,'HEAD');
  return result+(exists?' · AMLL TTML found (timing unverified)':' · no AMLL file for this ID');
 }catch{return result+' · AMLL unavailable'}
}
function checkCatalog(song){
 pendingCatalog?.abort();pendingCatalog=null;
 const status=$('catalogStatus');
 status.textContent='';
 if(!$('catalog').checked||!$('showLyrics').checked)return;
 if(!projectURL){status.textContent='Set projectURL in catalog.js to enable online checks.';return}
 if(!live||!song||song.type==='episode'){status.textContent='Waiting for a Spotify track';return}
 const c=pendingCatalog=new AbortController();
 status.textContent='Checking timing availability…';
 const timeout=setTimeout(()=>c.abort(),18000);
 inspectCatalog(song,c.signal).then(s=>{if(c===pendingCatalog)status.textContent=s})
 .catch(()=>{if(c===pendingCatalog)status.textContent='Catalog lookup timed out'})
 .finally(()=>clearTimeout(timeout));
}

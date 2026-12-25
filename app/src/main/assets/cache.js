'use strict';
const maxCache=50*1024*1024;
const memory=new Map(),inFlight=new Map();
let askedEarly=false,folderHandle=null,epoch=0,dbReady;
const libraryEnabled=()=>store.folderOn==='1';
const trackKey=s=>'track:'+(s?.id||s?.uri||[s?.name,artists(s),s?.duration_ms].join('|'));
function readyLyrics(song){
 const own=localRows(song),auto=memory.get(trackKey(song));
 return own.length && (wordRows(own)||!auto||!wordRows(auto))?own:auto||own;
}
function transact(name,mode,fn){
 return dbReady.then(db=>new Promise((resolve,reject)=>{
  const tx=db.transaction(name,mode),s=tx.objectStore(name);
  let value;
  tx.oncomplete=()=>resolve(value);
  tx.onabort=()=>reject(tx.error);
  fn(s,v=>value=v);
 }));
}
function showTotals({size=0,count=0}={}){
 $('cacheStats').textContent=count+' cached · '+(size/1048576).toFixed(2)+' / 50 MiB';
}
function stats(){
 return transact('files','readonly',s=>{
  s.get('totals').onsuccess=e=>showTotals(e.target.result);
 });
}
async function saveFile(key,file,token){
 const bytes=new TextEncoder().encode(file.text);
 if(bytes.length>262144||token!==epoch)return;
 await transact('files','readwrite',s=>{
  if(token!==epoch)return;
  const old=s.get(key);
  s.get('totals').onsuccess=e=>{
   const data=e.target.result||{key:'totals',size:0,count:0};
   data.size+=bytes.length-(old.result?.bytes.length||0);
   if(!old.result)data.count++;
   s.put({key,name:file.name,bytes,time:Date.now()});
   function finish(){s.put(data);showTotals(data)}
   if(data.size<=maxCache){finish();return}
   s.index('time').openCursor().onsuccess=event=>{
    const c=event.target.result;
    if(!c||data.size<=maxCache){finish();return}
    if(c.value.key!==key){data.size-=c.value.bytes.length;data.count--;c.delete()}
    c.continue();
   };
  };
 });
}
function cachedFile(key){
 return transact('files','readwrite',(s,done)=>{
  s.get(key).onsuccess=e=>{
   const r=e.target.result;
   if(r){r.time=Date.now();s.put(r);done({name:r.name,text:new TextDecoder().decode(r.bytes)})}
  };
 });
}
async function findFiles(song){
 const key=(song.artists?.[0]?.name||artists(song))+' - '+song.name;
 const id=song.id||song.uri?.split(':').pop()||'';
 if(android){
  const res=await fetch('/library?'+new URLSearchParams({key,id}),{cache:'no-store'});
  const list=await res.json();
  if(!Array.isArray(list))throw Error();
  return list;
 }
 if(!folderHandle||await folderHandle.queryPermission({mode:'read'})!=='granted')throw Error();
 const result=[];
 for await(const [name,h] of folderHandle.entries()){
  if(h.kind!=='file')continue;
  const stem=name.replace(/(?:\.lyricsfile)?\.(?:yaml|yml|lyricsfile|ttml|lrc)$/i,'');
  if(stem===name||!(clean(stem)===clean(key)||(id&&stem===id)))continue;
  try{
   const file=await h.getFile();
   if(file.size<=262144)result.push({name,text:await file.text()});
  }catch{}
  if(result.length===12)break;
 }
 return result;
}
async function loadSong(song,token){
 const key=trackKey(song);
 let candidates=[],hit;
 try{hit=await cachedFile(key)}catch{}
 if(hit)candidates=[hit];
 else candidates=await findFiles(song);
 let best;
 for(const file of candidates)try{
  const rows=importTimed(file,file.text,true);
  const score=(song.id&&file.name.startsWith(song.id+'.')?20:0)+(wordRows(rows)?10:0)+(/\.ttml$/i.test(file.name)?2:/\.lrc$/i.test(file.name)?1:3);
  if(!best||score>best.score)best={score,rows,file};
 }catch{}
 if(token!==epoch||!best)return false;
 memory.set(key,best.rows);
 while(memory.size>4){
  const old=[...memory.keys()].find(k=>k!==trackKey(item)&&k!==key);
  memory.delete(old);
 }
 if(item&&trackKey(item)===key)lyricTrack=null;
 if(!hit)try{await saveFile(key,best.file,token)}catch{msg('Cache unavailable · using memory')}
 return true;
}
async function warmSong(song,next=false){
 if(!song||song.type==='episode'||!libraryEnabled()||!$('showLyrics').checked)return;
 const key=trackKey(song),token=epoch;
 if(memory.has(key)){
  if(!next)cachedFile(key).catch(()=>{});
  return;
 }
 if(!inFlight.has(key))inFlight.set(key,loadSong(song,token));
 try{
  const found=await inFlight.get(key);
  if(token===epoch)$('folderState').textContent=(next?'Next · ':'Current · ')+song.name+(found?' · ready':' · no matching file');
 }catch{
  if(token===epoch)$('folderState').textContent='Reconnect the folder to read new files. Cached tracks remain available.';
 }finally{if(token===epoch)inFlight.delete(key)}
}
function warmCurrent(){
 askedEarly=false;
 if(live&&item)warmSong(item);
}
async function resetCache(){
 epoch++;memory.clear();inFlight.clear();lyricTrack=null;askedEarly=false;
 await transact('files','readwrite',s=>s.clear());
 await stats();
}
window.folderChanged=async function(on){
 store.folderOn=on?'1':'0';
 $('folderState').textContent=on?'Folder connected · read only':'No folder connected';
 if(!on)folderHandle=null;
 try{
  await transact('prefs','readwrite',s=>folderHandle?s.put(folderHandle,'folder'):s.delete('folder'));
  await resetCache();
 }catch{msg('Persistent storage unavailable')}
 if(on)warmCurrent();
};
function setupLibrary(){
 dbReady=new Promise((resolve,reject)=>{
  const req=indexedDB.open('roomdial-files',1);
  req.onupgradeneeded=()=>{
   req.result.createObjectStore('files',{keyPath:'key'}).createIndex('time','time');
   req.result.createObjectStore('prefs');
  };
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 $('folderState').textContent=libraryEnabled()?'Folder connected':'Connect a lyrics folder to preload the queue';
 $('connectFolder').onclick=async()=>{
  if(android){location.href='roomfolder://choose';return}
  if(!window.showDirectoryPicker){msg('Use desktop Chrome or Edge to connect a folder');return}
  try{
   const handle=await window.showDirectoryPicker({mode:'read'});
   if(folderHandle&&await handle.isSameEntry(folderHandle)){
    folderHandle=handle;warmCurrent();$('folderState').textContent='Folder reconnected';return;
   }
   folderHandle=handle;await window.folderChanged(true);
  }catch(e){if(e.name!=='AbortError')msg('Could not access this folder')}
 };
 $('disconnectFolder').onclick=()=>{if(android)location.href='roomfolder://disconnect';else window.folderChanged(false)};
 $('clearCache').onclick=()=>resetCache().then(()=>msg('Cache cleared')).catch(()=>msg('Cache unavailable'));
 stats().catch(()=>msg('Cache unavailable'));
 if(libraryEnabled()&&!android)transact('prefs','readonly',(s,done)=>{
  s.get('folder').onsuccess=e=>done(e.target.result)
 }).then(h=>{folderHandle=h;warmCurrent()}).catch(()=>msg('Reconnect the lyrics folder'));
}

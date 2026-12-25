'use strict';
// Timed text only. No recording, transcription, or lyric network requests.
const lrcPrefix='rd.lrc.';
const lyricKey=(artist,title)=>lrcPrefix+[artist,title].map(s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')).join(' - ');
function parseLrc(data){
 const offset=Number(data.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0);
 const time=(m,s)=>Math.round((Number(m)*60+Number(s.replace(',','.')))*1000)-offset;
 const rows=[];
 for(const raw of data.split(/\r?\n/)){
  const head=raw.match(/^\s*((?:\[\d{1,3}:\d{2}(?:[.,]\d{1,3})?\]\s*)+)(.*)$/);
  if(!head)continue;
  const stamps=Array.from(head[1].matchAll(/\[(\d+):([\d.,]+)\]/g),m=>time(m[1],m[2]));
  const parts=head[2].trim().split(/<(\d{1,3}):([0-5]\d(?:[.,]\d{1,3})?)>/);
  if(stamps.length*parts.length>12000 || rows.length+stamps.length>4096)throw Error('Large file');
  for(const start of stamps){
   const words=[];
   if(parts[0])words.push({start,text:parts[0]});
   for(let i=1;i<parts.length;i+=3)words.push({start:time(parts[i],parts[i+1])+start-stamps[0],text:parts[i+2]});
   rows.push({start,words,timed:parts.length>1});
  }
 }
 return rows.sort((a,b)=>a.start-b.start);
}
function sampleLines(lines){
 const rows=[];
 for(let i=0;i<38;i++){
  const start=i*6000,parts=lines[i%lines.length].split(' ');
  rows.push({start,timed:true,words:parts.map((w,j)=>({text:(j?' ':'')+w,start:start+5000*j/parts.length}))});
  if(i%6===4)rows.push({start:start+5200,words:[]});
 }
 return rows;
}
const samples=[
 sampleLines(['We let the headlights lead','Out past the county line','Your jacket on the seat','To where the river bends','And the city disappears','The last light follows us']),
 sampleLines(['The water holds the sky','A silver sail unfolds','We drift where the moonlight falls','The shore is out of sight','You trace the stars in blue','The wind will take us home'])
];
// Night Drive demonstrates line timing. Blue Hour retains word timing.
for(const cue of samples[0]){
 if(cue.words.length)cue.words=[{start:cue.start,text:cue.words.map(w=>w.text).join('')}];
 cue.timed=false;
}
let expandedLyrics=false;
let lyricTrack,lyricLive,lyricRows=[],currentCue=null,lit=-1,layer=0;
function cueIndex(list,p){
 let lo=0,hi=list.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].start<=p)lo=mid+1;else hi=mid}
 return lo-1;
}
function fitLine(){
 const box=$('lyrics').children[layer];
 box.style.fontSize='';
 if(box.clientWidth && box.scrollWidth>box.clientWidth){
  const size=parseFloat(getComputedStyle(box).fontSize);
  box.style.fontSize=Math.max(9,size*(box.clientWidth-3)/box.scrollWidth)+'px';
 }
}
function renderLyrics(p){
 if(lyricTrack!==item?.name+'|'+(item?.uri||item?.id) || lyricLive!==live){
  lyricTrack=item?.name+'|'+(item?.uri||item?.id);lyricLive=live;
  lyricRows=[];
  if(item && $('showLyrics').checked){
   if(!live)lyricRows=samples[index];
   else lyricRows=readyLyrics(item);
  }
 }
 const expanded=!mic && (live || !$('animate').checked);
 if(expanded!==expandedLyrics){
  expandedLyrics=expanded;
  $('sound').classList.toggle('lyricsOnly',expanded);
  if(currentCue)fitLine();
 }
 const i=cueIndex(lyricRows,p);
 let cue=lyricRows[i];
 if(!cue?.words.length || p>=(cue.end??Math.max(cue.start+9500,cue.words[cue.words.length-1].start+2500)))cue=null;
 if(cue!==currentCue){
  const layers=$('lyrics').children;
  layers[layer].classList.remove('active');
  $('sound').classList.toggle('singing',!!cue);
  currentCue=cue;lit=-1;
  if(cue){
   layer=1-layer;
   const box=layers[layer];
   box.classList.toggle('sweep',!cue.timed);
   box.replaceChildren(...cue.words.map(word=>{
    const el=document.createElement('span');el.textContent=word.text;return el;
   }));
   fitLine();box.classList.add('active');
  }
 }
 if(cue && !cue.timed){
  // Use the same playback clock as the seek bar. Cap long instrumental gaps.
  const end=Math.min(lyricRows[i+1]?.start??Infinity,item.duration_ms||Infinity,cue.end??cue.start+9500);
  const fraction=Math.max(0,Math.min(1,(p-cue.start)/Math.max(1,end-cue.start)));
  const span=$('lyrics').children[layer].firstElementChild;
  const edge=(fraction*106-3).toFixed(2)+'%';
  if(span.style.getPropertyValue('--edge')!==edge)span.style.setProperty('--edge',edge);
 }else if(cue?.timed){
  const k=cueIndex(cue.words,p);
  if(k!==lit){
   const nodes=$('lyrics').children[layer].children;
   nodes[lit]?.classList.remove('lit');nodes[k]?.classList.add('lit');lit=k;
  }
 }
}
function setupLyrics(){
 const toggle=$('showLyrics'),files=$('lrcFiles'),status=$('lrcStatus');
 const keys=()=>Object.keys(store).filter(k=>k.startsWith(lrcPrefix));
 const refresh=(note='')=>{lyricTrack=null;status.textContent=note+keys().length+' saved locally · Artist - Title.lrc'};
 toggle.checked=store.showLyrics!=='0';
 $('catalog').checked=store.lookup==='1';
 $('catalog').onchange=()=>{store.lookup=$('catalog').checked?'1':'0';checkCatalog(item)};
 toggle.onchange=()=>{checkCatalog(item);warmCurrent();store.showLyrics=toggle.checked?'1':'0';refresh()};
 $('importLrc').onclick=()=>files.click();
 files.onchange=async()=>{
  let ok=0,skip=0;
  for(const file of files.files){
   try{
    if(file.size>262144)throw Error();
    importTimed(file,await file.text());ok++;
   }catch{skip++}
  }
  files.value='';refresh(ok+' imported, '+skip+' skipped. ');
 };
 let armed=false;
 $('forgetLrc').onclick=()=>{
  if(armed){keys().forEach(k=>store.removeItem(k));refresh();armed=false;$('forgetLrc').textContent='Clear lyrics';return}
  armed=true;$('forgetLrc').textContent='Confirm clear';
  setTimeout(()=>{armed=false;$('forgetLrc').textContent='Clear lyrics'},3500);
 };
 new ResizeObserver(fitLine).observe($('lyrics'));
 refresh();
}

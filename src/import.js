// Nothing is read until someone chooses or drops a folder, refreshes it or pastes totals.
const supportedRoots=['sessions','2026','archived_sessions'];
const rollout=/^rollout-20\d\d-\d\d-\d\dT\d\d[-_]\d\d[-_]\d\d(?:[.\-]\d{1,6})?-([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\.jsonl(\.zst)?$/i;
const sandboxDocument=/*ISOLATED*/'';
const browserCanPick=typeof window.showDirectoryPicker==='function'&&window.isSecureContext&&self===top;
let activeRead=0,frame=null,port=null,timeout=null;
let selectedHandle=null;
const errors={
  folder:'Choose the sessions folder or its 2026 subfolder. Never select your entire .codex folder.',
  drop:'Drop one Codex sessions folder, or choose it with the button below.',
  missing:'No supported Codex logs were found. Choose the sessions folder on the computer where you ran Codex.',
  empty:'No usable 2026 token events were found. The logs may be from another year or in a different format.',
  report:'Paste only a valid 2026 daily token report. Check for missing fields, extra text or conflicting dates.',
  range:'These counts fall outside the supported range. Nothing was imported.',
  blocked:'The private reader could not start. Try a recent desktop version of Chrome or Edge.',
  permission:'Access was not granted. You can try the alternate folder picker or keep exploring.',
  unsupported:'Folder selection is unavailable on this device. Try a desktop browser or use a daily totals report.',
  read:'Unable to read this folder. Check browser permissions and try again.'
};
function eligible(files,name,item) {
  const m=rollout.exec(name);
  if(!m)return;
  const id=m[1].toLowerCase(),plain=!m[2];
  if(!files.has(id)||plain&&!files.get(id).plain)files.set(id,{plain,item});
}
function numericFolder(root,depth,name) {
  const level=depth+(root==='2026'?1:0);
  return level===0?/^20\d\d$/.test(name):level===1?/^(0[1-9]|1[0-2])$/.test(name):level===2?/^(0[1-9]|[12]\d|3[01])$/.test(name):false;
}
function approvedPath(root,dirs){
  return dirs.length<=(root==='2026'?2:3)&&dirs.every((part,i)=>numericFolder(root,i,part));
}
function inputFiles(list){
  const files=new Map();
  let source=null;
  for(const item of list) {
    const parts=item.webkitRelativePath.split('/');
    const root=parts.shift(),name=parts.pop();
    if(!supportedRoots.includes(root)||(source&&source!==root))throw Error('folder');
    source=root;
    if(approvedPath(root,parts))eligible(files,name,item);
  }
  return [...files.values()].map(x=>x.item);
}
function currentRead(ver){
  return ver===activeRead&&$('setup').open;
}
// Dragged directories in Firefox / Safari expose FileSystemEntry instead of handles.
// Wrap them without opening files. All traversal and matching stays in chosenFiles.
function wrapDroppedEntry(entry){
  if(entry.isFile)return {
    name:entry.name,kind:'file',
    getFile:()=>new Promise((resolve,reject)=>entry.file(resolve,reject))
  };
  if(!entry.isDirectory)throw Error('drop');
  return {
    name:entry.name,kind:'directory',
    async *values(){
      const reader=entry.createReader();
      for(;;){
        const batch=await new Promise((resolve,reject)=>reader.readEntries(resolve,reject));
        if(!batch.length)return;
        for(const sub of batch)yield wrapDroppedEntry(sub);
      }
    }
  };
}
async function chosenFiles(handle,ver) {
  if(handle?.kind!=='directory'||!supportedRoots.includes(handle.name))throw Error('folder');
  const files=new Map();
  async function walk(dir,depth){
    if(!currentRead(ver))throw Error('cancel');
    for await(const item of dir.values()){
      if(!currentRead(ver))throw Error('cancel');
      if(item.kind==='directory'&&numericFolder(handle.name,depth,item.name))await walk(item,depth+1);
      if(item.kind==='file')eligible(files,item.name,item);
    }
  }
  await walk(handle,0);
  const selected=[],items=[...files.values()];
  for(let i=0;i<items.length;i+=24){
    if(!currentRead(ver))throw Error('cancel');
    const group=await Promise.all(items.slice(i,i+24).map(f=>f.item.getFile()));
    if(!currentRead(ver))throw Error('cancel');
    selected.push(...group);
    say('status','Preparing '+num(selected.length)+' of '+num(items.length)+' session files…');
  }
  return selected;
}
function endRead(){
  activeRead++;
  clearTimeout(timeout);
  port?.close();port=null;
  if(frame){frame.onload=null;frame.remove();frame=null}
  $('folderInput').value='';
  $('busyPanel').hidden=true;$('choosePanel').hidden=false;
  $('reportInput').value='';
  say('status','');
}
function showImportHelp(){
  if(!$('setup').open)$('setup').showModal();
  $('setup').scrollTop=0;
}
function startRead(){
  endRead();
  $('busyPanel').hidden=false;$('choosePanel').hidden=true;$('progress').removeAttribute('value');
  say('status','Looking for session files…');say('importError','');
  showImportHelp();
  return activeRead;
}
function problem(reason){
  endRead();
  say('importError',Object.hasOwn(errors,reason)?errors[reason]:errors.read);
  showImportHelp();
}
function replaceData(data) {
  showDesk();
  $('kinInput').value='';say('codeStatus','');
  if(location.hash.startsWith('#kin='))try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  since=-90;light=0;az=0;el=0;D=data;isSample=data.kind==='demo';section=-1;
  $('user').value=$('friend').value='';
  $('comparison').value='solo';$('duo').hidden=true;
  if(isSample)$('numbers').checked=true;
  gh=null;
  $('identity').checked=false;
  for (const id of ['message','result','caption','exportNote','comparisonNote'])if($(id))say(id,'');
  for (const id of ['screen','mini','figure3d']){
    const surface=$(id);
    if(surface instanceof HTMLCanvasElement)surface.getContext('2d')?.clearRect(0,0,surface.width,surface.height);
  }
  sync();
}
function processInSandbox(payload,ver,handle=null){
  if(!currentRead(ver))return;
  if(payload.files&&!payload.files.length){problem('missing');return}
  say('status','Reading token counts on this device…');
  const child=document.createElement('iframe');
  child.hidden=true;child.title='Isolated token counter';
  child.setAttribute('sandbox','allow-scripts');
  child.referrerPolicy='no-referrer';
  const link=new MessageChannel();
  port=link.port1;
  frame=child;
  const watchdog=()=>{clearTimeout(timeout);timeout=setTimeout(()=>{if(currentRead(ver))problem('blocked')},180000)};
  watchdog();
  port.onmessageerror=()=>{if(currentRead(ver))problem('blocked')};
  port.onmessage=({data})=>{
    if(!currentRead(ver))return;
    watchdog();
    if(data.failure){problem(data.failure);return}
    if(data.result){
      const d=data.result;
      selectedHandle=handle;
      endRead();$('setup').close();replaceData(d);
      window.scrollTo({top:0,behavior:'instant'});
      window.onKeykinReady?.();
      return;
    }
    if(Number.isInteger(data.step)&&data.all){
      $('progress').value=data.step/data.all;
      say('status','Reading '+num(data.step)+' of '+num(data.all)+' files on this device…');
    }
  };
  child.onload=()=>{
    if(!currentRead(ver))return;
    // Only the opaque inline frame receives the channel. Files then go through
    // this port, never through a network request or a page URL.
    try {
      child.contentWindow.postMessage('connect','*',[link.port2]);
      port.postMessage(payload);
      child.onload=null;
    }catch{problem('blocked')}
  };
  child.srcdoc=sandboxDocument;document.body.append(child);
}
async function scan(handle,ver=startRead()){
  if(!currentRead(ver))return;
  try{
    const files=await chosenFiles(handle,ver);
    const refreshable=typeof handle.requestPermission==='function'?handle:null;
    processInSandbox({files},ver,refreshable);
  }catch(error){if(currentRead(ver))problem(error.message)}
}
function fallbackPicker(){
  const input=$('folderInput');
  if(!('webkitdirectory' in input)){problem('unsupported');return}
  input.value='';
  try{input.click()}catch{problem('unsupported')}
}
// Both native calls must run synchronously inside the click gesture. The setup
// dialog is only shown for progress, recovery, or when explicitly requested.
async function pick(){
  if(!$('busyPanel').hidden||loading||rendering)return;
  window.onKeykinGesture?.();
  say('importError','');
  if(!browserCanPick){fallbackPicker();return}
  const ver=activeRead;
  try{
    const h=await window.showDirectoryPicker({mode:'read',id:'keykin-sessions'});
    if(ver===activeRead)await scan(h);
  }catch(error){
    if(ver!==activeRead)return;
    if(error.name==='AbortError'){showImportHelp();return}
    $('backupPicker').hidden=false;
    problem('permission');
  }
}
window.directKeykin=pick;

function bindFolderDrop(){
  const zone=$('dropKeykin');
  let timer;
  const hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
  const available=()=>!loading&&!rendering&&$('busyPanel').hidden&&!document.querySelector('dialog[open]:not(#setup)');
  const hide=()=>{
    clearTimeout(timer);zone.hidden=true;$('setup').classList.remove('dropActive');
  };
  function show(e){
    if(!hasFiles(e))return;
    e.preventDefault();
    if(!available()){e.dataTransfer.dropEffect='none';hide();return}
    e.dataTransfer.dropEffect='copy';
    if($('setup').open)$('setup').classList.add('dropActive');
    else zone.hidden=false;
    clearTimeout(timer);timer=setTimeout(hide,1000);
  }
  document.addEventListener('dragenter',show);
  document.addEventListener('dragover',show);
  document.addEventListener('dragleave',e=>{
    if(!e.relatedTarget&&(e.clientX<=0||e.clientY<=0||e.clientX>=innerWidth||e.clientY>=innerHeight))hide();
  });
  window.addEventListener('dragend',hide);
  window.addEventListener('blur',hide);
  document.addEventListener('drop',async e=>{
    hide();
    if(!hasFiles(e))return;
    e.preventDefault();
    if(!available())return;
    const items=Array.from(e.dataTransfer.items||[]).filter(i=>i.kind==='file');
    if(items.length!==1){problem('drop');return}
    window.onKeykinGesture?.();
    const item=items[0],ver=startRead();
    // Take both references within the drop event, before the first await.
    let entry=null,native=null;
    try{entry=item.webkitGetAsEntry?.()}catch{}
    try{native=await item.getAsFileSystemHandle?.()}catch{}
    if(!currentRead(ver))return;
    if(native?.kind==='directory')await scan(native,ver);
    else if(entry?.isDirectory)await scan(wrapDroppedEntry(entry),ver);
    else problem('drop');
  });
}
function updateImportUI(){
  const own=['device','report'].includes(D.kind);
  $('importNav').hidden=!own;
  $('refresh').hidden=!own||!selectedHandle;
  $('clearData').hidden=!own;
  $('startAgain').hidden=!own&&!pocket();
  if(pocket())$('clearData').hidden=false;
  $('newSource').hidden=own;
  $('swapSource').hidden=!own;
  $('sourceDetails').hidden=!own;
  if(own){
    const detail=D.kind==='device'&&!s.showNumbers?'Local estimate':D.kind==='device'?num(D.files)+' local '+(D.files===1?'session':'sessions')+' · Estimate only':'Pasted daily totals · Unverified';
    say('sourceLabel',detail);
    say('fileNotice',(D.skipped?num(D.skipped)+' unreadable files skipped. ':'')+(D.uncertain?'Some records could not be interpreted reliably.':''));
  }else {say('sourceLabel','');say('fileNotice','')}
}
function setupImports(){
  const windows=/Win/i.test(navigator.userAgentData?.platform||navigator.platform||'');
  const mac=/Mac/i.test(navigator.userAgentData?.platform||navigator.platform||'');
  say('path',windows?'%USERPROFILE%\\.codex\\sessions':'~/.codex/sessions');
  say('path',$('path').textContent+(windows?'\\2026':'/2026'));
  say('tip',windows?'Paste this path in the folder picker’s address bar.':mac?'In the picker, press ⇧⌘G and paste this path.':'In the picker, press Ctrl+L and paste this path.');
  $('copyPath').onclick=()=>copy('path','copyPath','[[copy]]');
  $('copyQuery').onclick=()=>copy('query','copyQuery','Copy prompt');
  $('chooseFolder').onclick=pick;
  $('backupPicker').onclick=()=>{window.onKeykinGesture?.();fallbackPicker()};
  $('folderInput').oncancel=()=>{if($('busyPanel').hidden)showImportHelp()};
  $('folderInput').onchange=e=>{
    try{
      const files=inputFiles(e.target.files);
      const ver=startRead();processInSandbox({files},ver);
    }catch(error){problem(error.message)}
  };
  $('useReport').onclick=()=>{
    window.onKeykinGesture?.();
    const report=$('reportInput').value;
    const ver=startRead();processInSandbox({report},ver);
  };
  $('setup').addEventListener('close',()=>{
    if(!$('setup').open){endRead();say('importError','')}
  });
  $('abortRead').onclick=()=>{endRead();say('importError','Import canceled.')};
  $('clearData').onclick=$('startAgain').onclick=()=>{
    selectedHandle=null;endRead();
    $('privacy').close();replaceData(demo());
  };
  $('refresh').onclick=async()=>{
    if(!selectedHandle||!$('busyPanel').hidden||loading||rendering)return;
    window.onKeykinGesture?.();
    const h=selectedHandle,ver=startRead();
    try{
      const access=await h.requestPermission({mode:'read'});
      if(!currentRead(ver))return;
      if(access==='granted')await scan(h,ver);
      else problem('permission');
    }catch{if(currentRead(ver))problem('permission')}
  };
  bindFolderDrop();
}

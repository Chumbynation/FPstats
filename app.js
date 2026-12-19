'use strict';
document.addEventListener('DOMContentLoaded', () => {
  const $ = id => document.getElementById(id);
  const pitch = $('pitch'), layer = $('eventLayer');
  const eventButtons = [...document.querySelectorAll('.event-button')];
  const halfButtons = [...document.querySelectorAll('#halfToggle button')];
  const filters = [...document.querySelectorAll('.filter-checkbox')];
  const cornerButtons = [...document.querySelectorAll('[data-corner]')];
  const events = {
    blue: {name:'Ball Won', color:'#1455e5'},
    red: {name:'Ball Lost', color:'#ef3838'},
    green: {name:'Goal', color:'#199542'},
    purple: {name:'Goal Conceded', color:'#76238e'},
    orange: {name:'Chance', color:'#ff9818'},
    pink: {name:'Chance Conceded', color:'#ff8ec7'},
    yellow: {name:'Free Kick For', color:'#ffe13b'},
    violet: {name:'Free Kick Against', color:'#a78bfa'},
    'corner-for': {name:'Corner For', color:'#64748b'},
    'corner-against': {name:'Corner Against', color:'#64748b'}
  };
  let history = [], selected = null, activeHalf = 1, view = 'all', ended = false;
  let elapsed = 0, startedAt = null, gesture = null, everStarted = false;
  let pendingAction = null;
  const confirmDialog=$('confirmDialog');
  function askConfirmation(title,message,buttonLabel,action) {
    pendingAction=action;
    $('confirmTitle').textContent=title;
    $('confirmMessage').textContent=message;
    $('confirmAction').textContent=buttonLabel;
    confirmDialog.showModal();
    $('cancelAction').focus();
  }
  $('cancelAction').addEventListener('click',()=>{pendingAction=null;confirmDialog.close();});
  confirmDialog.addEventListener('cancel',()=>{pendingAction=null;});
  $('confirmAction').addEventListener('click',()=>{
    const action=pendingAction; pendingAction=null; confirmDialog.close();
    if (action) action();
  });
  const now = () => performance.now();
  const matchSeconds = () => Math.floor((elapsed + (startedAt === null ? 0 : now()-startedAt))/1000);
  const formatTime = seconds => String(Math.floor(seconds/60)).padStart(2,'0') + ':' + String(seconds%60).padStart(2,'0');
  function updateClock() {
    $('clock').textContent = formatTime(matchSeconds());
    $('matchHalf').textContent = activeHalf === 1 ? 'First Half' : 'Second Half';
    $('startPause').textContent = ended ? 'Finished' : startedAt !== null ? 'Pause' : everStarted ? 'Resume' : 'Start';
    $('timerStatus').textContent = ended ? 'Full Time' : startedAt !== null ? 'Running' : everStarted ? 'Paused' : activeHalf === 2 ? 'Ready for second half' : 'Ready';
  }
  function pause() {
    if (startedAt !== null) { elapsed += now()-startedAt; startedAt = null; }
    updateClock();
  }
  $('startPause').addEventListener('click', () => {
    if (ended) return;
    if (startedAt !== null) pause();
    else { startedAt = now(); everStarted = true; updateClock(); }
  });
  $('resetTimer').addEventListener('click', () => {
    if (ended) return;
    const reset=()=>{startedAt=null;elapsed=0;everStarted=false;updateClock();};
    if (startedAt !== null || elapsed > 0) {
      askConfirmation('Reset timer','Reset the clock to 00:00? Recorded events and counters will be kept.','Reset Timer',reset);
    } else reset();
  });
  $('nextHalf').addEventListener('click', () => {
    if (ended) return;
    const minutes = Number($('halfLength').value);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 90) {
      $('halfLength').reportValidity(); return;
    }
    if (activeHalf === 2) return;
    askConfirmation('Start second half','End the first half and prepare the second half at '+minutes+':00?','Second Half',()=>{
      pause(); activeHalf = 2; elapsed = minutes*60000; everStarted = false;
      $('nextHalf').disabled = true; $('halfLength').disabled = true;
      setView('all'); updateClock();
    });
  });
  function updateMatchControls() {
    $('startPause').disabled=ended;
    $('resetTimer').disabled=ended;
    $('nextHalf').disabled=ended || activeHalf===2;
    $('halfLength').disabled=ended || activeHalf===2;
    $('endGame').disabled=ended;
    [...eventButtons,...cornerButtons].forEach(b=>{b.disabled=ended;});
  }
  $('endGame').addEventListener('click',()=>{
    if(ended)return;
    askConfirmation('End game','Stop the match timer and finish recording events? You can still view, correct and save the report.','End Game',()=>{
      pause();ended=true;gesture=null;setSelected(null);updateMatchControls();updateClock();
      $('selectionStatus').textContent='Full time — review and save your match report.';
    });
  });
  setInterval(updateClock, 200);
  function setSelected(type) {
    selected = type;
    eventButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.event === selected)));
    pitch.classList.toggle('armed', !!selected);
    $('selectionStatus').textContent = ended ? 'Full time — review and save your match report.' : selected ? events[selected].name + ' selected — click or drag on the pitch.' : 'Select an event, then click or drag on the pitch.';
  }
  eventButtons.forEach(b => b.addEventListener('click', () => {
    if (ended) return;
    if (view !== 'all' && view !== String(activeHalf)) setView(String(activeHalf));
    setSelected(selected === b.dataset.event ? null : b.dataset.event);
  }));
  function point(e) {
    const rect = pitch.getBoundingClientRect();
    return {x:Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)), y:Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))};
  }
  pitch.addEventListener('pointerdown', e => {
    if (ended || !selected || !e.isPrimary || e.button !== 0) return;
    e.preventDefault(); gesture = {id:e.pointerId, start:point(e), type:selected, time:matchSeconds(), half:activeHalf};
    pitch.setPointerCapture(e.pointerId);
  });
  pitch.addEventListener('pointerup', e => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const {type,start,time,half} = gesture;
    gesture = null;
    addEvent(type, start, point(e), time, half);
  });
  pitch.addEventListener('pointercancel', () => {gesture = null;});
  pitch.addEventListener('lostpointercapture', () => {gesture = null;});
  document.querySelectorAll('[data-corner]').forEach(b => b.addEventListener('click', () => addEvent(b.dataset.corner)));
  function addEvent(type, start = null, end = null, time = matchSeconds(), half = activeHalf) {
    if (ended) return;
    history.push({type, start, end, time, half});
    // Newly recorded events should be visible even when a different half or type was filtered.
    if (view !== 'all' && view !== String(half)) setView(String(half));
    if (filters.some(f => f.checked) && !filters.find(f=>f.dataset.filter===type)?.checked) filters.forEach(f=>{f.checked=false;});
    render();
  }
  function setView(next) {
    view = next;
    halfButtons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.half===view)));
    $('viewStatus').textContent = view === 'all' ? 'Full Game' : view === '1' ? 'First Half' : 'Second Half';
    render();
  }
  halfButtons.forEach(b => b.addEventListener('click', () => setView(b.dataset.half)));
  filters.forEach(f => f.addEventListener('change',render));
  $('undoButton').addEventListener('click', () => {history.pop(); render();});
  $('clearButton').addEventListener('click', () => {
    if (!history.length) return;
    askConfirmation('Clear events','Clear all recorded events and counters? The match timer will not be changed.','Clear Events',()=>{
      history=[];gesture=null;setSelected(null);render();
    });
  });
  $('newMatch').addEventListener('click', () => {
    const reset=()=>{
      pause(); elapsed=0; everStarted=false; history=[]; activeHalf=1; gesture=null; ended=false;
      $('halfLength').disabled=false; $('nextHalf').disabled=false;
      filters.forEach(f=>{f.checked=false;}); setSelected(null); setView('all'); updateClock();
      $('reportStatus').textContent=''; $('reportName').value=''; updateMatchControls();
    };
    if (history.length || startedAt !== null || elapsed || ended) {
      askConfirmation('Start new match','All match events, counters and match time will be cleared.','New Match',reset);
    } else reset();
  });
  const svg = (tag, attrs) => {
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    Object.entries(attrs).forEach(([key,val])=>el.setAttribute(key,val));
    return el;
  };
  function render() {
    const halfEvents = history.filter(e=>view==='all'||String(e.half)===view);
    const checked=filters.filter(f=>f.checked).map(f=>f.dataset.filter);
    const visible=halfEvents.filter(e=>!checked.length||checked.includes(e.type));
    ['yellow','violet','corner-for','corner-against'].forEach(type=>{
      $('count-'+type).textContent=String(halfEvents.filter(e=>e.type===type).length);
    });
    layer.replaceChildren();
    const width=pitch.clientWidth, height=pitch.clientHeight;
    layer.setAttribute('viewBox','0 0 '+width+' '+height);
    visible.filter(e=>e.end).forEach(e=>{
      const g=svg('g',{}), x=e.end.x*width, y=e.end.y*height, sx=e.start.x*width, sy=e.start.y*height;
      if (Math.hypot(x-sx,y-sy)>3) g.append(svg('line',{x1:sx,y1:sy,x2:x,y2:y,stroke:events[e.type].color,'stroke-width':2,'stroke-linecap':'round'}));
      const dot=svg('circle',{cx:x,cy:y,r:6,fill:events[e.type].color,stroke:'#20252a','stroke-width':1});
      const title=svg('title',{}); title.textContent=events[e.type].name+' • '+formatTime(e.time); dot.append(title); g.append(dot); layer.append(g);
    });
    const rows=visible.slice().reverse().map(e=>{
      const tr=document.createElement('tr');
      const zone=e.end ? e.end.x<1/3?'D3':e.end.x<2/3?'M3':'F3' : '—';
      [formatTime(e.time), e.half===1?'1st':'2nd',events[e.type].name,zone].forEach((value,i)=>{
        const td=document.createElement('td');
        if(i===2){const swatch=document.createElement('i');swatch.className='swatch';swatch.style.backgroundColor=events[e.type].color;td.append(swatch);}
        td.append(document.createTextNode(value));tr.append(td);
      });return tr;
    });
    $('eventLog').replaceChildren(...rows);
    $('eventCount').textContent=visible.length+' event'+(visible.length===1?'':'s');
    $('emptyLog').hidden=visible.length>0;
    $('emptyLog').textContent=history.length?'No events match this view.':'No events recorded.';
    $('undoButton').disabled=!history.length; $('clearButton').disabled=!history.length;
  }
  // Reports contain the full match, independently of pitch filters.
  const STORAGE_KEY='fpstats.savedReports.v1';
  let savedReports=[];
  let storageAvailable=true;
  try {
    const stored=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');
    if(Array.isArray(stored))savedReports=stored.filter(r=>r&&typeof r.name==='string'&&Array.isArray(r.history)).map(r=>{
      if(r.schemaVersion===2)return r;
      // Pre-update reports used pink for Free Kick Against, not Chance Conceded.
      return {...r,schemaVersion:2,history:r.history.map(e=>({...e,type:e.type==='pink'?'violet':e.type}))};
    });
  } catch {storageAvailable=false;}
  const zoneFor=e=>e.end ? e.end.x<1/3?'D3':e.end.x<2/3?'M3':'F3' : '-';
  const reportDate=()=>{
    const d=new Date();
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  };
  const reportCounts=r=>Object.entries(events).map(([type,info])=>({
    name:info.name,color:info.color,first:r.history.filter(e=>e.type===type&&e.half===1).length,second:r.history.filter(e=>e.type===type&&e.half===2).length
  }));
  function snapshot() {
    const name=$('reportName').value.trim() || 'FPstats Match - '+reportDate()+' '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
    return {schemaVersion:2,id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),name,date:reportDate(),savedAt:new Date().toISOString(),time:matchSeconds(),half:activeHalf,ended,history:JSON.parse(JSON.stringify(history))};
  }
  function persistReports() {
    try {localStorage.setItem(STORAGE_KEY,JSON.stringify(savedReports));storageAvailable=true;}
    catch {storageAvailable=false;}
    renderSaved();
    return storageAvailable;
  }
  function saveSnapshot(r) {
    savedReports.unshift(r);
    return persistReports();
  }
  const fileName=(r,extension)=>(r.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').trim()||'FPstats Match')+'.'+extension;
  function download(blob,name) {
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  const csvEscape=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
  function makeCSV(r) {
    const rows=[
      ['FPstats Match Report',r.name,r.date],['Match clock at export',formatTime(r.time)],['Match status',r.ended?'Full Time':'In Progress'],['Total events',r.history.length],[],
      ['Event Type','First Half','Second Half','Total'],
      ...reportCounts(r).map(c=>[c.name,c.first,c.second,c.first+c.second]),[],
      ['Time','Half','Event','Zone','Start X (%)','Start Y (%)','End X (%)','End Y (%)'],
      ...r.history.map(e=>[formatTime(e.time),e.half,events[e.type].name,zoneFor(e),e.start?(e.start.x*100).toFixed(2):'',e.start?(e.start.y*100).toFixed(2):'',e.end?(e.end.x*100).toFixed(2):'',e.end?(e.end.y*100).toFixed(2):''])
    ];
    return '\uFEFF'+rows.map(row=>row.map(csvEscape).join(',')).join('\r\n');
  }
  // The supplied pitch image is embedded directly in each PDF as JPEG.
  const pitchJPEG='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5ntQAeZ7UAHme1ADqACgAoAKACgAoAKACgAoAKACgDx79q34d6L4o+E3iLxXeC5h1XR/DV/Lpuo6bfS2lzGVQSbS8csfmRkxRmSN28uTykz04AOo/ZtH/GO3gI4xnwZpf/pJFQB3NABQAUAFAHz7+xwAPjr+0oB/0Wi3/wDUV8P0AfQVABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAeK/sFf8m/Sf9j14p/9P1/QB7VQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAcR+0b/wAm+eOf+xR1H/0megBP2b03fs8eBAB08IacP/JaOgDt1Xb3oAWgAoAKAPn39jn/AJLt+0p/2Wi3/wDUV8P0AfQVABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAeK/sFf8m/Sf9j14p/9P1/QB7VQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAcR+0b/wAm+eOf+xR1H/0megB37Nn/ACbx4F/7FDTv/SaOgDtaACgAoAKAPn39jn/ku37Sn/ZaLf8A9RXw/QB9BUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQB4r+wV/yb9J/2PXin/wBP1/QB7VQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAcL+0d/yb746/7FHUf/AEnegBf2bP8Ak3fwL/2KOnf+k0dAHc0AFABQAUAfPv7HP/Jdv2lP+y0W/wD6ivh+gD6CoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgDxX9gr/k36T/sevFP/AKfr+gD2qgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoA4X9o7/k33x1/wBijqP/AKTvQAv7Nn/Ju/gX/sUdO/8ASaOgDuaACgAoAKAPn39jn/ku37Sn/ZaLf/1FfD9AH0FQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFAHiv7BX/ACb9J/2PXin/ANP1/QB7VQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAcR+0b/yb545/wCxR1H/ANJnoAb+zZ/ybv4F/wCxR07/ANJo6AO5oAKACgAoA+ff2Of+S7ftKf8AZaLf/wBRXw/QB9BUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQB4p+wV/yb9J/wBj14p/9P1/QB7XQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAcR+0b/yb545/7FHUf/SZ6AG/s2f8m7+Bf+xR07/0mjoA7mgAoAKACgDwX9kiHT4/jp+0WLFv3n/C37Q3S/3ZD4U0DNAHvQGBigAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKAPOf2Z9M0jRfhcLTRdMitYX13Vp/KhGF3SahcSPgf77PQB6Krbu1AC0AFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAcL+0d/yb746/7FHUf/AEnegBf2bP8Ak3fwL/2KOnf+k0dAHc0AFABQAUAeGfsm3ltL8bv2h7aGz8ow/F21Qtvzv/4pfQznpx3oA9zoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKADI9aACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKAPLf2R9d0/wATfB1bzTBIY4PEWtW2+RNu5otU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ACgAoAKACgAoAKAPMP2UtfsPEPwg+2aZNvij8S63ASP78eqXUb/+Pq9AHpsfegB1ABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFAHDftKf8m8eOf+xUv/8A0Q9AB+zh/wAm/wDgf/sUdO/9J46AO5oAKACgAoA8D/ZC1LUL345ftIWd5eySx2nxktY7cSNnYv8AwimgcUAe+UAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQB4l+wN/yb/L/2PHij/wBP1/QB7bQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAcN+0p/ybx45/7FS/8A/RD0AH7OH/Jv/gf/ALFHTv8A0njoA7mgAoAKACgD59/Y5/5L5+0z/wBlqtf/AFFNAoA+gqACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoA8S/YG/5N/l/7HnxR/wCn6/oA9toAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKAOG/aU/5N48c/8AYqX/AP6IegA/Zw/5N/8AA/8A2KOnf+k8dAHc0AFABQAUAfP37Hf/ACXv9pj/ALLTa/8AqKeH6APoGgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKAPEv2Bv+Tf5f8AsefFH/p+v6APbaACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgDhv2lP+TePHP/YqX/8A6IegA/Zw/wCTf/A//Yo6d/6Tx0AdzQAUAFABQB8/fsd/8l7/AGmP+y02v/qKeH6APoGgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKAPEv2Bv+Tf5f+x58Uf8Ap+v6APbaACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgDhv2lP+TePHP/AGKl/wD+iHoAP2cP+Tf/AAP/ANijp3/pPHQB3NABQAUAFAHz9+x3/wAl7/aY/wCy02v/AKinh+gD6BoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgDxL9gb/k3+X/ALHnxR/6fr+gD22gAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoA4b9pT/k3jxz/2Kl//AOiHoAP2cP8Ak3/wP/2KOnf+k8dAHc0AFABQAUAfP37HhH/C/P2mB/1Wm2/9RTw/QB9A0AFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQB4l+wN/wAm/wAv/Y8+KP8A0/X9AHttABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQBwv7ShA/Z38ck/wDQqX3/AKIegBf2cP8Ak3/wP/2KOnf+k8dAHc0AFABQAUAfPn7Hp/4yB/aWH/VZ7f8A9RTw9QB9B0AFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFACbl/vD86AFyD0NABQAUAFABQAUAFABQAUAeI/sDf8kAl/wCx58Uf+n6/oA9uoAKACgAoAKACgAoAKAAkDqaACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAyPWgAoAKACgAoAKACgAoAKACgDhf2nCR+zr44IP/Mq3/wD6IegB/wCzoP8AjH7wMf8AqUdO/wDSaOgDt6ACgAoAKAPzm+KWh/FD4MftCfHH44fDP4ffF4/ECbx3Z6v4Rh0PSbu70LxRYw6HpELWM0PmfZgJ5ILq3+0eX5kRXzPMHAoA+qv+G5PDf/Rv3xa/8N9d/wCFAB/w274b/wCiAfFr/wAN7d/4UAH/AA274b/6IB8Wv/De3f8AhQAf8Nu+G/8AogHxa/8ADe3f+FAB/wANu+G/+iAfFr/w3t3/AIUAH/Dbvhv/AKIB8Wv/AA3t3/hQAf8ADbvhv/ogHxa/8N7d/wCFAB/w274b/wCiAfFr/wAN7d/4UAH/AA274b/6IB8Wv/De3f8AhQB1Gn/tJaXqS6e0Pwp8dAalbCeAt4VnHlrxxJx8h56UAc/c/tpaJazyQt+z58WX2SFd0fw/uz079KAI/wDhuDwqPvfAH4ug/wDZOrqgA/4bh8Kf9ED+Lv8A4bq7oAP+G4fCn/RA/i7/AOG6u6AD/huHwp/0QP4u/wDhurugA/4bh8Kf9ED+Lv8A4bq7oAP+G4fCn/RA/i7/AOG6u6AD/huHwp/0QP4u/wDhurugA/4bh8Kf9ED+Lv8A4bq7oAP+G4fCn/RA/i7/AOG6u6AD/huHwp/0QP4u/wDhurugA/4bh8Kf9ED+Lv8A4bq7oAP+G4fCn/RA/i7/AOG6u6AD/huHwp/0QP4u/wDhurugA/4bh8Kf9ED+Lv8A4bq7oAP+G4fCn/RA/i7/AOG6u6AD/huHwp/0QP4u/wDhurugA/4bh8Kf9ED+Lv8A4bq7oAs6H+2Lo2u6zBov/Chfilaefn/S7zwPOkK4/wBr/wCtQBNqn7Umi2Gn3GsP8IfiPKltem2aC38GzvNJ/wBNY06yRH++OKAM3/htfwvCuD8Bvi43/dOrugA/4be8Lf8ARAvi5/4bu7/woAP+G3vC3/RAvi5/4bu7/wAKAD/ht7wt/wBEC+Ln/hu7v/CgA/4be8Lf9EC+Ln/hu7v/AAoAP+G3vC3/AEQL4uf+G7u/8KAD/ht7wt/0QL4uf+G7u/8ACgA/4be8Lf8ARAvi5/4bu7/woAP+G3vC3/RAvi5/4bu7/wAKAPNP2Uv2jbj4S/CaTwl41/Z1+LMF6fFOu3kccfgG5fFvcatdzwHjp+6kSgD0+P8AbY8NHOP2f/i7/wCG7uqAG/8ADbPhn/ogHxd/8N3dUAH/AA2z4Z/6IB8Xf/Dd3VAB/wANs+Gf+iAfF3/w3d1QAf8ADbPhn/ogHxd/8N3dUAH/AA2z4Z/6IB8Xf/Dd3VAB/wANs+Gf+iAfF3/w3d1QBIf22PDQGT+z/wDF38fh3dUAW9P/AGuPDur6Pd60Pgz8S4PsWf8AQp/BM4uLjH/POMHL/hQAvin9rjQfCWojTm+C/wAStQ3RhhPpvgm5ljOf9oCgDN/4bi8P/wDRvfxa/wDCAuv8KAD/AIbb8P8A/Rv3xa/8N/df4UAH/Dbfh/8A6N++LX/hv7r/AAoAP+G2/D//AEb98Wv/AA391/hQAf8ADbfh/wD6N++LX/hv7r/CgA/4bb8P/wDRv3xa/wDDf3X+FAB/w234f/6N++LX/hv7r/CgA/4bb8P/APRv3xa/8N/df4UAH/Dbfh//AKN++LX/AIb+6/woAP8Ahtvw/wD9G/fFr/w391/hQAf8Nt+H/wDo374tf+G/uv8ACgA/4bb8P/8ARv3xa/8ADf3X+FAB/wANt+H/APo374tf+G/uv8KAD/htvw//ANG/fFr/AMN/df4UAH/Dbfh//o374tf+G/uv8KAD/htvw/8A9G/fFr/w391/hQAf8Nt+H/8Ao374tf8Ahv7r/CgB5/ba8P4P/GP3xZ/8N/df4UAdDB+0Zo0l0tsPhh49w2nm784+ELjyx/0x3Y/1v+z+tAGAf22vDQOD8Afi4Pr8Orv/AAoAP+G3PDH/AEQL4uf+G7u/8KAD/htzwx/0QL4uf+G7u/8ACgA/4bc8Mf8ARAvi5/4bu7/woAP+G3PDH/RAvi5/4bu7/wAKAD/htzwx/wBEC+Ln/hu7v/CgA/4bc8Mf9EC+Ln/hu7v/AAoAP+G3PDH/AEQL4uf+G7u/8KAD/htzwx/0QL4uf+G7u/8ACgDzfx78X4fjvea0njT4X/FXTNAttNW007Q/+EV1Wy/tCeVJPMluDbxEyx/6uMR+Z5fzSeZHJmMgA9/+AVhqGkfBLwhoesWElre2PhfT4Lu2mGGikS2jVlP4g0AdlQAUAFABQBHQAUAFABQAUAFABQAUAFABQARdqACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAwB0FABQAUAFABQAUAFABQAUAFAElAEdABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAFABQAUAEXagCSgAoA//2Q==';
  function makePDF(r) {
    const W=595,H=842,encoder=new TextEncoder(), bytes=s=>encoder.encode(s);
    const jpg=Uint8Array.from(atob(pitchJPEG),c=>c.charCodeAt(0));
    const objects=[null];
    const reserve=()=>{objects.push(null);return objects.length-1;};
    const put=(id,...parts)=>{objects[id]=parts.map(p=>typeof p==='string'?bytes(p):p);};
    const catalog=reserve(),pages=reserve(),font=reserve(),bold=reserve(),img=reserve();
    put(catalog,'<< /Type /Catalog /Pages '+pages+' 0 R >>');
    put(font,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    put(bold,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    put(img,'<< /Type /XObject /Subtype /Image /Width 674 /Height 418 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n',jpg,'\nendstream');
    const safe=s=>String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[\u2010-\u2015]/g,'-').replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&');
    const rgb=hex=>[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(3)).join(' ');
    const n=v=>Number(v).toFixed(2);
    let ops=[];
    const text=(s,x,y,size=11,b=false,col='#20252a')=>ops.push('BT /'+(b?'F2':'F1')+' '+size+' Tf '+rgb(col)+' rg 1 0 0 1 '+n(x)+' '+n(H-y)+' Tm ('+safe(s)+') Tj ET');
    const rect=(x,y,w,h,col)=>ops.push(rgb(col)+' rg '+n(x)+' '+n(H-y-h)+' '+n(w)+' '+n(h)+' re f');
    const line=(x1,y1,x2,y2,color='#d7dcdf',width=1)=>ops.push(rgb(color)+' RG '+n(width)+' w '+n(x1)+' '+n(H-y1)+' m '+n(x2)+' '+n(H-y2)+' l S');
    const circle=(x,y,rad,color)=>{
      y=H-y;const k=rad*.55228475;
      ops.push(rgb(color)+' rg 0.12 0.15 0.17 RG 0.75 w '+n(x+rad)+' '+n(y)+' m '+n(x+rad)+' '+n(y+k)+' '+n(x+k)+' '+n(y+rad)+' '+n(x)+' '+n(y+rad)+' c '+n(x-k)+' '+n(y+rad)+' '+n(x-rad)+' '+n(y+k)+' '+n(x-rad)+' '+n(y)+' c '+n(x-rad)+' '+n(y-k)+' '+n(x-k)+' '+n(y-rad)+' '+n(x)+' '+n(y-rad)+' c '+n(x+k)+' '+n(y-rad)+' '+n(x+rad)+' '+n(y-k)+' '+n(x+rad)+' '+n(y)+' c B');
    };
    const pageIds=[];
    function startPage(title) {
      ops=[];rect(0,0,W,64,'#173b52');text('FPstats',35,40,24,true,'#ffffff');text(title,365,39,13,true,'#ffffff');
    }
    function finishPage() {
      line(35,806,560,806);text('FPstats  |  '+r.date,35,824,10,false,'#64748b');text('Page '+(pageIds.length+1),509,824,10,false,'#64748b');
      const stream=bytes(ops.join('\n')+'\n'), content=reserve(),page=reserve();
      put(content,'<< /Length '+stream.length+' >>\nstream\n',stream,'\nendstream');
      put(page,'<< /Type /Page /Parent '+pages+' 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 '+font+' 0 R /F2 '+bold+' 0 R >> /XObject << /Pitch '+img+' 0 R >> >> /Contents '+content+' 0 R >>');
      pageIds.push(page);
    }
    startPage('MATCH REPORT');
    const title=r.name.length>49?r.name.slice(0,49):r.name;
    text(title,35,91,Math.min(18,510/Math.max(1,title.length)*1.04),true);
    if(r.name.length>49){const rest=r.name.slice(49,100);text(rest,35,111,Math.min(13,510/Math.max(1,rest.length)*1.04),true);}
    text(r.date+'   |   '+(r.ended?'Full Time':'Match in progress')+'   |   Clock: '+formatTime(r.time)+'   |   '+r.history.length+' events',35,131,11,false,'#52616a');
    const px=35,py=157,pw=525,ph=pw*418/674;
    text('Full match pitch - all plotted events',35,149,12,true);
    ops.push('q '+n(pw)+' 0 0 '+n(ph)+' '+n(px)+' '+n(H-py-ph)+' cm /Pitch Do Q');
    line(px+pw/3,py,px+pw/3,py+ph,'#b9b9b9',.7);line(px+pw*2/3,py,px+pw*2/3,py+ph,'#b9b9b9',.7);
    ['D3','M3','F3'].forEach((v,i)=>text(v,px+pw*(i+.5)/3-7,py+14,10,true));
    ops.push('q '+n(px)+' '+n(H-py-ph)+' '+n(pw)+' '+n(ph)+' re W n');
    r.history.filter(e=>e.end).forEach(e=>{
      const x=px+e.end.x*pw,y=py+e.end.y*ph,sx=px+e.start.x*pw,sy=py+e.start.y*ph;
      if(Math.hypot(x-sx,y-sy)>2)line(sx,sy,x,y,events[e.type].color,1.5);
      circle(x,y,4.2,events[e.type].color);
    });
    ops.push('Q');
    text('Event totals',35,507,14,true);
    rect(35,518,525,23,'#edf0f2');
    text('Event',47,534,10,true);text('1st half',301,534,10,true);text('2nd half',391,534,10,true);text('Total',490,534,10,true);
    reportCounts(r).forEach((c,i)=>{
      const y=557+i*22;circle(47,y-3,4,c.color);text(c.name,59,y,11);
      text(c.first,320,y,11);text(c.second,410,y,11);text(c.first+c.second,508,y,11,true);
      line(35,y+7,560,y+7,'#e3e7ea',.6);
    });
    text('Corners are counted separately and do not have a pitch location.',35,777,10,false,'#64748b');
    finishPage();
    const chunks=[];
    for(let i=0;i<r.history.length;i+=25)chunks.push(r.history.slice(i,i+25));
    if(!chunks.length)chunks.push([]);
    chunks.forEach((chunk,index)=>{
      startPage('EVENT LOG');text('All match events',35,95,18,true);text(r.name.slice(0,85),35,114,Math.min(10,510/Math.max(1,Math.min(85,r.name.length))),false,'#52616a');
      rect(35,128,525,24,'#edf0f2');text('#',47,144,10,true);text('Time',91,144,10,true);text('Half',165,144,10,true);text('Event',233,144,10,true);text('Zone',508,144,10,true);
      chunk.forEach((e,i)=>{
        const y=169+i*24;
        text(index*25+i+1,47,y,10);text(formatTime(e.time),91,y,11,true);text(e.half===1?'1st':'2nd',165,y,10);
        circle(228,y-3,3.6,events[e.type].color);text(events[e.type].name,239,y,11);text(zoneFor(e),508,y,11);
        line(35,y+8,560,y+8,'#e3e7ea',.6);
      });
      if(!chunk.length)text('No events recorded.',47,174,11,false,'#64748b');
      finishPage();
    });
    // Keep the existing full-match overview and log above, then add a
    // consistently structured pitch + log section for each event filter.
    function filteredPitch(list, top) {
      const x=35, w=525, h=w*418/674;
      ops.push('q '+n(w)+' 0 0 '+n(h)+' '+n(x)+' '+n(H-top-h)+' cm /Pitch Do Q');
      line(x+w/3,top,x+w/3,top+h,'#b9b9b9',.7);
      line(x+w*2/3,top,x+w*2/3,top+h,'#b9b9b9',.7);
      ['D3','M3','F3'].forEach((v,i)=>text(v,x+w*(i+.5)/3-7,top+14,10,true));
      ops.push('q '+n(x)+' '+n(H-top-h)+' '+n(w)+' '+n(h)+' re W n');
      list.filter(e=>e.start&&e.end).forEach(e=>{
        const ex=x+e.end.x*w,ey=top+e.end.y*h,sx=x+e.start.x*w,sy=top+e.start.y*h;
        if(Math.hypot(ex-sx,ey-sy)>2)line(sx,sy,ex,ey,events[e.type].color,1.5);
        circle(ex,ey,4.2,events[e.type].color);
      });
      ops.push('Q');
    }
    function filteredLog(list,offset,top,step) {
      rect(35,top,525,24,'#edf0f2');
      text('#',47,top+16,10,true);text('Time',91,top+16,10,true);
      text('Half',165,top+16,10,true);text('Event',233,top+16,10,true);text('Zone',508,top+16,10,true);
      list.forEach((e,i)=>{
        const y=top+41+i*step;
        text(offset+i+1,47,y,10);text(formatTime(e.time),91,y,11,true);
        text(e.half===1?'1st':'2nd',165,y,10);
        circle(228,y-3,3.6,events[e.type].color);text(events[e.type].name,239,y,11);
        text(zoneFor(e),508,y,11);
        line(35,y+7,560,y+7,'#e3e7ea',.6);
      });
      if(!list.length)text('No events recorded for this event type.',47,top+45,11,false,'#64748b');
    }
    Object.entries(events).forEach(([type,info])=>{
      const filtered=r.history.filter(e=>e.type===type);
      const first=filtered.filter(e=>e.half===1).length,second=filtered.filter(e=>e.half===2).length;
      const isCorner=type.startsWith('corner-');
      startPage('FILTERED EVENT');
      circle(44,89,6,info.color);text(info.name,59,95,20,true);
      text('Full match   |   1st half: '+first+'   |   2nd half: '+second+'   |   Total: '+filtered.length,35,116,11,false,'#52616a');
      text(isCorner?'Pitch reference - corners have no position recorded':'Filtered pitch - '+info.name+' only',35,134,12,true);
      filteredPitch(filtered,142);
      const logTop=498,firstPageLimit=12;
      text(info.name+' event log',35,487,14,true);
      filteredLog(filtered.slice(0,firstPageLimit),0,logTop,21);
      if(filtered.length>firstPageLimit)text('Event log continues on the next page.',35,786,10,false,'#64748b');
      finishPage();
      for(let offset=firstPageLimit;offset<filtered.length;offset+=25){
        startPage('FILTERED EVENT LOG');
        circle(44,89,6,info.color);text(info.name+' - continued',59,95,18,true);
        const chunk=filtered.slice(offset,offset+25);
        text('Events '+(offset+1)+'-'+(offset+chunk.length)+' of '+filtered.length,35,114,11,false,'#52616a');
        filteredLog(chunk,offset,128,24);
        finishPage();
      }
    });
    put(pages,'<< /Type /Pages /Count '+pageIds.length+' /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] >>');
    const parts=[bytes('%PDF-1.4\n')],offsets=[0];let offset=parts[0].length;
    const emit=data=>{const b=typeof data==='string'?bytes(data):data;parts.push(b);offset+=b.length;};
    for(let id=1;id<objects.length;id++){offsets[id]=offset;emit(id+' 0 obj\n');objects[id].forEach(emit);emit('\nendobj\n');}
    const startXref=offset;
    emit('xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root '+catalog+' 0 R >>\nstartxref\n'+startXref+'\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }
  function emailPDF(r) {
    const recipient=$('reportEmail').value.trim();
    if(!$('reportEmail').checkValidity()){$('reportEmail').reportValidity();return;}
    download(makePDF(r),fileName(r,'pdf'));
    const summary=[r.name,'FPstats Match Report - '+r.date,'Match clock: '+formatTime(r.time)+(r.ended?' (Full Time)':''),'Total events: '+r.history.length,'',...reportCounts(r).map(c=>c.name+': '+(c.first+c.second)),'','Please attach the downloaded PDF: '+fileName(r,'pdf')].join('\n');
    $('reportStatus').textContent='PDF download and email draft requested. Attach the PDF in your email app before sending.';
    window.location.href='mailto:'+encodeURIComponent(recipient)+'?subject='+encodeURIComponent(r.name)+'&body='+encodeURIComponent(summary);
  }
  function renderSaved() {
    const list=$('savedReports');list.replaceChildren();$('savedEmpty').hidden=savedReports.length>0;
    $('savedEmpty').textContent=storageAvailable?'No saved reports yet.':'Browser storage unavailable. Download reports to keep them.';
    savedReports.forEach(r=>{
      const li=document.createElement('li');li.className='saved-report';
      const heading=document.createElement('div');heading.className='saved-report-title';heading.textContent=r.name;
      const sub=document.createElement('small');sub.textContent=new Date(r.savedAt).toLocaleString()+' • '+r.history.length+' events';heading.append(sub);
      const actions=document.createElement('div');actions.className='saved-actions';
      const btn=(label,action)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',action);actions.append(b);};
      btn('Open PDF',()=>{const url=URL.createObjectURL(makePDF(r));window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),60000);});
      btn('Download',()=>download(makePDF(r),fileName(r,'pdf')));
      btn('Email',()=>emailPDF(r));
      btn('Delete',()=>askConfirmation('Delete saved report','Remove "'+r.name+'" from this browser? Downloaded copies are not affected.','Delete',()=>{savedReports=savedReports.filter(item=>item.id!==r.id);persistReports();}));
      li.append(heading,actions);list.append(li);
    });
  }
  $('savePDF').addEventListener('click',()=>{
    const r=snapshot(),pdf=makePDF(r),stored=saveSnapshot(r);
    download(pdf,fileName(r,'pdf'));
    $('reportStatus').textContent=stored?'Report saved in this browser. PDF download requested.':'PDF download requested. Browser storage unavailable; keep the downloaded file.';
  });
  $('saveReport').addEventListener('click',()=>{
    const r=snapshot();download(new Blob([makeCSV(r)],{type:'text/csv;charset=utf-8'}),fileName(r,'csv'));
    $('reportStatus').textContent='CSV download requested. Use Save PDF for the complete pitch report.';
  });
  $('reportForm').addEventListener('submit',e=>{
    e.preventDefault();
    if(!$('reportEmail').checkValidity()){$('reportEmail').reportValidity();return;}
    const r=snapshot();saveSnapshot(r);emailPDF(r);
  });
  renderSaved();

  new ResizeObserver(render).observe(pitch);
  updateMatchControls(); updateClock(); render();
});

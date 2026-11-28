import { getWindow, estimate } from './analysis.mjs';

const byId = id => document.getElementById(id);
const svg = byId('wave');
const controls = ['record', 'window', 'run', 'show-a', 'show-b', 'worst'];
const pretty = (n, places = 1) => Number.isFinite(n) ? Number(n.toFixed(places)).toString() : '—';
const stamp = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const recordName = id => 'BIDMC ' + String(id).padStart(2, '0');
let records, cohort, current, result;

function syncWindow() {
  const record = records.get(Number(byId('record').value));
  current = getWindow(record, Number(byId('window').value));
  result = undefined;
  ['show-a','show-b'].forEach(id => { byId(id).checked = false; });
  showResult();
  paint();
}

function showResult() {
  const [a,b] = current.marks.map(marks => marks.length);
  const eligible = Math.min(a,b) >= 2;
  const reference = (a+b)/2;
  const hasRate = Number.isFinite(result?.rate);
  byId('result-state').textContent = !result ? 'Ready' : hasRate ? 'Estimated' : 'Withheld';
  byId('rate').textContent = hasRate ? pretty(result.rate) : '—';
  byId('ref').textContent = result && eligible ? pretty(reference) : '—';
  byId('error').textContent = hasRate && eligible ? pretty(Math.abs(result.rate-reference)) : '—';
  byId('counts').textContent = result ? a+' / '+b : '—';
  let note = 'Run the estimator on this waveform to see how its count compares.';
  if (result) {
    if (!hasRate) note = result.reason || 'Signal quality was insufficient for an estimate.';
    else if (!eligible) note = 'Reference unavailable. One or both readers marked fewer than two breaths.';
    else note = 'Human reference is the mean of the two readers’ counts over this minute.';
  }
  byId('result-note').textContent = note;
}

function svgElement(name, attrs, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg',name);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function paint() {
  if (!current) return;
  const width = Math.max(200, Math.round(svg.getBoundingClientRect().width));
  const height = 196, left = 48, right = width - 11, top = 6, bottom = 104;
  const x = seconds => left+(right-left)*seconds/60;
  svg.setAttribute('viewBox', '0 0 '+width+' '+height);
  const source = current.samples;
  const finite = Array.from(source).filter(Number.isFinite);
  let min = finite.length ? Math.min(...finite) : 0;
  let max = finite.length ? Math.max(...finite) : 1;
  if (max === min) { min -= .001; max += .001; }
  const y = value => bottom-(value-min)*(bottom-top)/(max-min);
  const nodes = [];
  function line(x1,y1,x2,y2,stroke,extra={}) {
    nodes.push(svgElement('line',{x1,y1,x2,y2,stroke,...extra}));
  }
  function label(px,py,text,anchor='start',fill='#b3cac0') {
    nodes.push(svgElement('text',{x:px,y:py,fill,'text-anchor':anchor,'font-size':10,'font-family':'ui-monospace,monospace'},text));
  }
  nodes.push(svgElement('title',{id:'chart-name'},recordName(Number(byId('record').value))+' impedance respiration, window '+(Number(byId('window').value)+1)));
  const countText = result ? (Number.isFinite(result.rate) ? ' Estimated '+pretty(result.rate)+' breaths per minute.' : ' Estimate withheld.') : ' Estimate pending.';
  const rowsText = ['show-a','show-b'].map((id,i) => byId(id).checked ? ' Rater '+(i ? 'B' : 'A')+' marked '+current.marks[i].length+' breaths.' : '').join('');
  nodes.push(svgElement('desc',{id:'chart-description'},'Impedance amplitude across 60 seconds.'+countText+rowsText));
  for (let i=0;i<=2;i++) {
    const value=min+(max-min)*i/2;
    line(left,y(value),right,y(value),'#3a5650',{'stroke-dasharray':'2 4'});
    label(left-6,y(value)+3,pretty(value,2),'end');
  }
  for (let sec=0;sec<=60;sec+=10) {
    line(x(sec),top,x(sec),183,'#304b46');
    label(x(sec),height-1, sec===60?'60 s':sec,sec===60?'end':sec===0?'start':'middle');
  }
  let path='', previous=false;
  for (let i=0;i<source.length;i++) {
    const value=source[i];
    if (!Number.isFinite(value)) { previous=false; continue; }
    path += (previous?'L':'M')+x(i/12.5).toFixed(2)+' '+y(value).toFixed(2);
    previous=true;
  }
  nodes.push(svgElement('path',{d:path,stroke:'#a3f1cc','stroke-width':1.8,fill:'none','stroke-linejoin':'round','stroke-linecap':'round'}));
  function track(name,row,enabled,marks,color) {
    label(left-6,row+3,name,'end', enabled ? '#e4f0e8' : '#a3b9af');
    line(left,row,right,row,'#4b645d',{'stroke-dasharray':enabled?'none':'2 5'});
    if (enabled) for (const s of marks) {
      if (Number.isFinite(s)) line(x(s),row-4,x(s),row+4,color,{'stroke-width':2.6,'stroke-linecap':'round'});
    }
  }
  track('Peaks',123,Number.isFinite(result?.rate),result?.peaks ?? [],'#f8c465');
  track('Rater A',147,byId('show-a').checked,current.marks[0],'#9ad3ff');
  track('Rater B',171,byId('show-b').checked,current.marks[1],'#f5b3dc');
  svg.replaceChildren(...nodes);
}

function run() {
  result = estimate(current.samples);
  showResult();
  paint();
}

function showCohort() {
  byId('cohort-desc').textContent = cohort.heldOutIds.length+' recordings held out in full · '+cohort.total+' one-minute windows';
  byId('mae').textContent = pretty(cohort.mae,2);
  byId('baseline-mae').textContent = pretty(cohort.baselineMae,2);
  byId('baseline-label').textContent = 'Constant estimate of '+pretty(cohort.baseline)+' breaths/min';
  byId('within').textContent = cohort.estimated ? Math.round(100*cohort.within2/cohort.estimated)+'%' : '—';
  byId('within-label').textContent = cohort.within2+' of '+cohort.estimated+' scored estimates';
  byId('coverage').textContent = cohort.estimated+' / '+cohort.eligible;
  byId('coverage-label').textContent = 'Estimates / reference-eligible windows';
  byId('cohort-detail').textContent = 'Raw median-crossing baseline MAE '+pretty(cohort.crossingMae,2)+' breaths/min. Signed bias (estimate minus reference) '+(cohort.bias>0?'+':'')+pretty(cohort.bias,2)+' breaths/min. Mean absolute difference between raters '+pretty(cohort.raterGap,2)+' breaths/min.';
}

async function readJson(path) {
  const response=await fetch(path);
  if (!response.ok) throw new Error('Data unavailable');
  return response.json();
}

async function init(){
  try {
    const [data,summary] = await Promise.all([readJson('./data/resp.json'),readJson('./evaluation.json')]);
    records = new Map(data.records.map(record => [record.id,record]));
    cohort=summary;
    byId('record').replaceChildren(...cohort.heldOutIds.map(id=>new Option(recordName(id),id)));
    byId('window').replaceChildren(...Array.from({length:8},(_,i)=>new Option(stamp(i*60)+' – '+stamp((i+1)*60),i)));
    byId('record').value = records.has(3) && cohort.heldOutIds.includes(3) ? '3' : String(cohort.heldOutIds[0]);
    showCohort();
    syncWindow();
    for (const id of controls) byId(id).disabled=false;
    if (!cohort.worst) byId('worst').disabled=true;
    ['record','window'].forEach(id=>byId(id).addEventListener('change',syncWindow));
    ['show-a','show-b'].forEach(id=>byId(id).addEventListener('change',paint));
    byId('run').addEventListener('click',run);
    byId('worst').addEventListener('click',()=>{
      byId('record').value=String(cohort.worst.id);
      byId('window').value=String(cohort.worst.window);
      syncWindow();
      byId('show-a').checked=true;
      byId('show-b').checked=true;
      run();
      byId('workbench-title').focus({preventScroll:true});
      byId('workbench').scrollIntoView({block:'start'});
    });
    new ResizeObserver(paint).observe(svg);
  } catch {
    const alert=byId('load-error');
    alert.textContent='The recording data or evaluation could not be loaded. Reload to try again.';
    alert.hidden=false;
    byId('result-state').textContent='Unavailable';
  }
}
init();

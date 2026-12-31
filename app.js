/* Property map finder. The property (map, buildings, fees, amenities) is property.json; plans and starting availability are units.json.
   Staff edits are stored in the shared database, collection "units", one document per unit, laid over units.json. */
{
/* A page can set window.FINDER to use another map layer (the 3D page does). Without it, this is the drawn map. */
const F3=window.FINDER||null,ROOT=F3?.root||'';
const $=i=>document.getElementById(i),esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'$'+Math.round(n).toLocaleString('en-US'),sum=a=>a.reduce((x,y)=>x+y,0),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=iso(new Date()),day=s=>{const[a,b,c]=s.split('-').map(Number);return Math.round(Date.UTC(a,b-1,c)/864e5)};
const MON='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '),nice=s=>{const[a,b,c]=s.split('-').map(Number);return MON[b-1]+' '+c+(a===+today.slice(0,4)||day(s)-day(today)<200?'':', '+a)};
const bedT=n=>n===0?'Studio':n+' bed',plural=(n,w)=>n+' '+w+(n===1?'':'s');
const HEART='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7.200 4.200 4.200 0 0 1 20 9.200C20 15 12 20 12 20Z"/></svg>',CMP='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h5v14H5zM14 5h5v14h-5z"/></svg>';
let updated='',prop,plans,base={},over={},db=null,dbState='wait',where={},homes=[],settings={};
let saved=new Set(),cmp=[],tab='homes',floor=0,sel=null,showAm=true,undo=[];
try{const s=JSON.parse(localStorage.getItem('pmf1')||'{}');saved=new Set(s.saved||[]);cmp=s.cmp||[]}catch(e){}
const keep=()=>{try{localStorage.setItem('pmf1',JSON.stringify({saved:[...saved],cmp,hide:st.hide,hideT:st.hideT}))}catch(e){}};
const Z=()=>({beds:[],baths:0,min:0,max:0,from:'',to:'',strict:false,sf:0,finish:'',kitchen:[],feat:[],floors:[],view:[],sun:[],phase:[],near:'',nearMin:4,plan:'',hide:[],hideT:[],nice:[],sort:'match',savedOnly:false});
let st=Z();try{const s=JSON.parse(localStorage.getItem('pmf1')||'{}');st.hide=s.hide||[];st.hideT=s.hideT||[]}catch(e){}
function toast(t){const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,3600)}

/* ---------- facts about one home ---------- */
const VIEW={street:'Street',courtyard:'Courtyard',pool:'Pool',green:'Green space',parking:'Parking'};
const SUN={morning:'Morning sun',midday:'Sun most of the day',afternoon:'Afternoon sun',soft:'Soft, indirect light'};
const sunOf=d=>d==='S'?['midday']:d==='N'?['soft']:d==='SE'?['morning','midday']:d.includes('W')?['afternoon']:['morning'];
const DIR={N:'north',S:'south',E:'east',W:'west',NW:'northwest',SE:'southeast',NE:'northeast',SW:'southwest'};
const KIT={island:'Island',peninsula:'Counter seating (peninsula)',open:'Open wall, room for a table or cart'};
const NEAR={pool:'Pool',gym:'Fitness',dog:'Dog park or pet spa',package:'Package depot',mail:'Mail',laundry:'Laundry room',office:'Leasing office',work:'Business center',park:'Legacy Park',lounge:'Lounge',court:'Courtyard'};
function enrich(r){
 const w=where[r.u],p=plans[r.plan]||{},near={};
 for(const a of prop.amenities){const m=Math.max(1,Math.round(Math.hypot(a.x-w.x,a.y-w.y)*prop.feetPerUnit*1.3/265));if(!near[a.t]||m<near[a.t].m)near[a.t]={m,n:a.n,a}}
 const lift=prop.elevators[w.ph]?.[w.b];
 return{...r,id:r.u,beds:p.beds,baths:p.baths,sf:p.sf,kitchen:p.kitchen,balcony:r.balcony??p.balcony,wd:p.wd,den:p.den,extra:p.extra,img:p.img,ph:w.ph,b:w.b,fl:w.fl,top:w.fl===w.max,d:w.d,view:w.view,kind:w.k,sun:sunOf(w.d),lift,near,x:w.x,y:w.y,s:w.s};
}
function rebuild(){
 const all={...base};for(const k in over)all[k]={...(all[k]||{}),...over[k],u:k};
 homes=Object.values(all).filter(r=>r.status==='available'&&where[r.u]&&plans[r.plan]&&r.price>0&&/^\d{4}-\d\d-\d\d$/.test(r.date||'')).map(enrich);
 saved.forEach(u=>{if(!where[u])saved.delete(u)});
}
const placeT=h=>`${prop.phaseWord} ${h.ph}, building ${h.b}`,readyT=h=>h.date<=today?'Ready now':'Ready '+nice(h.date);

/* ---------- criteria: every filter and every "nice to have" uses the same tests ---------- */
const FEAT={
 balcony:['Balcony or patio',h=>!!h.balcony,'No balcony on the plan'],
 wd:['Washer and dryer spot',h=>!!h.wd,'No in-unit laundry on the plan'],
 bath2:['Two bathrooms',h=>h.baths>=2,'One bathroom'],
 den:['Den or office',h=>!!h.den,'No den'],
 lift:['Elevator building',h=>h.lift===1,'No elevator on the map'],
 nostairs:['No stairs to the door',h=>h.fl===1||h.lift===1,'Stairs only'],
 ground:['Ground floor',h=>h.fl===1,'Not on the ground floor'],
 top:['Top floor',h=>h.top,'Not on the top floor'],
 off:['Not facing a street',h=>h.kind!=='street','Faces a street']
};
const NICE={...FEAT,
 premier:['Renovated finish',h=>!!h.premier],island:['Kitchen island',h=>h.kitchen==='island'],openk:['Open kitchen wall',h=>h.kitchen==='open'],
 morning:['Morning sun',h=>h.sun.includes('morning')],afternoon:['Afternoon sun',h=>h.sun.includes('afternoon')],
 npool:['Close to a pool',h=>h.near.pool?.m<=2],ngym:['Close to fitness',h=>h.near.gym?.m<=3],ndog:['Close to the dog park or pet spa',h=>h.near.dog?.m<=4],noff:['Close to the leasing office',h=>h.near.office?.m<=3],
 cheap:['Among the lowest prices for its size',h=>h.price<=q3(h,'price',.34)],big:['Among the largest for its bedrooms',h=>h.sf>=q3(h,'sf',.67)]};
/* plan types that can be hidden: [button label, chip label, test on a plan, test on a unit] */
const PTYPE={b0:['Studios','studios',p=>p.beds===0],b1:['1 bedrooms','1 bedrooms',p=>p.beds===1],b2:['2 bedrooms','2 bedrooms',p=>p.beds===2],den:['Plans with a den','plans with a den',p=>!!p.den],open:['Open kitchen wall','open kitchen walls',p=>p.kitchen==='open'],island:['Kitchen island','kitchen islands',p=>p.kitchen==='island'],peninsula:['Kitchen peninsula','kitchen peninsulas',p=>p.kitchen==='peninsula'],nowd:['No washer and dryer spot','plans without in-unit laundry',p=>p.wd===0]};
const hiddenBy=(k,s=st)=>s.hide.includes(k)?'Plan '+k+' is hidden':(x=>x?'You hid '+PTYPE[x][1]:'')(s.hideT.find(x=>PTYPE[x][2](plans[k]||{})));
const q3=(h,k,q)=>{const a=homes.filter(x=>x.beds===h.beds).map(x=>x[k]).sort((a,b)=>a-b);return a[Math.floor((a.length-1)*q)]};
function tests(s){const t=[];
 if(s.savedOnly)t.push([h=>saved.has(h.id),()=>'Not saved']);
 if(s.beds.length)t.push([h=>s.beds.includes(h.beds),h=>'Is a '+bedT(h.beds).toLowerCase()]);
 if(s.baths)t.push([h=>h.baths>=s.baths,h=>h.baths?'Has '+plural(h.baths,'bath'):'Bath count not listed']);
 if(s.min)t.push([h=>h.price>=s.min,h=>money(s.min-h.price)+' under your minimum']);
 if(s.max)t.push([h=>h.price<=s.max,h=>money(h.price-s.max)+' over your maximum']);
 if(s.to)t.push([h=>h.date<=s.to,h=>`Ready ${nice(h.date)}, ${plural(day(h.date)-day(s.to),'day')} after your latest date`]);
 if(s.strict&&s.from)t.push([h=>h.date>=s.from||s.from<=today,h=>`Ready ${nice(h.date)}, ${plural(day(s.from)-day(h.date),'day')} before your window`]);
 if(s.sf)t.push([h=>h.sf>=s.sf,h=>(s.sf-h.sf)+' sq ft smaller']);
 if(s.finish)t.push([h=>!!h.premier===(s.finish==='premier'),h=>h.premier?'Premier finish':'Classic finish']);
 if(s.kitchen.length)t.push([h=>s.kitchen.includes(h.kitchen),h=>'Kitchen: '+(KIT[h.kitchen]||'not listed').toLowerCase()]);
 for(const f of s.feat)t.push([FEAT[f][1],()=>FEAT[f][2]]);
 if(s.floors.length)t.push([h=>s.floors.includes(h.fl),h=>'On floor '+h.fl]);
 if(s.view.length)t.push([h=>s.view.includes(h.kind),h=>'Faces '+h.view]);
 if(s.sun.length)t.push([h=>h.sun.some(x=>s.sun.includes(x)),h=>SUN[h.sun[0]]]);
 if(s.phase.length)t.push([h=>s.phase.includes(h.ph),h=>'In '+prop.phaseWord+' '+h.ph]);
 if(s.near)t.push([h=>h.near[s.near]?.m<=s.nearMin,h=>`${h.near[s.near]?.m} min walk to ${(h.near[s.near]?.n||'').toLowerCase()}`]);
 if(s.plan)t.push([h=>h.plan===s.plan,h=>'Plan '+h.plan]);
 else if(s.hide.length||s.hideT.length)t.push([h=>!hiddenBy(h.plan,s),h=>hiddenBy(h.plan,s),1]);
 return t}
const run=s=>{const t=tests(s);return homes.filter(h=>t.every(x=>x[0](h)))};
const score=h=>st.nice.filter(k=>NICE[k][1](h)).length;
const SORT={match:(a,b)=>score(b)-score(a)||fit(a)-fit(b),price:(a,b)=>a.price-b.price,pricehi:(a,b)=>b.price-a.price,date:(a,b)=>a.date<b.date?-1:a.date>b.date?1:a.price-b.price,size:(a,b)=>b.sf-a.sf||a.price-b.price,psf:(a,b)=>a.price/a.sf-b.price/b.sf};
/* tie-break for best match: price, plus a small cost for homes that sit ready long before the wanted date */
const fit=h=>h.price+(st.from?Math.max(0,day(st.from)-Math.max(day(h.date),day(today))-14)*4:0);
let hits=[];

/* ---------- filter labels, chips ---------- */
function active(){const a=[],s=st,rm=(k,v)=>()=>{st[k]=Array.isArray(st[k])?st[k].filter(x=>x!==v):Z()[k]};
 if(s.savedOnly)a.push(['Saved only',rm('savedOnly'),'home']);
 s.beds.forEach(b=>a.push([bedT(b),rm('beds',b),'beds']));
 if(s.baths)a.push([s.baths+'+ baths',rm('baths'),'home']);
 if(s.min||s.max)a.push([s.min&&s.max?`${money(s.min)} to ${money(s.max)}`:s.max?'Up to '+money(s.max):'From '+money(s.min),()=>{st.min=st.max=0},'price']);
 if(s.from||s.to)a.push([s.from&&s.to?`${nice(s.from)} to ${nice(s.to)}`:s.to?'By '+nice(s.to):'From '+nice(s.from),()=>{st.from=st.to='';st.strict=false},'date']);
 if(s.sf)a.push([s.sf+'+ sq ft',rm('sf'),'home']);if(s.finish)a.push([s.finish==='premier'?'Premier finish':'Classic finish',rm('finish'),'home']);
 s.kitchen.forEach(k=>a.push([k==='open'?'Open kitchen wall':KIT[k],rm('kitchen',k),'home']));
 s.feat.forEach(f=>a.push([FEAT[f][0],rm('feat',f),['lift','nostairs','ground','top','off'].includes(f)?'loc':'home']));
 s.floors.forEach(f=>a.push(['Floor '+f,rm('floors',f),'loc']));s.view.forEach(v=>a.push(['Faces: '+VIEW[v].toLowerCase(),rm('view',v),'loc']));s.sun.forEach(v=>a.push([SUN[v],rm('sun',v),'loc']));
 s.phase.forEach(v=>a.push([prop.phaseWord+' '+v,rm('phase',v),'loc']));if(s.near)a.push([`${NEAR[s.near]} within ${s.nearMin} min`,rm('near'),'loc']);if(s.plan)a.push(['Plan '+s.plan,rm('plan'),'home']);else{s.hideT.forEach(k=>a.push(['Hiding '+PTYPE[k][1],rm('hideT',k),'plans',1]));if(s.hide.length>3)a.push([`Hiding ${s.hide.length} plans`,()=>{st.hide=[]},'plans',1]);else s.hide.forEach(k=>a.push(['Hiding plan '+k,rm('hide',k),'plans',1]))}
 return a}
let chipFns=[];
function bar(){keep();
 const a=active(),n={price:0,date:0,home:0,loc:0,plans:0};a.forEach(x=>n[x[2]]!==undefined&&n[x[2]]++);n.nice=st.nice.length;
 document.querySelectorAll('#bar .pill').forEach(b=>{const k=b.dataset.sec;b.classList.toggle('on',!!n[k])});
 $('nf').textContent=a.length||'';
 $('qbeds').innerHTML=[0,1,2].map(b=>`<button data-b="${b}" aria-pressed="${st.beds.includes(b)}">${bedT(b)}</button>`).join('');
 chipFns=a.map(x=>x[1]);
 $('chips').innerHTML=a.map((x,i)=>`<button data-i="${i}" aria-label="Remove ${esc(x[0])}">${esc(x[0])} ×</button>`).join('')+st.nice.map(k=>`<button data-n="${k}" aria-label="Remove nice to have ${esc(NICE[k][0])}">Nice: ${esc(NICE[k][0].toLowerCase())} ×</button>`).join('')+(a.length+st.nice.length?'<button class="clr" data-c="1">Clear all</button>':'');
 $('nsaved').textContent=saved.size;$('sort').value=st.sort}

/* ---------- list ---------- */
const pic=h=>h.img?`<img class="pic" loading="lazy" src="${ROOT}plans/${esc(h.plan)}.webp" alt="">`:'<div class="pic nopic">No drawing</div>';
const heart=h=>`<button class="ic" data-save="${esc(h.id)}" aria-pressed="${saved.has(h.id)}" aria-label="Save ${esc(h.id)}">${HEART}</button>`;
const cbtn=h=>`<button class="ic" data-cmp="${esc(h.id)}" aria-pressed="${cmp.includes(h.id)}" aria-label="Compare ${esc(h.id)}" title="Compare">${CMP}</button>`;
function early(h){const g=st.from?day(st.from)-Math.max(day(h.date),day(today)):0;return g>14?g:0}
function card(h,why){const n=st.nice.length,g=early(h);
 return `<div class="home" data-u="${esc(h.id)}" tabindex="0" role="button" aria-label="Unit ${esc(h.id)}, ${money(h.price)}">${pic(h)}<div><div class="pr">${money(h.price)} <small>a month</small></div><p><b>${esc(h.id)}</b> · ${bedT(h.beds)}${h.baths?', '+plural(h.baths,'bath'):''} · ${h.sf.toLocaleString()}\u00a0sq\u00a0ft</p><p class="s">${readyT(h)} · Floor ${h.fl} · ${esc(placeT(h))}</p>${why?`<p class="why">${esc(why)}</p>`:''}<div class="tags">${n?`<span class="g">${score(h)} of ${n} nice to haves</span>`:''}${h.balcony?'<span>Balcony</span>':''}${h.kitchen==='island'?'<span>Island</span>':''}${h.premier?'<span>Renovated</span>':''}<span>Faces ${esc(VIEW[h.kind].toLowerCase())}</span>${g?`<span>Ready ${g} days early, ask about a hold</span>`:''}</div></div><div class="act">${heart(h)}${cbtn(h)}</div></div>`}
function misses(){const t=tests(st);if(t.length<1||hits.length>6)return[];
 return homes.map(h=>[h,t.filter(x=>!x[0](h))]).filter(x=>x[1].length===1&&!x[1][0][2]).map(([h,f])=>[h,f[0][1](h)]).sort((a,b)=>SORT[st.sort](a[0],b[0])).slice(0,8)}
function renderList(){
 hits=run(st).sort(SORT[st.sort]);
 $('count').textContent=homes.length?(hits.length===homes.length?`All ${hits.length} units`:plural(hits.length,'unit')+(hits.length===1?' fits':' fit')):'No units listed';
 $('tabh').setAttribute('aria-pressed',tab==='homes');$('tabp').setAttribute('aria-pressed',tab==='plans');
 if(tab==='plans'){$('list').innerHTML=Object.entries(plans).filter(([k,p])=>!st.beds.length||st.beds.includes(p.beds)).sort((a,b)=>!!hiddenBy(a[0])-!!hiddenBy(b[0])).map(([k,p])=>{const hb=hiddenBy(k);const a=homes.filter(h=>h.plan===k),f=a.length?Math.min(...a.map(h=>h.price)):0;
  return `<div class="home${hb?' off':''}" data-plan="${k}" tabindex="0" role="button">${pic({plan:k,img:p.img})}<div><div class="pr">Plan ${k} <small>${f?'from '+money(f):'none open now'}</small></div><p>${bedT(p.beds)}${p.baths?', '+plural(p.baths,'bath'):''} · ${p.sf.toLocaleString()} sq ft</p><p class="s">${a.length?plural(a.length,'unit')+' available':'No units listed right now.'}</p><div class="tags">${p.balcony?'<span>Balcony or patio</span>':''}${p.kitchen?`<span>${esc(p.kitchen==='open'?'Open kitchen wall':KIT[p.kitchen].replace(/ \(.*/,''))}</span>`:''}${p.den?'<span>Den</span>':''}${p.extra?`<span>${esc(p.extra)}</span>`:''}</div>${hb&&!st.hide.includes(k)?`<p class="s">${esc(hb)}</p>`:''}</div><div><button class="hb" data-hide="${k}" ${hb&&!st.hide.includes(k)?'hidden':''} aria-label="${st.hide.includes(k)?'Show':'Hide'} plan ${k}">${st.hide.includes(k)?'Show':'Hide'}</button></div></div>`}).join('');return}
 const m=misses();
 $('list').innerHTML=(hits.length?hits.map(h=>card(h)).join(''):`<div class="empty"><b>Nothing fits every filter.</b><br>${m.length?'These come closest. Each one misses a single thing.':'Remove a filter above, or start again.'} <button data-clear="1" style="margin-top:10px">Clear all filters</button></div>`)+(m.length?`<div class="near"><h2>Almost a match</h2><p>Each unit below misses just one filter.</p></div>`+m.map(x=>card(x[0],x[1])).join(''):'');
}
const asOf=()=>{if(!updated)return'Listings as of '+esc(settings.snapshot||prop.snapshot)+'.';const d=new Date(updated),old=(Date.now()-d)/36e5>48;return`${old?'<b>These listings may be out of date.</b> ':''}Listings refreshed ${esc(d.toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))} Central from the property's public website.`};
function foot(){$('foot').innerHTML=`<p>${asOf()} Prices change daily and are not a quote. Layout details are read from floor plan drawings, and walking times are estimates from the site map. Confirm both on a tour.</p><p>Concept demo, not the property's official website.</p><p>Filters describe units, never people. Units marked with an elevator are not certified accessible; ask leasing about accessible units. Equal housing opportunity.</p><button data-desk="1">Leasing desk</button>`}

/* ---------- detail ---------- */
let pets=0;
function openHome(u,fly=true){const h=homes.find(x=>x.id===u);if(!h){toast(`${u} isn't available right now`);return}
 sel=u;pets=0;$('listv').hidden=true;$('detail').hidden=false;document.body.classList.add('det');if(matchMedia('(max-width:760px)').matches)document.body.classList.add('lst');
 $('pop').hidden=true;drawDetail(h);$('side').scrollTop=0;marks();if(fly)F3?F3.do('unit',u):flyTo(h.x,h.y,Math.max(view.k,2.3));
 try{history.replaceState(null,'','#home-'+u)}catch(e){}}
function closeHome(){sel=null;$('listv').hidden=false;$('detail').hidden=true;document.body.classList.remove('det');marks();try{history.replaceState(null,'','#')}catch(e){}}
function drawDetail(h){const f={...prop.fees,...settings.fees},p=plans[h.plan],same=homes.filter(x=>x.plan===h.plan&&x.id!==h.id).length;
 const must=active().filter(x=>x[2]!=='beds'&&!x[3]).map(x=>x[0]),nh=Object.entries(h.near).filter(([k])=>['pool','gym','dog','mail','package','laundry','office','park'].includes(k)).sort((a,b)=>a[1].m-b[1].m);
 $('detail').innerHTML=`<div class="dh"><button data-back="1">Back to list</button><span style="display:flex;gap:6px">${heart(h)}${cbtn(h)}</span></div>
 <div class="dt"><h2>${esc(h.id)}</h2><b>${money(h.price)} <small>a month</small></b></div>
 <p style="margin:4px 0">${bedT(h.beds)}${h.baths?', '+plural(h.baths,'bath'):''} · ${h.sf.toLocaleString()} sq ft · ${readyT(h)}</p>
 ${h.img?`<img class="plan" src="${ROOT}plans/${esc(h.plan)}.webp" alt="Floor plan ${esc(h.plan)}"><p class="cap">Plan ${esc(h.plan)}. This unit may be a mirror image.</p>`:'<p class="note">No drawing on file for this plan.</p>'}
 <div class="cta"><button class="solid" data-ask="${esc(h.id)}">Copy a tour request</button><button data-map="${esc(h.id)}">Show on map</button>${F3?`<button data-win="${esc(h.id)}">Look out the window</button>`:''}</div>
 ${st.nice.length||must.length?`<h3>How it fits</h3><ul class="ck">${must.map(m=>`<li>${esc(m)}</li>`).join('')}${st.nice.map(k=>`<li class="${NICE[k][1](h)?'':'no'}">${esc(NICE[k][0])}${NICE[k][1](h)?'':': no'}</li>`).join('')}</ul>`:''}
 <h3>The unit</h3><dl><dt>Finish</dt><dd>${h.premier?'Premier, renovated':'Classic'}</dd><dt>Kitchen</dt><dd>${esc(KIT[h.kitchen]||'Ask leasing')}</dd><dt>Balcony</dt><dd>${h.balcony?'Yes':'Not on the plan'}</dd><dt>Laundry</dt><dd>${h.wd?'Washer and dryer spot in the unit':h.wd===0?'None on the plan, shared laundry rooms on site':'Ask leasing'}</dd>${h.den?'<dt>Den</dt><dd>Yes</dd>':''}${h.extra?`<dt>Also</dt><dd>${esc(h.extra)}</dd>`:''}</dl>
 <h3>Where it is</h3><dl><dt>Building</dt><dd>${esc(placeT(h))}</dd><dt>Floor</dt><dd>${h.fl}${h.top?', top floor':''}</dd><dt>Getting up</dt><dd>${h.fl===1?'Ground floor':h.lift===1?'Elevator in the building':h.lift===0?'Stairs only, no elevator on the map':'Ask leasing. The nearest elevator is in the next building.'}</dd><dt>Faces</dt><dd>${esc(DIR[h.d][0].toUpperCase()+DIR[h.d].slice(1))}, toward ${esc(h.view)}</dd><dt>Light</dt><dd>${esc(h.sun.map(x=>SUN[x]).join(', '))}</dd></dl>${unitLinks(h)}
 <h3>Walk to</h3><dl>${nh.map(([k,v])=>`<dt>${v.m} min</dt><dd>${esc(v.n)}</dd>`).join('')}</dl>
 <h3>What you'd pay</h3><div class="cost" id="cost"></div>
 <div class="cta">${same?`<button data-same="${esc(h.plan)}">See ${same} more with this plan</button>`:''}<button data-hide="${esc(h.plan)}">${st.hide.includes(h.plan)?'Show':'Hide'} plan ${esc(h.plan)}</button></div>`;
 cost(h,f)}
function cost(h,f){f=f||{...prop.fees,...settings.fees};$('cost').innerHTML=`<div><span>Listed price</span><span>${money(h.price)}</span></div><div class="step"><span>Pets</span><span>${pets}<button data-pet="-1" aria-label="Fewer pets">−</button><button data-pet="1" aria-label="More pets">+</button></span></div>${pets?`<div><span>Pet rent</span><span>${money(f.petRent*pets)}</span></div>`:''}<div class="t"><span>Each month</span><span>${money(h.price+f.petRent*pets)}</span></div><div style="margin-top:10px"><span>Application fee</span><span>${money(f.application)}</span></div><div><span>Admin fee</span><span>${money(f.admin)}</span></div>${pets?`<div><span>One-time pet fee, per pet</span><span>${money(f.petFee*pets)}</span></div>`:''}<div class="t"><span>To move in, with the first month</span><span>${money(h.price+f.petRent*pets+f.application+f.admin+f.petFee*pets)}</span></div><p class="cap" style="margin:8px 0 0">Not included: water, sewer and trash by usage, electricity, renter's insurance, parking and any deposit.</p>`}
async function ask(list){const c={...prop.contact,...settings.contact};
 const t=`Hi, I'd like to tour ${list.length>1?'these units':'this unit'} at ${settings.name||prop.name}:\n\n`+list.map(h=>`- Unit ${h.id}: ${bedT(h.beds)}, plan ${h.plan}, floor ${h.fl}, listed at ${money(h.price)}, ${readyT(h).toLowerCase()}`).join('\n')+(st.from||st.to?`\n\nMy move-in window: ${[st.from&&'from '+nice(st.from),st.to&&'by '+nice(st.to)].filter(Boolean).join(' ')}.`:'')+`\n\nCould you confirm the price, lease terms and total monthly cost, and suggest a tour time?`;
 modal(`<div class="mh"><div><h2>Tour request</h2><p>${c.email||c.phone?'Send it to '+esc([c.email,c.phone].filter(Boolean).join(' or ')):'Paste it into an email, text or the property\'s contact form.'}</p></div><button data-x="1">Close</button></div><textarea id="asktext" rows="11" style="width:100%">${esc(t)}</textarea><div class="cta"><button class="solid" id="askcopy">Copy message</button></div>`,1);
 $('askcopy').onclick=async()=>{try{await navigator.clipboard.writeText($('asktext').value);toast('Copied')}catch(e){$('asktext').select();toast('Press copy on your keyboard')}}}

/* ---------- filter panel ---------- */
let sec='*';
const cnt=o=>run({...st,...o}).length,flip=(a,v)=>a.includes(v)?a.filter(x=>x!==v):[...a,v];
function opt(key,v,label,arr=true){const on=arr?st[key].includes(v):st[key]===v,n=cnt({[key]:arr?(on?st[key]:key==='feat'?[...st[key],v]:[v]):v});
 return `<button data-k="${key}" data-v="${esc(v)}" ${arr?'data-a="1"':''} aria-pressed="${on}">${esc(label)}<small>${n}</small></button>`}
function planPick(){const all=Object.keys(plans),n=k=>homes.filter(h=>h.plan===k).length,ty=k=>st.hideT.some(x=>PTYPE[x][2](plans[k])),btn=(k,c)=>{const p=plans[k],off=st.hide.includes(k)||ty(k);return`<button class="pc${off?' off':''}" data-k="hide" data-a="1" data-v="${k}" aria-pressed="${off}" ${ty(k)&&!st.hide.includes(k)?'disabled':''} aria-label="${off?'Show':'Hide'} plan ${k}, ${p.sf} square feet, ${c} open">${p.img?`<img src="${ROOT}plans/${esc(k)}.webp" alt="" loading="lazy">`:'<i></i>'}<b>${k}</b><small>${p.sf.toLocaleString()} sq ft</small><small>${c?c+' open':'None open'}</small><em>${off?'Hidden':'Hide'}</em></button>`};
 const hid=st.hide.length||st.hideT.length;
 return`<h2>Hide floor plans</h2><p class="n">Tap anything you don't want. Tap again to bring it back.</p>${st.plan?`<p class="n">You're viewing plan ${esc(st.plan)} only, so hidden plans don't apply right now.</p>`:''}<h3>Whole types</h3><div class="opts hid">${Object.keys(PTYPE).filter(k=>Object.values(plans).some(PTYPE[k][2])).map(k=>`<button data-k="hideT" data-a="1" data-v="${k}" aria-pressed="${st.hideT.includes(k)}">${PTYPE[k][0]}</button>`).join('')}</div>${hid?'<p style="margin:12px 0 0"><button data-unhide="1">Show all floor plans</button></p>':''}${[0,1,2].map(b=>{const l=all.filter(k=>plans[k].beds===b).map(k=>[k,n(k)]).sort((x,y)=>!!y[1]-!!x[1]);return l.length?`<h3>${b?b+' bedroom':'Studio'}</h3><div class="pgrid">${l.map(x=>btn(...x)).join('')}</div>`:''}).join('')}`}
function sections(){const bs=[...new Set(Object.values(plans).map(p=>p.beds))].sort(),prs=run({...st,min:0,max:0}).map(h=>h.price),lo=1000,hi=2100,bins=Array(22).fill(0);prs.forEach(p=>bins[clamp(Math.floor((p-lo)/50),0,21)]++);const mx=Math.max(1,...bins);
 return{
 beds:`<h2>Bedrooms</h2><div class="opts">${bs.map(b=>opt('beds',b,bedT(b))).join('')}</div>`,
 price:`<h2>Monthly price</h2><div class="hist" aria-hidden="true">${bins.map((n,i)=>{const a=lo+i*50;return `<i class="${n&&(!st.max||a<=st.max)&&(!st.min||a+50>st.min)?'on':''}" style="height:${n/mx*100}%"></i>`}).join('')}</div><p class="n">Units at each price, ${money(lo)} to ${money(hi)}</p><div class="two" style="margin-top:10px"><label>Lowest<input id="fmin" type="number" inputmode="numeric" step="25" placeholder="Any" value="${st.min||''}"></label><label>Highest<input id="fmax" type="number" inputmode="numeric" step="25" placeholder="Any" value="${st.max||''}"></label></div><div class="opts" style="margin-top:10px">${[1200,1400,1600,1800].map(v=>`<button data-max="${v}" aria-pressed="${st.max===v}">Up to ${money(v)}<small>${cnt({min:0,max:v})}</small></button>`).join('')}</div>`,
 date:`<h2>Move-in window</h2><div class="two" style="margin-top:8px"><label>Earliest<input id="ffrom" type="date" value="${st.from}"></label><label>Latest<input id="fto" type="date" value="${st.to}"></label></div><div class="opts" style="margin-top:10px">${[0,1,2,3].map(i=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+i);const a=i?iso(d):today,e=iso(new Date(d.getFullYear(),d.getMonth()+1,0));return `<button data-from="${a}" data-to="${e}" aria-pressed="${st.from===a&&st.to===e}">${i?MON[d.getMonth()]:'This month'}<small>${cnt({from:a,to:e})}</small></button>`}).join('')}</div><label style="display:flex;gap:10px;align-items:center;margin-top:12px;min-height:44px"><input type="checkbox" id="fstrict" ${st.strict?'checked':''}>Only units that open up inside this window</label><p class="n">Otherwise you see every unit ready by your latest date, and early ones are marked because leasing may not hold them.</p>`,
 home:`<h2>The unit</h2><h3>Layout</h3><div class="opts">${opt('baths',2,'2+ baths',false)}${['balcony','wd','den'].map(k=>opt('feat',k,FEAT[k][0])).join('')}</div><h3>Kitchen</h3><div class="opts">${Object.keys(KIT).map(k=>opt('kitchen',k,KIT[k])).join('')}</div><h3>Finish</h3><div class="opts">${opt('finish','premier','Premier, renovated',false)}${opt('finish','classic','Classic',false)}</div><div class="two" style="margin-top:12px"><label>Smallest size, sq ft<input id="fsf" type="number" inputmode="numeric" step="50" placeholder="Any" value="${st.sf||''}"></label><label>Floor plan<select id="fplan"><option value="">Any plan</option>${Object.keys(plans).map(k=>`<option ${st.plan===k?'selected':''}>${k}</option>`).join('')}</select></label></div>`,
 plans:planPick(),
 loc:`<h2>Location in the community</h2><h3>Floor</h3><div class="opts">${[1,2,3,4,5].map(f=>opt('floors',f,f)).join('')}${opt('feat','top',FEAT.top[0])}</div><h3>Getting to the door</h3><div class="opts">${['nostairs','lift'].map(k=>opt('feat',k,FEAT[k][0])).join('')}</div><h3>Windows face</h3><div class="opts">${Object.keys(VIEW).map(k=>opt('view',k,VIEW[k])).join('')}</div><h3>Natural light</h3><div class="opts">${Object.keys(SUN).map(k=>opt('sun',k,SUN[k])).join('')}</div><h3>${esc(prop.phaseWord)}</h3><div class="opts">${[...new Set(prop.stacks.map(s=>s.ph))].sort().map(p=>opt('phase',p,p)).join('')}</div><div class="two" style="margin-top:14px"><label>Close to<select id="fnear"><option value="">Anything</option>${Object.keys(NEAR).map(k=>`<option value="${k}" ${st.near===k?'selected':''}>${NEAR[k]}</option>`).join('')}</select></label><label>Within<select id="fnm">${[1,2,3,4,6,8].map(m=>`<option value="${m}" ${st.nearMin===m?'selected':''}>${m} min walk</option>`).join('')}</select></label></div>`,
 nice:`<h2>Nice to have</h2><p class="n">These never hide a unit. They move the best matches to the top.</p><div class="opts" style="margin-top:10px">${Object.keys(NICE).map(k=>`<button data-k="nice" data-v="${k}" data-a="1" aria-pressed="${st.nice.includes(k)}">${esc(NICE[k][0])}</button>`).join('')}</div>`}}
function drawPanel(){const s=sections(),keys=sec==='*'?['beds','plans','price','date','home','loc','nice']:[sec],old=$('panel').querySelector('.pb')?.scrollTop||0;
 $('panel').innerHTML=`<div class="pb">${keys.map(k=>`<section>${s[k]}</section>`).join('')}</div><div class="pf"><button data-clear="1">Clear ${sec==='*'?'all':''}</button><button class="solid" data-done="1">Show ${plural(run(st).length,'unit')}</button></div>`;
 $('panel').querySelector('.pb').scrollTop=old}
function openPanel(k,btn){sec=k;const p=$('panel');p.hidden=false;p.classList.toggle('full',k==='*');$('veil').hidden=false;$('veil').classList.toggle('lite',k!=='*'&&innerWidth>760);drawPanel();
 if(k!=='*'){const r=btn.getBoundingClientRect();p.style.left=clamp(r.left,12,innerWidth-472)+'px';p.style.top=r.bottom+6+'px';p.style.maxHeight=innerWidth>760?innerHeight-r.bottom-20+'px':''}else p.style.maxHeight=''}
function closeAll(){$('panel').hidden=true;$('modal').hidden=true;$('veil').hidden=true;$('modal').innerHTML=''}
function modal(html,sm){$('panel').hidden=true;$('modal').className=sm?'sm':'';$('modal').innerHTML=html;$('modal').hidden=false;$('veil').hidden=false;$('veil').classList.remove('lite');$('modal').scrollTop=0}
$('panel').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.done){closeAll();return}
 if(d.unhide){st.hide=[];st.hideT=[];update();drawPanel();return}
 if(d.clear){const z=Z();if(sec==='*'){st={...z,sort:st.sort}}else({price:['min','max'],date:['from','to','strict'],home:['baths','sf','finish','kitchen','plan'],plans:['hide','hideT'],loc:['floors','view','sun','phase','near'],nice:['nice']}[sec]||[]).forEach(k=>st[k]=z[k]);if(sec==='home')st.feat=st.feat.filter(f=>!['balcony','wd','den','bath2'].includes(f));if(sec==='loc')st.feat=st.feat.filter(f=>['balcony','wd','den','bath2'].includes(f))}
 else if(d.max)st.max=st.max===+d.max?0:+d.max,st.min=0;
 else if(d.from){const on=st.from===d.from&&st.to===d.to;st.from=on?'':d.from;st.to=on?'':d.to}
 else if(d.k){const v=/^\d+$/.test(d.v)&&!['plan','hide','hideT'].includes(d.k)?+d.v:d.v;st[d.k]=d.a?flip(st[d.k],v):st[d.k]===v?Z()[d.k]:v}
 update();drawPanel()});
$('panel').addEventListener('change',e=>{const t=e.target,v=t.value;
 ({fmin:()=>st.min=+v||0,fmax:()=>st.max=+v||0,ffrom:()=>{st.from=v;if(st.to&&st.to<v)st.to=''},fto:()=>st.to=v,fstrict:()=>st.strict=t.checked,fsf:()=>st.sf=+v||0,fplan:()=>st.plan=v,fnear:()=>st.near=v,fnm:()=>st.nearMin=+v}[t.id]||(()=>{}))();update();drawPanel()});

/* ---------- search box ---------- */
function parse(q){const s={},f=[],hp=[],ht=[];let t=' '+q.toLowerCase().replace(/[,$]/g,'')+' ',m;
 t=t.replace(/\b(?:no|not|hide|exclude|without|except)\s+(?:any\s+|a\s+)?(?:(studios?|(?:1|one|2|two)[\s-]*(?:bed(?:room)?|br)s?|(?:kitchen )?islands?|peninsulas?|dens?)|(?:floor ?)?(?:plans?\s+)?(e[a-z]|[12][a-z]{1,2}))\b/g,(a,k,pl)=>{if(k)ht.push(/^st/.test(k)?'b0':/^(1|one)/.test(k)?'b1':/^(2|two)/.test(k)?'b2':/island/.test(k)?'island':/^pen/.test(k)?'peninsula':'den');else if(plans[pl.toUpperCase()])hp.push(pl.toUpperCase());else return a;return' '});
 if(hp.length)s.hide=hp;if(ht.length)s.hideT=ht;
 if(/studio|efficien/.test(t))s.beds=[0];if(m=t.match(/(\d|one|two)[\s-]*(?:bed|br|bd)/))s.beds=[...(s.beds||[]),m[1]==='one'?1:m[1]==='two'?2:+m[1]];
 if(m=t.match(/(?:under|below|less than|max|up to|<)\s*(\d+(?:\.\d+)?k?)/))s.max=/k$/.test(m[1])?parseFloat(m[1])*1000:+m[1];
 if(m=t.match(/(?:over|above|at least|min|from)\s*(\d{3,5})(?!\s*(?:sq|sf))/))s.min=+m[1];if(m=t.match(/(\d{3,4})\s*(?:sq|sf)/))s.sf=+m[1];
 if(/(?:2|two)[\s-]*bath/.test(t))s.baths=2;
 if(/balcon|patio/.test(t))f.push('balcony');if(/washer|dryer|laundry in|w\/d/.test(t))f.push('wd');if(/\bden\b|office space|home office/.test(t))f.push('den');if(/elevator|lift/.test(t))f.push('lift');if(/no stairs|step.?free/.test(t))f.push('nostairs');if(/ground floor|first floor/.test(t))s.floors=[1];if(/top floor/.test(t))f.push('top');
 if(/island/.test(t))s.kitchen=['island'];if(/premier|renovat/.test(t))s.finish='premier';if(/courtyard/.test(t))s.view=['courtyard'];if(/pool view|facing (?:a |the )?pool/.test(t))s.view=['pool'];else if(/pool/.test(t)){s.near='pool';s.nearMin=2}if(/dog|pet/.test(t)){s.near='dog';s.nearMin=6}if(/gym|fitness/.test(t)){s.near='gym';s.nearMin=3}
 if(/morning sun/.test(t))s.sun=['morning'];if(/afternoon sun/.test(t))s.sun=['afternoon'];
 for(let i=0;i<12;i++)if(new RegExp('\\b'+['january','february','march','april','may','june','july','august','september','october','november','december'][i]+'\\b|\\b'+MON[i].toLowerCase()+'\\b').test(t)){const n=new Date(),y=n.getFullYear()+(i<n.getMonth()?1:0);s.from=iso(new Date(y,i,1));s.to=iso(new Date(y,i+1,0))}
 if(f.length)s.feat=f;return s}
let sugs=[];
function suggest(){const q=$('q').value.trim();sugs=[];if(!q){$('sug').hidden=true;return}
 const p=parse(q),lab=()=>{const o=st;st={...Z(),...p};const a=active().map(x=>x[0]).join(', ');st=o;return a};
 if(Object.keys(p).length)sugs.push([`Filter: ${lab()}`,plural(run({...Z(),...p}).length,'unit'),()=>{st={...Z(),...p,hide:[...new Set([...st.hide,...(p.hide||[])])],hideT:[...new Set([...st.hideT,...(p.hideT||[])])],nice:st.nice,sort:st.sort};closeHome();update();fitHits()}]);
 const k=q.toLowerCase().replace(/^#|unit\s*/g,'');
 if(/\d/.test(k)){const l=Object.keys(where).filter(u=>u.includes(k)||u.replace('-','').includes(k)),av=l.filter(u=>homes.some(h=>h.id===u));[...av,...l.filter(u=>!av.includes(u))].slice(0,5).forEach(u=>{const h=homes.find(x=>x.id===u);sugs.push(['Unit '+u,h?money(h.price)+', '+readyT(h).toLowerCase():'Not listed now',()=>h?openHome(u):showStack(where[u].s,u,true)])})}
 Object.keys(plans).filter(x=>x.toLowerCase()===k||('plan '+x.toLowerCase())===k).forEach(x=>sugs.push(['Plan '+x,plural(homes.filter(h=>h.plan===x).length,'unit'),()=>{st={...Z(),plan:x};update();fitHits()}]));
 if(k.length>2)prop.amenities.filter(a=>a.n.toLowerCase().includes(k)&&!['mail','trash','entry'].includes(a.t)).slice(0,3).forEach(a=>sugs.push([a.n,'On the map',()=>openPlace(prop.amenities.indexOf(a),true)]));
 $('sug').innerHTML=sugs.length?sugs.map((s,i)=>`<button data-i="${i}" class="${i?'':'on'}">${esc(s[0])} <small>${esc(s[1])}</small></button>`).join(''):'<button disabled>No match. Try a unit number, a price or a feature.</button>';$('sug').hidden=false}
const pick=i=>{const s=sugs[i];if(!s)return;$('sug').hidden=true;$('q').value='';$('q').blur();s[2]()};
$('q').addEventListener('input',suggest);$('q').addEventListener('focus',suggest);$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();pick(0)}if(e.key==='Escape')$('sug').hidden=true});
$('sug').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-i]');if(b){e.preventDefault();pick(+b.dataset.i)}});$('q').addEventListener('blur',()=>setTimeout(()=>$('sug').hidden=true,150));

/* ---------- guided chooser ---------- */
let qz=0,qs;
const QUIZ=[
 ['How many bedrooms?','Pick any that work.',()=>[0,1,2].map(b=>qb('beds',b,bedT(b))).join('')],
 ['What can you spend a month?','The listed price, before usage bills.',()=>[1200,1350,1500,1800,2100].map(v=>`<button data-one="max" data-v="${v}" aria-pressed="${qs.max===v}">Up to ${money(v)}</button>`).join('')+`<button data-one="max" data-v="0" aria-pressed="${qs.max===0}">No limit</button>`],
 ['When do you need to be in?','The latest date that works.',()=>[30,60,90,120].map(n=>{const d=new Date();d.setDate(d.getDate()+n);const v=iso(d);return `<button data-one="to" data-v="${v}" aria-pressed="${qs.to===v}">Within ${n} days</button>`}).join('')+`<button data-one="to" data-v="" aria-pressed="${!qs.to}">I'm flexible</button>`],
 ['What can you not live without?','Units without these are hidden. Fewer is better.',()=>['balcony','wd','bath2','den','nostairs','ground','top','off'].map(k=>qb('feat',k,FEAT[k][0])).join('')],
 ['What would be nice?','These only change the order.',()=>Object.keys(NICE).filter(k=>!qs.feat.includes(k)).map(k=>qb('nice',k,NICE[k][0])).join('')]];
const qb=(k,v,l)=>`<button data-many="${k}" data-v="${v}" aria-pressed="${qs[k].includes(v)}">${esc(l)}</button>`;
function quiz(){const[a,b,f]=QUIZ[qz],n=run(qs).length;modal(`<div class="dots">${QUIZ.map((_,i)=>`<i class="${i<=qz?'on':''}"></i>`).join('')}</div><div class="mh"><div><h2>${a}</h2><p>${b}</p></div><button data-x="1">Close</button></div><div class="opts">${f()}</div><p style="margin:18px 0 0"><b>${plural(n,'unit')}</b> so far${n?'':'. Loosen something, or finish to see the closest ones.'}</p><div class="cta"><button data-qb="1" ${qz?'':'disabled'}>Back</button><button class="solid" data-qn="1">${qz<QUIZ.length-1?'Next':'Show my units'}</button></div>`,1)}

/* ---------- compare and saved ---------- */
function tray(){const t=$('tray');cmp=cmp.filter(u=>homes.some(h=>h.id===u));t.hidden=!cmp.length;t.innerHTML=`<span>${cmp.length} to compare</span><span style="display:flex;gap:6px"><button data-cc="1">Clear</button><button data-co="1" ${cmp.length<2?'disabled':''}>Compare</button></span>`}
function compare(list=cmp.map(u=>homes.find(h=>h.id===u)).filter(Boolean),title='Compare units'){
 const rows=[['Price',h=>money(h.price),h=>h.price,1],['Size',h=>h.sf.toLocaleString()+' sq ft',h=>h.sf,-1],['Price per sq ft',h=>'$'+(h.price/h.sf).toFixed(2),h=>h.price/h.sf,1],['Ready',h=>readyT(h)],['Beds and baths',h=>bedT(h.beds)+(h.baths?', '+plural(h.baths,'bath'):'')],['Finish',h=>h.premier?'Premier, renovated':'Classic'],['Kitchen',h=>KIT[h.kitchen]||'Ask leasing'],['Balcony',h=>h.balcony?'Yes':'Not on plan',h=>h.balcony?0:1,1],['In-unit laundry',h=>h.wd?'Washer and dryer spot':'Not on plan',h=>h.wd?0:1,1],['Floor',h=>h.fl+(h.top?', top':'')],['Access',h=>h.fl===1?'Ground floor':h.lift===1?'Elevator':h.lift===0?'Stairs only':'Ask leasing',h=>h.fl===1||h.lift===1?0:1,1],['Faces',h=>h.view],['Light',h=>h.sun.map(x=>SUN[x]).join(', ')],['Pool',h=>h.near.pool.m+' min',h=>h.near.pool.m,1],['Fitness',h=>h.near.gym.m+' min',h=>h.near.gym.m,1],['Dog park or pet spa',h=>h.near.dog.m+' min',h=>h.near.dog.m,1]];
 if(st.nice.length)rows.unshift(['Nice to haves met',h=>score(h)+' of '+st.nice.length,h=>score(h),-1]);
 modal(`<div class="mh"><div><h2>${title}</h2><p>${list.length>1?'Green marks the best in each row.':''}</p></div><button data-x="1">Close</button></div>${list.length?`<div class="scroll"><table class="cmp"><tr><th></th>${list.map(h=>`<td>${h.img?`<img src="${ROOT}plans/${esc(h.plan)}.webp" alt="">`:''}<br><button data-go="${esc(h.id)}" style="margin-top:6px"><b>${esc(h.id)}</b></button></td>`).join('')}</tr>${rows.map(([l,f,v,s])=>{const a=v?list.map(v):[],best=v?(s>0?Math.min(...a):Math.max(...a)):0,diff=new Set(a).size>1;return `<tr><th>${l}</th>${list.map((h,i)=>`<td class="${diff&&a[i]===best?'best':''}">${esc(f(h))}</td>`).join('')}</tr>`}).join('')}</table></div><div class="cta"><button class="solid" id="askall">Copy a tour request for ${list.length===1?'it':'all '+list.length}</button></div>`:'<p>Tap the heart on any unit to keep it here.</p>'}`);
 if($('askall'))$('askall').onclick=()=>ask(list)}

/* ---------- map ---------- */
const view={k:.4,x:0,y:0};let cells=[],lastK=0;
const cen=p=>{let a=0,x=0,y=0;for(let i=0;i<p.length;i++){const[q,r]=p[i],[s,t]=p[(i+1)%p.length],c=q*t-s*r;a+=c;x+=(q+s)*c;y+=(r+t)*c}return[x/(3*a),y/(3*a)]};
function buildMap(){if(F3){F3.icons=ICON;amen();return}const m=prop.map,R=(a,c)=>a.map(r=>`<rect class="${c}" x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="${r[4]||0}"/>`).join('');
 const bl={};prop.stacks.forEach(s=>{(bl[s.ph+'|'+s.b]??=[]).push(s.c)});
 $('world').innerHTML='<defs><pattern id="stall" width="9" height="44" patternUnits="userSpaceOnUse"><path d="M0 0V15M0 29V44" stroke="var(--block)" stroke-width="1.1" opacity=".75"/></pattern></defs>'+R(m.blocks,'blk')+R(m.paving,'pav')+m.paving.map(r=>`<rect fill="url(#stall)" x="${r[0]+3}" y="${r[1]+3}" width="${r[2]-6}" height="${r[3]-6}"/><text class="pk" x="${r[0]+r[2]/2}" y="${r[1]+r[3]/2}">${Math.min(r[2],r[3])>70?'Parking':''}</text>`).join('')+R(m.courts,'crt')+R(m.green,'grn')+R(m.pools,'wat')+m.water.map(d=>`<path class="wat" d="${d}"/>`).join('')+(m.land||[]).map(([c,d,w])=>`<path class="land l-${c}" d="${d}"${w?` style="fill:none;stroke-width:${w}"`:''}/>`).join('')
 +m.streets.map(([t,x,y,a])=>`<text class="st" transform="translate(${x} ${y}) rotate(${a})">${esc(t)}</text>`).join('')
 +m.extra.map(([a,b,c,d,t])=>`<rect class="crt" stroke="var(--soft)" stroke-width=".6" x="${a}" y="${b}" width="${c-a}" height="${d-b}"/>`).join('')
 +prop.stacks.map((s,i)=>`<polygon class="cell p${s.ph}" data-s="${i}" points="${s.pts.map(p=>p.join()).join(' ')}"/>`).join('')
 +`<g id="lifts">${m.stairs.map(([x,y])=>`<path class="stair" d="M${x-5} ${y+4}h3v-3h3v-3h4"/>`).join('')}${m.lifts.map(([x,y])=>`<rect class="lift" x="${x-5}" y="${y-5}" width="10" height="10" rx="2"/><text class="liftt" x="${x}" y="${y+.3}">E</text>`).join('')}</g><g id="nums"></g><g id="bls">${Object.entries(bl).map(([k,c])=>`<text class="bl" x="${sum(c.map(p=>p[0]))/c.length}" y="${Math.min(...c.map(p=>p[1]))-26}">Bldg ${k.split('|')[1]}</text>`).join('')}</g><g id="ams"></g>`;
 cells=[...$('world').querySelectorAll('.cell')];amen()}
/* icons are drawn on a 16 by 16 grid */
const ICON={pool:'M1 6c2-2 3-2 5 0s3 2 5 0 3-1 4 0M1 11c2-2 3-2 5 0s3 2 5 0 3-1 4 0',gym:'M1 8h14M4 4v8M12 4v8M2 6v4M14 6v4',dog:'M8 8c3 0 5 5 3 6-1 .6-2-.5-3-.5S6 14.600 5 14c-2-1 0-6 3-6M3 6v1.500M6 2.500V4.500M10 2.500V4.500M13 6v1.500',work:'M3 3h10v7H3zM1 13h14',lounge:'M8 1c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 1 .5 2 1 2 1-1 1-3 1-6',sport:'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1M8 1c-1 5 0 8 6 10M2 5c5 0 8 2 9 9',park:'M8 15V9M8 1l4 5h-2l3 4H3l3-4H4z',court:'M8 15V8M8 1a4 4 0 0 0-3 7c1 1 5 1 6 0a4 4 0 0 0-3-7',mail:'M1 3h14v10H1zM1 4l7 5 7-5',package:'M2 5l6-3 6 3v7l-6 3-6-3zM2 5l6 3 6-3M8 8v7',laundry:'M2 1h12v14H2zM8 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M4 3h2',office:'M5 11a3.500 3.500 0 1 1 2-2l7 0v3M11 9v2',wc:'M5 2v0M5 5v5M3 7h4M5 10v5M11 2v0M11 5v10M9 7h4',trash:'M2 4h12M6 4V2h4v2M4 4l1 11h6l1-11',entry:'M4 15V1h8v14M1 15h14M9 8v1'};
const BIG=['pool','dog','gym','park','office','sport'],SMALL=['mail','trash','entry','wc'];
const amMin=t=>t===st.near?0:BIG.includes(t)?.6:t==='trash'||t==='entry'?1.7:SMALL.includes(t)?1.35:.95,labMin=t=>t===st.near?0:BIG.includes(t)?.6:SMALL.includes(t)?2.6:1.2;
const short=a=>a.t==='court'?a.n.split(',')[0]:a.t==='entry'?'Entry':a.n;
function amen(){if(F3)return F3.do('amen',showAm,st.near);$('ams').innerHTML=showAm?prop.amenities.map((a,i)=>`<g class="amd ${st.near===a.t?'on':''}" data-t="${a.t}" data-p="${i}" transform="translate(${a.x} ${a.y})"><g class="ic"><circle r="11"/><path transform="translate(-7 -7) scale(.875)" d="${ICON[a.t]||''}"/></g></g>`+`<text class="am" data-t="${a.t}" x="${a.x}" y="${a.y}" dy="${a.n==='Pet Spa'?'-1.3em':'2em'}">${esc(short(a))}</text>`).join(''):''}

/* ---------- places, Street View ---------- */
const geo=(x,y)=>{const g=prop.geo;return[g.lat[0]*x+g.lat[1]*y+g.lat[2],g.lng[0]*x+g.lng[1]*y+g.lng[2]]},MU=.255;/* meters per map unit */
function street(x,y,name){let b=null;const scan=only=>{for(const[n,p]of prop.geo.roads){if(only&&!only.startsWith(n))continue;for(let i=1;i<p.length;i++){const[a,c]=p[i-1],[d,e]=p[i],l=(d-a)**2+(e-c)**2,u=l?clamp(((x-a)*(d-a)+(y-c)*(e-c))/l,0,1):0,X=a+u*(d-a),Y=c+u*(e-c),D=Math.hypot(X-x,Y-y);if(!b||D<b.D)b={X,Y,D,n}}}};if(name)scan(name);if(!b)scan();return b}
function links(x,y,o={}){if(!prop.geo)return'';const s=street(x,y,o.name),[la,ln]=geo(s.X,s.Y),[pa,pn]=geo(x,y),h=(Math.atan2(x-s.X,s.Y-y)*180/Math.PI+360)%360,up=o.fl?Math.round(clamp(Math.atan2((o.fl-1)*3.1,Math.max(s.D*MU,8))*57.3,0,45)):5;
 const sv=`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${la.toFixed(6)},${ln.toFixed(6)}&heading=${Math.round(h)}&pitch=${up}&fov=80`,sat=`https://www.google.com/maps/@?api=1&map_action=map&center=${pa.toFixed(6)},${pn.toFixed(6)}&zoom=20&basemap=satellite`;
 return`<div class="cta ext"><a href="${esc(sv)}" target="_blank" rel="noopener">Street View</a><a href="${esc(sat)}" target="_blank" rel="noopener">Satellite</a></div><p class="cap">${o.name?`Street View opens on ${esc(s.n)}, facing this side of the building.`:`Street View opens on ${esc(s.n)}, the closest street, and may not see this spot. Satellite shows it from above.`} Google's photos can be a few years old.</p>`}
const unitLinks=h=>links(...prop.stacks[h.s].c,{name:h.kind==='street'?h.view:'',fl:h.fl});
const facing=a=>homes.filter(h=>(a.v||[]).includes(h.ph+'|'+h.view)&&(!floor||h.fl===floor)).sort((x,y)=>x.price-y.price);
function openPlace(i,fly){const a=prop.amenities[i];if(!a)return;hidePop();document.body.classList.remove('lst');if(!showAm){showAm=true;amen()}
 const f=facing(a),h=sel&&homes.find(x=>x.id===sel),m=h&&Math.max(1,Math.round(Math.hypot(a.x-h.x,a.y-h.y)*prop.feetPerUnit*1.3/265));
 $('pop').hidden=false;$('pop').scrollTop=0;$('pop').innerHTML=`<button class="x" data-px="1" aria-label="Close">×</button><h3>${esc(a.n)}</h3>${m?`<p>About ${m} min walk from ${esc(h.id)}</p>`:''}${(a.i||[]).length?`<ul class="pl">${a.i.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${links(a.x,a.y)}${(a.v||[]).length?`<h4>${f.length?plural(f.length,'open unit')+(f.length===1?' faces':' face')+' this':'No open units face this right now'}</h4>`+f.map(x=>`<button class="fl" data-go="${esc(x.id)}"><span><b>${esc(x.id)}</b> · floor ${x.fl}</span><span>${money(x.price)}, ${bedT(x.beds).toLowerCase()}</span></button>`).join(''):''}`;
 if(fly||view.k<1.2)flyTo(a.x,a.y,Math.max(view.k,2),innerWidth<=760?.22:.35);amen();$('ams')?.querySelector(`[data-p="${i}"]`)?.classList.add('on');lastK=0;place()}
function placeList(){const G=[['Pools',['pool']],['Courtyards',['court']],['Parks and pets',['park','dog']],['Fitness and sport',['gym','sport']],['Lounges and work',['lounge','work']],['Everyday',['office','package','laundry','wc','mail']]];
 modal(`<div class="mh"><div><h2>Amenities and courtyards</h2><p>Tap one to see it on the map, what's there and which open units face it.</p></div><button data-x="1">Close</button></div><p><button id="amt">${showAm?'Hide amenities on the map':'Show amenities on the map'}</button></p><div class="places">${G.map(([n,ts])=>`<section><h3>${n}</h3>${prop.amenities.map((a,i)=>[a,i]).filter(([a])=>ts.includes(a.t)).map(([a,i])=>{const f=(a.v||[]).length?facing(a).length:0;return`<button data-pl="${i}"><span>${esc(a.n)}${a.t==='mail'||a.t==='laundry'?`<small> near building ${esc(nearB(a))}</small>`:''}</span>${f?`<small>${plural(f,'open unit')} facing</small>`:''}</button>`}).join('')}</section>`).join('')}</div>${prop.more?`<h3 style="margin-top:20px">Also listed by the property, not marked on its map</h3><ul class="pl">${prop.more.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}<p class="cap">Drawn from the property's site map, website and photos. ${prop.source?`<a href="${esc(prop.source)}" target="_blank" rel="noopener">See the property's amenity photos</a>`:''}</p>`);
 $('amt').onclick=()=>{showAm=!showAm;amen();lastK=0;place();closeAll()};
 $('modal').querySelectorAll('[data-pl]').forEach(b=>b.onclick=()=>{closeAll();openPlace(+b.dataset.pl,true)})}
const nearB=a=>{let b,d=1e9;prop.stacks.forEach(s=>{const e=Math.hypot(s.c[0]-a.x,s.c[1]-a.y);if(e<d){d=e;b=s}});return b.ph+'-'+b.b};
const numT=u=>u.split('-')[1].replace(/^0+/,'');
function marks(){if(F3)return F3.do('marks',hits.filter(h=>!floor||h.fl===floor),sel,saved);if(!cells.length)return;const by={};hits.filter(h=>!floor||h.fl===floor).forEach(h=>(by[h.s]??=[]).push(h.id));const ss=sel?where[sel]?.s:-1,out=[];
 prop.stacks.forEach((s,i)=>{const on=by[i]||[];cells[i].classList.toggle('has',!!on.length);cells[i].classList.toggle('sel',i===ss);
  const us=floor?s.u.filter(x=>x[1]===floor):s.u,big=floor?' big':'',lh=6.2;
  us.forEach(([u],j)=>{const y=s.c[1]+(j-(us.length-1)/2)*lh,o=on.includes(u)||u===sel,w=floor?22:18;
   if(o)out.push(`<rect class="row${u===sel?' s':''}" x="${s.c[0]-w/2}" y="${y-(floor?4.6:3)}" width="${w}" height="${floor?9.200:6}" rx="1.5"/><text class="rowt${big}${u===sel?' s':''}" x="${s.c[0]}" y="${y+.2}">${numT(u)}</text>`);
   else out.push(`<text class="num${big}${on.length?' h':''}" x="${s.c[0]}" y="${y+.2}">${numT(u)}</text>`)})});
 $('nums').innerHTML=out.join('');lastK=0;place()}
let raf=0,pinData=[];
const place=()=>{if(!raf&&!F3)raf=requestAnimationFrame(()=>{raf=0;paint()})};
function paint(){const w=$('world'),k=view.k;w.setAttribute('transform',`translate(${view.x} ${view.y}) scale(${k})`);w.style.setProperty('--i',1/k);
 const lab=k>=(floor?1.35:1.75);$('nums').style.display=lab?'':'none';$('lifts').style.display=k>=1.1?'':'none';$('bls').style.display=k>=.9&&!lab?'':'none';
 document.querySelectorAll('.amd').forEach(c=>c.style.display=k>=amMin(c.dataset.t)||c.classList.contains('on')?'':'none');
 document.querySelectorAll('.am').forEach(t=>t.style.display=k>=labMin(t.dataset.t)?'':'none');
 if(lab){if(pinData.length||lastK!==-1){pinData=[];$('pins').innerHTML='';lastK=-1}return}
 if(lastK<=0||Math.abs(k/lastK-1)>.06){lastK=k;const g=[];
  hits.filter(h=>!floor||h.fl===floor).forEach(h=>{const X=h.x*k,Y=h.y*k,c=g.find(c=>Math.abs(c.X-X)<76&&Math.abs(c.Y-Y)<36);c?c.h.push(h):g.push({X,Y,h:[h]})});
  pinData=g.map(c=>mid(c.h));
  for(let again=true;again;){again=false;for(let i=0;i<pinData.length&&!again;i++)for(let j=i+1;j<pinData.length;j++){const a=pinData[i],b=pinData[j];if(Math.abs(a.x-b.x)*k<74&&Math.abs(a.y-b.y)*k<31){pinData.splice(j,1);pinData[i]=mid(a.h.concat(b.h));again=true;break}}}
  $('pins').innerHTML=pinData.map((p,i)=>{const o=p.h[0],one=p.h.length===1;return `<button class="pin${p.h.some(h=>h.id===sel)?' sel':''}${p.h.some(h=>saved.has(h.id))?' sv':''}" data-i="${i}" aria-label="${one?`Unit ${esc(o.id)}, ${money(o.price)}`:p.h.length+' units from '+money(Math.min(...p.h.map(h=>h.price)))}">${one?money(o.price):p.h.length+' units'}</button>`}).join('')}
 [...$('pins').children].forEach((e,i)=>{const p=pinData[i];e.style.left=p.x*k+view.x+'px';e.style.top=p.y*k+view.y+'px'})}
const mid=h=>({x:sum(h.map(o=>o.x))/h.length,y:sum(h.map(o=>o.y))/h.length,h});
const box=()=>$('map').getBoundingClientRect();
function limit(){const b=box(),B=prop.box;view.x=clamp(view.x,b.width*.5-(B[0]+B[2])*view.k,b.width*.5-B[0]*view.k);view.y=clamp(view.y,b.height*.5-(B[1]+B[3])*view.k,b.height*.5-B[1]*view.k)}
let anim=0;
function go(k,x,y,ms=420){cancelAnimationFrame(anim);const a={...view},t0=performance.now();if(matchMedia('(prefers-reduced-motion:reduce)').matches||document.hidden)ms=0;
 const f=t=>{const p=ms?clamp((t-t0)/ms,0,1):1,e=1-(1-p)**3,kk=a.k*(k/a.k)**e;const r=k===a.k?e:(kk-a.k)/(k-a.k);view.k=kk;view.x=a.x+(x-a.x)*r;view.y=a.y+(y-a.y)*r;paint();if(p<1)anim=requestAnimationFrame(f)};f(ms?t0:0)}
function flyTo(x,y,k,at=.5){if(F3)return F3.do('fly',x,y,k);const b=box();if(!b.width)return;go(k,b.width/2-x*k,b.height*at-y*k)}
function fitBox(x0,y0,x1,y1,mx=1.6,ms){if(F3){hidePop();return F3.do('fit',x0,y0,x1,y1)}const b=box();if(!b.width)return;const H=b.height-foot2(),k=clamp(Math.min((b.width-90)/(x1-x0),(H-70)/(y1-y0)),.2,mx);go(k,b.width/2-(x0+x1)/2*k,H/2-(y0+y1)/2*k,ms)}
const foot2=()=>innerWidth<=760?74:0;/* room for the list button on phones */
const fitAll=ms=>{if(F3)return F3.do('home');const B=prop.box,b=box(),H=b.height-foot2(),k=Math.min(b.width/B[2],H/B[3])*.98;if(b.width)go(k,b.width/2-(B[0]+B[2]/2)*k,H/2-(B[1]+B[3]/2)*k,ms)};
function fitHits(){if(!hits.length||hits.length>60)return fitAll();const X=hits.map(h=>h.x),Y=hits.map(h=>h.y);fitBox(Math.min(...X)-40,Math.min(...Y)-40,Math.max(...X)+40,Math.max(...Y)+40)}
function zoomAt(f,cx,cy){if(F3)return F3.do('zoom',f);cancelAnimationFrame(anim);const b=box(),k=clamp(view.k*f,.18,7),r=k/view.k;cx??=b.width/2;cy??=b.height/2;view.x=cx-(cx-view.x)*r;view.y=cy-(cy-view.y)*r;view.k=k;limit();place()}
function showStack(i,u,fly){const s=prop.stacks[i],w=where[s.u[0][0]];if(fly){document.body.classList.remove('lst');flyTo(s.c[0],s.c[1],Math.max(view.k,2.3),innerWidth<=760?.2:.5)}
 cells.forEach((c,j)=>c.classList.toggle('lit',j===i));if(F3)F3.do('lit',i,u);
 const lift=prop.elevators[s.ph]?.[s.b];$('pop').hidden=false;$('pop').innerHTML=`<button class="x" data-px="1" aria-label="Close">×</button><h3>${esc(prop.phaseWord)} ${s.ph}, building ${esc(s.b)}</h3><p>Faces ${DIR[s.d]}, toward ${esc(s.view)}. ${lift===1?'Elevator building.':lift===0?'Stairs only.':''}</p>`+s.u.map(([id,f])=>{const h=homes.find(x=>x.id===id);return `<button class="fl" data-go="${id}" ${h?'':'disabled'} style="${id===u?'border-color:var(--hot)':''}"><span><b>${id}</b> · floor ${f}</span><span>${h?money(h.price)+', '+bedT(h.beds).toLowerCase():'Not listed'}</span></button>`}).join('')+links(...s.c,{name:s.k==='street'?s.view:'',fl:2})}
const inside=(p,x,y)=>{let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r}return r};
const mp=$('map'),pts=new Map();let moved=0,pinch=0;
mp.addEventListener('pointerdown',e=>{if(F3||e.target.closest('#floors,#zoom,#amb,#pop'))return;pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1)moved=0;cancelAnimationFrame(anim);pinch=0});
addEventListener('pointermove',e=>{const o=pts.get(e.pointerId);if(!o)return;const dx=e.clientX-o[0],dy=e.clientY-o[1];
 if(pts.size===1){moved+=Math.abs(dx)+Math.abs(dy);if(moved<5)return;mp.classList.add('drag');view.x+=dx;view.y+=dy;pts.set(e.pointerId,[e.clientX,e.clientY]);limit();place()}
 else{pts.set(e.pointerId,[e.clientX,e.clientY]);moved=99;const[a,b]=[...pts.values()],D=Math.hypot(a[0]-b[0],a[1]-b[1]),r=box();if(pinch)zoomAt(D/pinch,(a[0]+b[0])/2-r.left,(a[1]+b[1])/2-r.top);pinch=D}});
const up=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);pinch=0;mp.classList.remove('drag');
 if(e.type==='pointerup'&&moved<5&&!pts.size){const pin=e.target.closest?.('.pin');if(pin){const p=pinData[+pin.dataset.i];if(p.h.length===1)openHome(p.h[0].id);else{const X=p.h.map(h=>h.x),Y=p.h.map(h=>h.y),w=Math.max(...X)-Math.min(...X)+Math.max(...Y)-Math.min(...Y);w<14?flyTo(p.x,p.y,2.4):fitBox(Math.min(...X)-20,Math.min(...Y)-20,Math.max(...X)+20,Math.max(...Y)+20,2.4)}return}
  const r=box(),x=(e.clientX-r.left-view.x)/view.k,y=(e.clientY-r.top-view.y)/view.k,am=e.target.closest?.('.amd');if(am)return openPlace(+am.dataset.p);const i=prop.stacks.findIndex(s=>inside(s.pts,x,y));if(i>=0)return showStack(i);
  if(e.target.closest?.('.land,.grn,.wat')){let b=-1,d=95;prop.amenities.forEach((a,j)=>{if(['mail','trash','entry','wc','laundry','package'].includes(a.t))return;const D=Math.hypot(a.x-x,a.y-y);if(D<d){d=D;b=j}});if(b>=0)return openPlace(b)}hidePop()}};
const hidePop=()=>{$('pop').hidden=true;if(F3)F3.do('lit',-1);cells.forEach(c=>c.classList.remove('lit'))};
addEventListener('pointerup',up);addEventListener('pointercancel',up);
$('pins').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const p=pinData[+e.target.dataset.i];if(p){e.preventDefault();p.h.length===1?openHome(p.h[0].id):flyTo(p.x,p.y,view.k*2)}}});
mp.addEventListener('wheel',e=>{if(F3||e.target.closest('#pop'))return;e.preventDefault();const r=box();zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016)),e.clientX-r.left,e.clientY-r.top)},{passive:false});
mp.addEventListener('dblclick',e=>{if(F3||e.target.closest('button'))return;const r=box();zoomAt(1.8,e.clientX-r.left,e.clientY-r.top)});
$('zi').onclick=()=>zoomAt(1.5);$('zo').onclick=()=>zoomAt(1/1.5);$('zf').onclick=()=>fitAll();$('amb').onclick=placeList;
$('pop').addEventListener('click',e=>{const b=e.target.closest('button');if(b?.dataset.px)hidePop();else if(b?.dataset.go)openHome(b.dataset.go,false)});
function floorsUI(){$('floors').innerHTML=`<select id="fsel" aria-label="Floor">${[0,5,4,3,2,1].map(f=>`<option value="${f}" ${f===floor?'selected':''}>${f?'Floor '+f:'All floors'}</option>`).join('')}</select><span>Floor</span>`+[0,5,4,3,2,1].map(f=>`<button data-f="${f}" aria-pressed="${floor===f}">${f||'All'}</button>`).join('')}
$('floors').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;floor=+b.dataset.f;floorsUI();marks()});
$('floors').addEventListener('change',e=>{floor=+e.target.value;floorsUI();marks()});
let rw=0;const ro=new ResizeObserver(()=>{const b=box();if(prop&&b.width){if(!rw)fitAll(0);rw=b.width;place()}});ro.observe(mp);

/* ---------- leasing desk ---------- */
const CSVH='unit,plan,finish,price,available,status';
const allRec=()=>{const a={...base};for(const k in over)a[k]={...(a[k]||{}),...over[k],u:k};return Object.values(a).filter(r=>r.status!=='off').sort((a,b)=>a.u.localeCompare(b.u,undefined,{numeric:true}))};
const recOf=u=>({...(base[u]||{}),...(over[u]||{}),u});
async function write(ch,label){ /* ch: {unit: record or null} */
 const prev={};for(const u in ch)prev[u]=over[u]?{...over[u]}:null;
 for(const u in ch){if(ch[u])over[u]=ch[u];else delete over[u]}
 rebuild();update();
 if(db){try{for(const u in ch){const d=db.doc('units/'+u);ch[u]?await d.set(ch[u]):await d.delete()}}catch(e){for(const u in prev)prev[u]?over[u]=prev[u]:delete over[u];rebuild();update();if($('deskb'))deskRows();toast('Not saved. Only editors of this page can change listings.');return false}}
 else local();
 if(label!=='undo')undo.push(prev);toast(label==='undo'?'Undone':db?'Saved for everyone':'Updated in this browser only');return true}
const local=()=>{try{localStorage.setItem('pmf-demo',JSON.stringify({over,settings}))}catch(e){}};
const clean=r=>{const o={plan:r.plan,premier:r.premier?1:0,price:+r.price,date:r.date,status:r.status};if(r.balcony!=null)o.balcony=r.balcony;return o};
let dq='';
function desk(){const L=homes,by=[0,1,2].map(b=>L.filter(h=>h.beds===b)),avg=a=>a.length?money(sum(a.map(h=>h.price))/a.length):'None';
 modal(`<div class="mh"><div><h2>Leasing desk</h2><p>Changes here update the map renters see.</p></div><button data-x="1">Close</button></div>
 ${db?'':`<p class="note">${dbState==='wait'?'Connecting to shared listings…':'Demo mode: your edits show on the map right away and are kept in this browser only. They don\'t change what anyone else sees.'}</p>`}
 <div class="kpi"><div><b>${L.length}</b>of ${Object.keys(where).length.toLocaleString()} units listed</div><div><b>${L.filter(h=>h.date<=today).length}</b>ready now</div>${by.map((a,b)=>`<div><b>${avg(a)}</b>average ${bedT(b).toLowerCase()}, ${a.length} listed</div>`).join('')}</div>
 <div class="tools"><label class="fld" style="flex:1 1 180px">Find a unit or plan<input id="dq" value="${esc(dq)}" placeholder="1-1309 or 2F"></label><button id="dadd">Add a listing</button><button id="dbulk">Change prices</button><button id="dcsv">Import or export</button><button id="dset">Property details</button><button id="dundo" ${undo.length?'':'disabled'}>Undo</button></div>
 <div id="dform"></div><div class="scroll"><table class="desk"><thead><tr><th>Unit</th><th>Plan</th><th>Finish</th><th>Price</th><th>Available</th><th>Status</th></tr></thead><tbody id="deskb"></tbody></table></div>
 <details><summary>Use this for another property</summary><p>Everything specific to this community sits in two files, <b>property.json</b> (outlines, unit numbers, streets, amenities, elevators, fees) and <b>units.json</b> (floor plans and starting listings). Replace those two files and the drawings in <b>plans</b>, then set the two brand colors at the top of <b>app.css</b>. The search, filters, compare and leasing desk need no changes.</p></details>`);deskRows()}
function deskRows(){const q=dq.toLowerCase(),r=allRec().filter(x=>!q||x.u.includes(q)||x.plan.toLowerCase().includes(q));
 $('deskb').innerHTML=r.map(x=>`<tr data-u="${esc(x.u)}"><td class="u">${esc(x.u)}</td><td><select data-f="plan" aria-label="Plan">${Object.keys(plans).map(k=>`<option ${k===x.plan?'selected':''}>${k}</option>`).join('')}</select></td><td><select data-f="premier" aria-label="Finish"><option value="0">Classic</option><option value="1" ${x.premier?'selected':''}>Premier</option></select></td><td><input type="number" data-f="price" aria-label="Price" value="${+x.price||''}"></td><td><input type="date" data-f="date" aria-label="Available" value="${esc(x.date)}"></td><td><select data-f="status" aria-label="Status">${[['available','Available'],['held','On hold'],['leased','Leased'],['off','Remove']].map(([v,l])=>`<option value="${v}" ${x.status===v?'selected':''}>${l}</option>`).join('')}</select></td></tr>`).join('')||'<tr><td colspan="6">Nothing matches.</td></tr>'}
function parseCSV(t){const ok=[],bad=[];t.trim().split(/\r?\n/).forEach((l,i)=>{if(!l.trim()||/^\s*"?unit/i.test(l))return;const c=l.split(l.includes('\t')?'\t':',').map(x=>x.trim().replace(/^"|"$/g,'')),n=i+1;let[u,plan,fin,price,av,stt]=c;
  price=+String(price||'').replace(/[$\s]/g,'');if(/^now$/i.test(av||''))av=today;const us=(av||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);if(us)av=(us[3].length===2?'20':'')+us[3]+'-'+us[1].padStart(2,'0')+'-'+us[2].padStart(2,'0');
  plan=(plan||'').toUpperCase();stt=(stt||'available').toLowerCase();
  const why=!where[u]?'unit not on the map':!plans[plan]?'unknown plan':!(price>0)?'price missing':!/^\d{4}-\d\d-\d\d$/.test(av||'')?'date not readable':!['available','held','leased'].includes(stt)?'unknown status':'';
  why?bad.push(`Line ${n} (${u||'blank'}): ${why}`):ok.push({u,plan,premier:/prem|1|yes/i.test(fin)?1:0,price,date:av,status:stt})});return{ok,bad}}
function dform(k){const f=$('dform');
 if(k==='add'){f.innerHTML=`<form class="note" id="fa"><div class="tools" style="margin:0"><label class="fld">Unit<input id="au" placeholder="1-1309" required style="width:120px"></label><label class="fld">Plan<select id="ap">${Object.keys(plans).map(x=>`<option>${x}</option>`).join('')}</select></label><label class="fld">Finish<select id="af"><option value="0">Classic</option><option value="1">Premier</option></select></label><label class="fld">Price<input id="apr" type="number" required style="width:110px"></label><label class="fld">Available<input id="ad" type="date" value="${today}" required></label><button class="solid">Add</button></div></form>`;
  $('fa').onsubmit=async e=>{e.preventDefault();const u=$('au').value.trim();if(!where[u])return toast(`${u} isn't on this map. Use the form 1-1309.`);if(await write({[u]:clean({plan:$('ap').value,premier:+$('af').value,price:$('apr').value,date:$('ad').value,status:'available'})}))desk()}}
 if(k==='bulk'){f.innerHTML=`<form class="note" id="fb"><div class="tools" style="margin:0"><label class="fld">Which units<select id="bb"><option value="">All listed</option><option value="0">Studios</option><option value="1">1 beds</option><option value="2">2 beds</option></select></label><label class="fld">Change by<input id="bv" type="number" step="any" required placeholder="-25" style="width:110px"></label><label class="fld">In<select id="bt"><option value="d">Dollars</option><option value="p">Percent</option></select></label><button class="solid">Apply</button></div></form>`;
  $('fb').onsubmit=async e=>{e.preventDefault();const v=+$('bv').value,b=$('bb').value,ch={};homes.filter(h=>b===''||h.beds===+b).forEach(h=>ch[h.id]=clean({...recOf(h.id),price:Math.max(1,Math.round($('bt').value==='p'?h.price*(1+v/100):h.price+v))}));if(await write(ch))desk()}}
 if(k==='csv'){f.innerHTML=`<div class="note"><p style="margin:0 0 8px">Paste rows from a spreadsheet, or choose a CSV file. Columns: ${CSVH}.</p><textarea id="ct" rows="6" style="width:100%" placeholder="1-1309,1G,Premier,1294,2027-02-24,available"></textarea><div class="tools" style="margin:8px 0 0"><input type="file" id="cf" accept=".csv,.txt,.tsv" aria-label="CSV file" style="padding:8px"><button id="cm">Add and update</button><button id="cr">Replace all listings</button><button id="ce">Copy current list</button></div><p id="cmsg" style="margin:8px 0 0"></p></div>`;
  $('cf').onchange=async e=>{const x=e.target.files[0];if(x){$('ct').value=await x.text();chk()}};const chk=()=>{const r=parseCSV($('ct').value);$('cmsg').textContent=`${plural(r.ok.length,'row')} ready.`+(r.bad.length?` ${r.bad.length} skipped. ${r.bad.slice(0,4).join('. ')}.`:'');return r};$('ct').oninput=chk;
  const app=async rep=>{const r=chk();if(!r.ok.length)return;const ch={};if(rep)allRec().forEach(x=>ch[x.u]=clean({...x,status:'off'}));r.ok.forEach(x=>ch[x.u]=clean({...recOf(x.u),...x}));if(await write(ch))desk()};
  $('cm').onclick=()=>app(0);$('cr').onclick=()=>{const b=$('cr');if(b.dataset.s)return app(1);b.dataset.s=1;b.textContent='Tap again to replace everything'};
  $('ce').onclick=async()=>{const t=CSVH+'\n'+allRec().map(r=>[r.u,r.plan,r.premier?'Premier':'Classic',r.price,r.date,r.status].join()).join('\n');try{await navigator.clipboard.writeText(t);toast('Copied. Paste it into a spreadsheet.')}catch(e){$('ct').value=t;toast('Select the text to copy it')}}}
 if(k==='set'){const F={...prop.fees,...settings.fees},c={...prop.contact,...settings.contact};f.innerHTML=`<form class="note" id="fs"><div class="tools" style="margin:0"><label class="fld">Property name<input id="sn" value="${esc(settings.name||prop.name)}"></label><label class="fld">Leasing email<input id="se" type="email" value="${esc(c.email)}"></label><label class="fld">Leasing phone<input id="sp" value="${esc(c.phone)}"></label><label class="fld">Listings as of<input id="ss" value="${esc(settings.snapshot||prop.snapshot)}"></label>${[['petRent','Pet rent a month'],['petFee','One-time pet fee'],['application','Application fee'],['admin','Admin fee']].map(([a,b])=>`<label class="fld">${b}<input id="s_${a}" type="number" value="${+F[a]||0}" style="width:130px"></label>`).join('')}<button class="solid">Save</button></div></form>`;
  $('fs').onsubmit=async e=>{e.preventDefault();const n={name:$('sn').value.trim(),snapshot:$('ss').value.trim(),contact:{email:$('se').value.trim(),phone:$('sp').value.trim()},fees:Object.fromEntries(['petRent','petFee','application','admin'].map(a=>[a,+$('s_'+a).value||0]))};if(db){try{await db.doc('settings/main').set(n)}catch(x){return toast('Not saved. Only editors of this page can change this.')}}settings=n;head();if(!db)local();toast(db?'Saved for everyone':'Updated in this browser only')}}}
$('modal').addEventListener('input',e=>{if(e.target.id==='dq'){dq=e.target.value.trim();deskRows()}});
$('modal').addEventListener('change',async e=>{const f=e.target.dataset.f,u=e.target.closest('tr')?.dataset.u;if(!f||!u)return;let v=e.target.value;if(f==='price'&&!(+v>0)||f==='date'&&!v)return toast('That value is missing');if(f==='premier'||f==='price')v=+v;await write({[u]:clean({...recOf(u),[f]:v})});if(f==='status'&&$('deskb'))deskRows();if($('dundo'))$('dundo').disabled=!undo.length});
$('modal').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.x)closeAll();else if(d.go){closeAll();openHome(d.go)}
 else if(d.one){const v=d.one==='max'?+d.v:d.v;qs[d.one]=v;quiz()}else if(d.many){const v=d.many==='beds'?+d.v:d.v;qs[d.many]=flip(qs[d.many],v);if(d.many==='feat')qs.nice=qs.nice.filter(n=>!qs.feat.includes(n));quiz()}
 else if(d.qb){qz--;quiz()}else if(d.qn){if(qz<QUIZ.length-1){qz++;quiz()}else{st={...qs,sort:'match'};closeAll();closeHome();update();fitHits();if(innerWidth<=760)document.body.classList.add('lst'),tog()}}
 else if(b.id==='dadd')dform('add');else if(b.id==='dbulk')dform('bulk');else if(b.id==='dcsv')dform('csv');else if(b.id==='dset')dform('set');else if(b.id==='dundo'){const p=undo.pop();if(p)write(p,'undo').then(()=>desk())}});

/* ---------- wiring ---------- */
function tog(){$('toggle').textContent=document.body.classList.contains('lst')?'Show map':`Show list (${hits.length})`}
function head(){$('pname').textContent=settings.name||prop.name;$('pcity').textContent=prop.city+' · Concept demo';foot()}
function update(){bar();renderList();marks();amen();tray();tog();if(sel){const h=homes.find(x=>x.id===sel);h?drawDetail(h):closeHome()}}
function save(u){saved.has(u)?saved.delete(u):saved.add(u);keep();bar();document.querySelectorAll(`[data-save="${CSS.escape(u)}"]`).forEach(b=>b.setAttribute('aria-pressed',saved.has(u)));lastK=0;place();if(st.savedOnly)update()}
function hidePlan(k){const on=!st.hide.includes(k);st.hide=flip(st.hide,k);if(on&&st.plan===k)st.plan='';const n=homes.filter(h=>h.plan===k).length;if(on&&sel&&homes.find(h=>h.id===sel)?.plan===k)closeHome();update();toast(on?`Plan ${k} hidden${n?`, ${plural(n,'unit')} removed`:''}. Clear it from the filters above to undo.`:`Plan ${k} is back`)}
function comp(u){if(cmp.includes(u))cmp=cmp.filter(x=>x!==u);else if(cmp.length>=4)return toast('Four at a time. Remove one first.');else cmp.push(u);keep();tray();document.querySelectorAll(`[data-cmp="${CSS.escape(u)}"]`).forEach(b=>b.setAttribute('aria-pressed',cmp.includes(u)))}
$('side').addEventListener('click',e=>{const b=e.target.closest('button'),d=b?.dataset||{},c=e.target.closest('.home');
 if(d.desk)return desk();if(d.hide)return hidePlan(d.hide);if(d.save)return save(d.save);if(d.cmp)return comp(d.cmp);if(d.back)return closeHome();if(d.ask)return ask([homes.find(h=>h.id===d.ask)]);
 if(d.win){document.body.classList.remove('lst','det');tog();hidePop();return F3.do('window',d.win)}
 if(d.map){document.body.classList.remove('lst','det');tog();const h=homes.find(x=>x.id===d.map);requestAnimationFrame(()=>{F3?F3.do('unit',h.id):flyTo(h.x,h.y,2.8,innerWidth<=760?.2:.5);if(innerWidth<=760)showStack(h.s,h.id)});return}
 if(d.pet){pets=clamp(pets+ +d.pet,0,4);return cost(homes.find(h=>h.id===sel))}
 if(d.same){st={...Z(),plan:d.same,sort:st.sort,nice:st.nice,hide:st.hide,hideT:st.hideT};closeHome();update();fitHits();return}
 if(d.clear){st={...Z(),sort:st.sort};update();return}
 if(b?.id==='tabh'||b?.id==='tabp'){tab=b.id==='tabp'?'plans':'homes';renderList();return}
 if(c?.dataset.plan){tab='homes';st={...Z(),plan:c.dataset.plan,sort:st.sort,hide:st.hide,hideT:st.hideT};update();fitHits();return}
 if(c)openHome(c.dataset.u)});
$('side').addEventListener('keydown',e=>{if(e.target.matches('.home')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.target.click()}});
const hov=(u,on)=>{if(F3)return F3.do('hover',u,on);const i=where[u]?.s;if(i==null)return;cells[i]?.classList.toggle('hov',on);pinData.forEach((p,j)=>{if(p.h.some(h=>h.id===u))$('pins').children[j]?.classList.toggle('hov',on)})};
$('list').addEventListener('mouseover',e=>{const c=e.target.closest('[data-u]');if(c)hov(c.dataset.u,true)});$('list').addEventListener('mouseout',e=>{const c=e.target.closest('[data-u]');if(c)hov(c.dataset.u,false)});
$('bar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.b!==undefined){st.beds=flip(st.beds,+b.dataset.b);update()}else if(b.dataset.sec)openPanel(b.dataset.sec,b)});
$('chips').addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return;if(d.c)st={...Z(),sort:st.sort};else if(d.n)st.nice=st.nice.filter(x=>x!==d.n);else chipFns[+d.i]?.();update()});
$('sort').onchange=e=>{st.sort=e.target.value;update()};$('veil').onclick=closeAll;$('toggle').onclick=()=>{document.body.classList.toggle('lst');tog()};
$('tray').addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(d?.cc){cmp=[];keep();update()}if(d?.co)compare()});
$('bquiz').onclick=()=>{qz=0;qs={...Z(),hide:st.hide,hideT:st.hideT,beds:[...st.beds],max:st.max,to:st.to,feat:[...st.feat],nice:[...st.nice]};quiz()};
$('bsaved').onclick=()=>compare(homes.filter(h=>saved.has(h.id)),'Saved units');$('bdesk').onclick=desk;
addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('veil').hidden)closeAll();else if(!$('pop').hidden)hidePop();else if(sel)closeHome()}});
const route=()=>{const m=location.hash.match(/^#(?:home|unit)-([\d-]+)$/);if(!m||m[1]===sel)return;if(homes.some(h=>h.id===m[1]))openHome(m[1]);else if(where[m[1]])showStack(where[m[1]].s,m[1],true)};addEventListener('hashchange',route);
addEventListener('claude:export',e=>e.detail.setRows('#list',homes.map(h=>({Unit:h.id,Price:money(h.price),Beds:bedT(h.beds),Baths:h.baths??'',SqFt:h.sf,Plan:h.plan,Finish:h.premier?'Premier':'Classic',Ready:h.date,Building:placeT(h),Floor:h.fl,Faces:h.view,Saved:saved.has(h.id)?'Yes':''}))));
const hot=window.claude?.hot;hot?.snapshot?.(()=>({st,sel,floor,tab}));
async function start(old={}){
 try{const[a,b]=await Promise.all([ROOT+'property.json',F3?.units||'units.json'].map(f=>fetch(f,{cache:'no-cache'}).then(r=>{if(!r.ok)throw f;return r.json()})));prop=a;plans=b.plans;updated=b.updated||'';b.units.forEach(u=>base[u.u]=u)}
 catch(e){$('count').textContent='The listings did not load. Reload the page to try again.';return}
 prop.stacks.forEach((s,i)=>{s.c=cen(s.pts);const mx=Math.max(...s.u.map(u=>u[1]));s.u.forEach(([u,f])=>where[u]={s:i,x:s.c[0],y:s.c[1],fl:f,max:mx,ph:s.ph,b:s.b,d:s.d,view:s.view,k:s.k})});
 st.hide=st.hide.filter(k=>plans[k]);st.hideT=st.hideT.filter(k=>PTYPE[k]);
 if(old.st)st={...Z(),...old.st};floor=old.floor||0;tab=old.tab||'homes';
 rebuild();buildMap();floorsUI();head();if(!rw)fitAll(0);rw=1;update();old.sel?openHome(old.sel):route();
 try{db=window.claude?.use?await window.claude.use('db'):null}catch(e){db=null}
 dbState=db?'on':'off';if(!db){try{const o=JSON.parse(localStorage.getItem('pmf-demo')||'null');if(o){over=o.over||{};settings=o.settings||{};head();rebuild();update()}}catch(e){}return}
 db.collection('units').onSnapshot(s=>{over={};s.docs.forEach(d=>{const v=d.data();if(v&&typeof v==='object')over[d.id]=v});rebuild();update()},()=>{});
 db.doc('settings/main').onSnapshot(s=>{if(s.exists){settings=s.data();head()}},()=>{});
}
if(F3)F3.on={unit:u=>{const h=homes.find(x=>x.id===u);h?openHome(u,false):showStack(where[u].s,u)},place:i=>openPlace(i),none:hidePop,left:()=>{if(sel&&innerWidth<=760)openHome(sel,false)}};
hot?.ready?hot.ready(start):start(hot?.data??{});
}

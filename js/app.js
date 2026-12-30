// ═══════ PawCare AI — app logic (demo: localStorage. Replace with Firebase/Supabase for real users) ═══════
const $ = id => document.getElementById(id);
const store = {
  get(k, f){ try{ return JSON.parse(localStorage.getItem('pawcare_'+k)) ?? f }catch(e){ return f } },
  set(k,v){ localStorage.setItem('pawcare_'+k, JSON.stringify(v)) }
};
let user = store.get('user', null);
let pets = store.get('pets', []);
let selPetId = store.get('selPet', null);
let logs = store.get('logs', []);          // symptom checks
let washes = store.get('washes', []);       // wash logs per pet
let weights = store.get('weights', []);     // {petId, kg, date}
let tasks = store.get('tasks', []);         // {petId,id,label,due,done}
let plan = store.get('plan', null);         // {plan:'pro'|'trial', billing, starts, txn}
let authMode = 'signup', billing = 'monthly';
const TITLES = {dashboard:['Dashboard',"Namaste! Here's how your pet is doing today."],symptoms:['🩺 Symptom Checker','Is it serious or small? Answer in 60 seconds.'],diet:['🥣 Diet & Weight','Ideal weight, calories & a simple meal plan.'],wash:['🫧 Wash & Grooming','Schedule, checklist & bath history.'],care:['⏰ Care Reminders','Daily care, vaccine & health reminders.'],pets:['🐾 My Pets','Add, edit and track every pet you love.'],pricing:['👑 PawCare Pro · ₹99','Unlimited checks, full diet plans & history.']};
const EMOJI = {dog:'🐶',cat:'🐱',bird:'🦜',rabbit:'🐰',other:'🐾'};
const uid = () => Date.now()+''+Math.floor(Math.random()*999);
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._x); t._x=setTimeout(()=>t.classList.remove('show'),3200); }
function scrollToId(id){ document.getElementById(id)?.scrollIntoView({behavior:'smooth'}); }
function fmtDate(d){ if(!d) return '—'; return new Date(d).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}); }
function daysAgo(d){ return Math.max(0, Math.floor((Date.now()-new Date(d))/864e5)); }
function currentPet(){ return pets.find(p=>p.id===selPetId) || pets[0] || null; }
function isPro(){ return plan?.plan==='pro'; }
const FREE_CHECKS = 3;
function freeChecksLeft(){ return Math.max(0, FREE_CHECKS - logs.filter(l=>l.user===user?.email).length); }
function saveAll(){ store.set('user',user);store.set('pets',pets);store.set('selPet',selPetId);store.set('logs',logs);store.set('washes',washes);store.set('weights',weights);store.set('tasks',tasks);store.set('plan',plan); cloudSaveSoon(); }
// ── Cloud sync (Stage 2): localStorage stays as offline cache; Supabase user_data is the synced copy ──
function cloudState(){ return {pets,selPetId,logs,washes,weights,tasks,plan}; }
function applyCloudState(d){ if(!d||typeof d!=='object')return; if(Array.isArray(d.pets))pets=d.pets; if(d.selPetId)selPetId=d.selPetId; if(Array.isArray(d.logs))logs=d.logs; if(Array.isArray(d.washes))washes=d.washes; if(Array.isArray(d.weights))weights=d.weights; if(Array.isArray(d.tasks))tasks=d.tasks; if(d.plan)plan=d.plan; }
let cloudTimer=null;
function cloudSaveSoon(){
  if(!window.PC||!PC.configured||!PC.session||!user||!user.cloud||!user.id) return;
  clearTimeout(cloudTimer);
  cloudTimer=setTimeout(async()=>{ try{ await PC.client.from('user_data').upsert({user_id:user.id,data:cloudState(),updated_at:new Date().toISOString()}); }catch(e){} },600);
}
async function cloudLoadOrMigrate(){
  try{
    const {data} = await PC.client.from('user_data').select('data').eq('user_id',user.id).maybeSingle();
    if(data && data.data && Object.keys(data.data).length){ applyCloudState(data.data); }
    else { await PC.client.from('user_data').upsert({user_id:user.id,data:cloudState(),updated_at:new Date().toISOString()}); }
    const {data:sub} = await PC.client.from('subscriptions').select('*').eq('user_id',user.id).maybeSingle();
    if(sub){
      if(sub.status==='active' && sub.current_period_end && new Date(sub.current_period_end)>new Date()) plan={plan:'pro',billing:sub.billing||'monthly',starts:Date.now(),txn:sub.razorpay_payment_id||''};
      else if(plan && plan.plan==='pro' && sub.status!=='active') plan={plan:'trial',billing:'monthly',starts:Date.now()};
    }
  }catch(e){}
}

// ── Landing mascot ──
const MASCOT_TEXT = {
 dog:['Woof! I\'m happy & healthy today 🐶','Tail wagging = no stress, good mood!'],
 cat:['Meow! I feel great today 🐱','Purring = relaxed & content!']
};
function switchMascot(kind, btn){
 document.querySelectorAll('.ptog').forEach(b=>b.classList.toggle('active', b.dataset.pet===kind));
 $('mascotDog').classList.toggle('hidden', kind!=='dog');
 $('mascotCat').classList.toggle('hidden', kind!=='cat');
 $('speechBubble').innerHTML = MASCOT_TEXT[kind][0]+'<br><small>'+MASCOT_TEXT[kind][1]+'</small>';
 const st=$('petStage'); st.style.background = kind==='dog' ? '#FFEDD5' : '#ECFDF5'; st.style.borderColor = kind==='dog' ? '#FDBA74' : '#6EE7B7';
}

// ── Navigation ──
function goLanding(){ $('app').classList.add('hidden'); $('landing').classList.remove('hidden'); window.scrollTo({top:0,behavior:'smooth'}); }
function openApp(page){
 if(!user){ openAuth(page==='pricing'?'login':'signup'); pendingPage = page||'dashboard'; return; }
 $('landing').classList.add('hidden'); $('app').classList.remove('hidden');
 refreshAll(); if(page) showPage(page); window.scrollTo({top:0});
}
let pendingPage=null;
function showPage(page, btn){
 ['dashboard','symptoms','diet','wash','care','pets','pricing'].forEach(p=>$('page-'+p)?.classList.toggle('hidden', p!==page));
 document.querySelectorAll('#sideNav button, .bottom-nav button').forEach(b=>b.classList.toggle('active', b.dataset.page===page));
 $('pageTitle').textContent = TITLES[page][0]; $('pageSub').textContent = TITLES[page][1];
 toggleSidebar(false); renderPage(page); window.scrollTo({top:0,behavior:'smooth'});
}
function toggleSidebar(open){ $('sidebar').classList.toggle('open',open); $('sidebarOverlay').classList.toggle('show',open); }
function renderPage(page){
 if(page==='dashboard') renderDashboard();
 if(page==='diet') syncDietForm();
 if(page==='wash') renderWash();
 if(page==='care') renderCare();
 if(page==='pets') renderPets();
 if(page==='pricing') renderPricing();
}

// ── Auth (demo) ──
function openAuth(mode){ setAuthMode(mode||'signup'); $('authModal').classList.remove('hidden'); }
function closeModal(id){ $(id).classList.add('hidden'); }
function setAuthMode(m){
 authMode=m;
 $('tabSignup').classList.toggle('active', m==='signup'); $('tabLogin').classList.toggle('active', m==='login');
 $('authTitle').textContent = m==='signup' ? 'Welcome to PawCare AI' : 'Welcome back 👋';
 $('authSub').textContent = m==='signup' ? 'Create your free account — takes 20 seconds.' : 'Login to continue loving your pet.';
 $('nameLabel').style.display = m==='signup'?'block':'none'; $('authName').style.display = m==='signup'?'block':'none';
 $('authBtn').textContent = m==='signup' ? 'Create free account →' : 'Login →';
}
function seedDemoPets(){
 if(pets.length) return;
 const bruno={id:uid(),name:'Bruno',type:'dog',breed:'Labrador',ageY:2,ageM:4,gender:'Male',weight:29,ideal:28,coat:'short'};
 pets=[bruno]; selPetId=bruno.id;
 weights=[{petId:bruno.id,kg:31,date:Date.now()-28*864e5},{petId:bruno.id,kg:30,date:Date.now()-14*864e5},{petId:bruno.id,kg:29,date:Date.now()}];
 washes=[{petId:bruno.id,date:Date.now()-20*864e5,shampoo:'Pet shampoo (normal)'}];
 ensureTasks(bruno);
}
async function finishCloudLogin(name,email,session){
 PC.session=session;
 user={name,email,id:session.user.id,cloud:true};
 if(!plan) plan={plan:'trial',billing:'monthly',starts:Date.now()};
 await cloudLoadOrMigrate();
 seedDemoPets(); saveAll(); closeModal('authModal');
 toast('🎉 Welcome, '+name.split(' ')[0]+'! Your pets are saved in the cloud ☁️');
 $('landing').classList.add('hidden'); $('app').classList.remove('hidden'); refreshAll(); showPage(pendingPage||'dashboard'); pendingPage=null;
}
async function submitAuth(){
 const email=$('authEmail').value.trim(), pass=$('authPass').value;
 if(!email.includes('@')) return toast('⚠️ Please enter a valid email');
 if(pass.length<6) return toast('⚠️ Password needs at least 6 characters');
 let name = $('authName').value.trim() || email.split('@')[0];
 // ── Stage 2: real Supabase auth when configured ──
 if(window.initCloud && window.initCloud()){
   try{
     if(authMode==='signup'){
       const {data,error} = await PC.client.auth.signUp({email,password:pass,options:{data:{display_name:name},emailRedirectTo:location.origin+'/'}});
       if(error) return toast('⚠️ '+error.message);
       if(data.session) return await finishCloudLogin(name,email,data.session);
       toast('📧 Account created! Check your inbox to confirm your email, then login.'); setAuthMode('login'); return;
     }
     const {data,error} = await PC.client.auth.signInWithPassword({email,password:pass});
     if(error) return toast('⚠️ '+error.message);
     const metaName = data.user && data.user.user_metadata && data.user.user_metadata.display_name;
     return await finishCloudLogin(metaName||name,email,data.session);
   }catch(e){ return toast('⚠️ Cloud login failed — check connection and try again'); }
 }
 // ── Fallback: local demo auth (when Supabase not configured yet) ──
 const users = store.get('users',[]);
 if(authMode==='signup'){
   if(users.find(u=>u.email===email)) return toast('⚠️ Account exists — please login');
   users.push({name,email,pass}); store.set('users',users);
 } else {
   const u = users.find(u=>u.email===email);
   if(u && u.pass!==pass) return toast('⚠️ Wrong password for this demo account');
   if(!u) return toast('⚠️ No account found — sign up first, or use Demo login');
   name=u.name;
 }
 user={name,email}; if(!plan) plan={plan:'trial',billing:'monthly',starts:Date.now()};
 seedDemoPets(); saveAll(); closeModal('authModal'); toast('🎉 Welcome, '+name.split(' ')[0]+'! Meet Bruno 🐶');
 $('landing').classList.add('hidden'); $('app').classList.remove('hidden'); refreshAll(); showPage(pendingPage||'dashboard'); pendingPage=null;
}
function demoLogin(){
 user={name:'Priya Sharma',email:'demo@pawcare.in'};
 if(!plan) plan={plan:'trial',billing:'monthly',starts:Date.now()};
 seedDemoPets(); saveAll(); closeModal('authModal'); toast('👀 Logged in as Demo · Bruno is waiting 🐶');
 $('landing').classList.add('hidden'); $('app').classList.remove('hidden'); refreshAll(); showPage(pendingPage||'dashboard'); pendingPage=null;
}
async function logout(){
 try{ if(window.PC && PC.configured && PC.session) await PC.client.auth.signOut(); }catch(e){}
 Object.keys(localStorage).filter(k=>k.startsWith('pawcare_')).forEach(k=>localStorage.removeItem(k));
 location.reload();
}

// ── Pets ──
function idealForBreed(breed,type){
 if(!breed) return '';
 const k=Object.keys(BREED_IDEAL).find(b=>breed.toLowerCase().includes(b.toLowerCase()));
 if(k) return BREED_IDEAL[k];
 return type==='cat'?4.5:(type==='dog'?15:'');
}
function updateBreedHint(){ const b=$('petBreed').value.trim(), t=$('petType').value, id=idealForBreed(b,t); $('breedHint').textContent = id?('💡 Typical healthy weight for this breed: ~'+id+' kg — we will auto-fill it.') : ''; }
$('petBreed')?.addEventListener('input', updateBreedHint);
function savePet(){
 const name=$('petName').value.trim(); const weight=parseFloat($('petWeight').value);
 if(!name) return toast('⚠️ Pet name is required');
 if(!weight||weight<=0) return toast('⚠️ Please enter weight in kg');
 const type=$('petType').value, breed=$('petBreed').value.trim();
 const ideal=parseFloat($('petIdeal').value)||idealForBreed(breed,type)||weight;
 const id=$('petId').value;
 const data={name,type,breed:breed||type,ageY:parseInt($('petAge').value||0),ageM:parseInt($('petAgeM').value||0),gender:$('petGender').value,weight,ideal:parseFloat(ideal),coat:$('petCoat').value||'short'};
 if(id){ const ix=pets.findIndex(p=>p.id===id); if(ix>-1) pets[ix]={...pets[ix],...data}; toast('✅ '+name+' updated'); }
 else{
   if(!isPro() && pets.length>=1 && plan?.plan==='trial') toast('👑 Free trial = 1 pet. Upgrade (₹99) for up to 5 pets — saved anyway in demo.');
   const np={id:uid(),...data}; pets.push(np); selPetId=np.id; ensureTasks(np);
   weights.push({petId:np.id,kg:weight,date:Date.now()}); toast('🎉 '+name+' added! Welcome '+EMOJI[type]);
 }
 saveAll(); resetPetForm(); refreshAll(); renderPets();
}
function editPet(id){ const p=pets.find(x=>x.id===id); if(!p) return;
 $('petId').value=p.id;$('petFormTitle').textContent='✏️ Edit '+p.name;$('petName').value=p.name;$('petType').value=p.type;$('petBreed').value=p.breed;
 $('petAge').value=p.ageY;$('petAgeM').value=p.ageM;$('petGender').value=p.gender;$('petWeight').value=p.weight;$('petIdeal').value=p.ideal;$('petCoat').value=p.coat||'short';
 $('cancelEditBtn').style.display='block'; updateBreedHint(); window.scrollTo({top:0,behavior:'smooth'});
}
function deletePet(id){ if(!confirm('Delete this pet profile? History will remain but pet will be removed.')) return;
 pets=pets.filter(p=>p.id!==id); if(selPetId===id) selPetId=pets[0]?.id||null; saveAll(); refreshAll(); renderPets(); toast('Pet removed'); }
function resetPetForm(){ ['petId','petName','petBreed','petAge','petAgeM','petWeight','petIdeal'].forEach(i=>$(i).value=''); $('petFormTitle').textContent='➕ Add a pet'; $('cancelEditBtn').style.display='none'; updateBreedHint(); }
function onPetChange(){ selPetId=$('petSelector').value; saveAll(); refreshAll(); const pg=document.querySelector('.page:not(.hidden)')?.id.replace('page-',''); if(pg) renderPage(pg); }
function petAgeText(p){ const y=p.ageY||0,m=p.ageM||0; if(y&&m) return y+'y '+m+'m'; if(y) return y+' year'+(y>1?'s':''); if(m) return m+' month'+(m>1?'s':''); return 'Age not set'; }
function renderPets(){
 const wrap=$('allPets');
 if(!pets.length){ wrap.innerHTML='<div class="card empty"><div class="empty-icon">🐾</div><h3>No pets yet</h3><p>Add your first pet using the form.</p></div>'; }
 else wrap.innerHTML = pets.map(p=>`
  <div class="pet-hero ${p.id===selPetId?'sel':''}" style="margin-bottom:12px">
   <div class="pet-avatar">${EMOJI[p.type]||'🐾'}</div>
   <div style="flex:1"><b style="font-size:1.1rem">${esc(p.name)}</b> <span class="pill">${esc(p.breed)}</span><br>
   <small class="muted">${petAgeText(p)} · ${p.gender} · ⚖️ ${p.weight} kg (ideal ~${p.ideal} kg)</small></div>
   <button class="btn btn-ghost" style="padding:6px" onclick="selPetId='${p.id}';saveAll();refreshAll();renderPets()">Select</button>
   <button class="btn btn-ghost" style="padding:6px" onclick="editPet('${p.id}')">✏️</button>
   <button class="btn btn-ghost" style="padding:6px;color:#DC2626" onclick="deletePet('${p.id}')">🗑</button>
  </div>`).join('');
 const pw = currentPet()?.weight||'';
 renderWeightHistory();
}
function esc(s){ return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ── Weight ──
function logWeight(){
 const p=currentPet(); if(!p) return toast('Add a pet first 🐾');
 const kg=parseFloat($('todayWeight').value); if(!kg||kg<=0) return toast('Enter weight in kg');
 weights.push({petId:p.id,kg,date:Date.now()}); p.weight=kg; saveAll(); $('todayWeight').value='';
 toast('⚖️ Weight logged: '+kg+' kg for '+p.name); refreshAll(); renderPets(); renderDashboard();
}
function renderWeightHistory(){
 const p=currentPet(); const list=weights.filter(w=>w.petId===p?.id).sort((a,b)=>b.date-a.date);
 $('weightHistoryList').innerHTML = list.length? list.slice(0,6).map(w=>`<div class="log-row"><span>⚖️</span><b>${w.kg} kg</b><span class="muted" style="margin-left:auto">${fmtDate(w.date)}</span></div>`).join('') : '<p class="muted">No weight logs yet.</p>';
}
function weightStatus(p){
 if(!p?.ideal) return {label:'—',cls:'amber',pct:0};
 const pct=Math.round((p.weight/p.ideal-1)*100);
 if(pct<=-15) return {label:'Underweight',cls:'amber',pct};
 if(pct<=10) return {label:'Healthy ✅',cls:'green',pct};
 if(pct<=25) return {label:'Overweight',cls:'amber',pct};
 return {label:'Obese — vet plan needed',cls:'red',pct};
}
function petWeights(p){ return weights.filter(w=>p&&w.petId===p.id).sort((a,b)=>a.date-b.date); }

// ── Tasks / care ──
function ensureTasks(p){
 const today=new Date().toISOString().slice(0,10);
 const base=[
  '💧 Fresh water & clean bowl','🍽️ Morning meal','🚶 Walk / play (20–30 min)','🍽️ Evening meal',
  '🪮 Brush coat (5 min)','🦷 Check teeth / dental chew','👀 Eyes, ears & paws check'
 ];
 base.forEach(label=>{ if(!tasks.find(t=>t.petId===p.id&&t.label===label)) tasks.push({id:uid(),petId:p.id,label,due:today,done:false}); });
 if(!tasks.find(t=>t.petId===p.id&&t.label.includes('Vaccination'))) tasks.push({id:uid(),petId:p.id,label:'💉 Vaccination — ask vet for next due date',due:'',done:false});
 if(!tasks.find(t=>t.petId===p.id&&t.label.includes('Deworming'))) tasks.push({id:uid(),petId:p.id,label:'💊 Deworming — usually every 3 months (vet decides)',due:'',done:false});
 if(p.type==='dog'||p.type==='cat') if(!tasks.find(t=>t.petId===p.id&&t.label.includes('Flea'))) tasks.push({id:uid(),petId:p.id,label:'🦟 Flea/tick prevention check',due:'',done:false});
}
function todayTasks(p){ const today=new Date().toISOString().slice(0,10); return tasks.filter(t=>t.petId===p?.id && (!t.due||t.due<=today)); }
function toggleTask(id){ const t=tasks.find(x=>x.id===id); if(t){t.done=!t.done;saveAll();renderCare();renderDashboard();} }
function deleteTask(id){ tasks=tasks.filter(t=>t.id!==id); saveAll(); renderCare(); renderDashboard(); }
function addTask(){
 const name=$('newTaskName').value.trim(); if(!name) return toast('Write a reminder name');
 const p=currentPet(); tasks.push({id:uid(),petId:p?.id,label:name,due:$('newTaskDate').value||'',done:false});
 saveAll(); $('newTaskName').value='';$('newTaskDate').value=''; renderCare(); toast('⏰ Reminder added');
}
function renderCare(){
 const p=currentPet(); if(!p){ $('taskList').innerHTML='<p class="muted">Add a pet first.</p>'; return; }
 ensureTasks(p); saveAll();
 const list=todayTasks(p); const done=list.filter(t=>t.done).length;
 const pct=list.length?Math.round(done/list.length*100):0;
 $('careProgress').style.width=pct+'%'; $('careProgressText').textContent=done+'/'+list.length+' done · '+pct+'%';
 $('taskList').innerHTML = list.length? list.map(t=>`<div class="task-row ${t.done?'done':''}"><input type="checkbox" ${t.done?'checked':''} onchange="toggleTask('${t.id}')"><span>${esc(t.label)}</span><button class="del" onclick="deleteTask('${t.id}')">✕</button></div>`).join('') : '<p class="muted">All clear 🎉</p>';
 const upcoming=tasks.filter(t=>t.petId===p.id && t.due && t.due>new Date().toISOString().slice(0,10)).sort((a,b)=>a.due.localeCompare(b.due));
 $('upcomingReminders').innerHTML = upcoming.length? upcoming.map(t=>`<div class="log-row"><span>📅</span><span>${esc(t.label)}</span><b style="margin-left:auto">${fmtDate(t.due)}</b></div>`).join('')
  : '<p class="muted">No upcoming dated reminders. Add vaccination / vet visit dates above.</p>'
   + `<div class="log-row"><span>💉</span><span>Vaccination booster</span><b style="margin-left:auto">Ask your vet</b></div><div class="log-row"><span>💊</span><span>Next deworming</span><b style="margin-left:auto">~every 3 months</b></div>`;
}

// ── Symptoms ──
// ── Custom typed symptoms (not in the preset list) ──
let customSymptoms=[];
function addCustomSymptom(){
 const inp=$('customSymInput'); if(!inp) return;
 const v=inp.value.trim().replace(/\s+/g,' ');
 if(!v) return toast('✍️ Type a symptom first — e.g. head tilt');
 if(customSymptoms.some(c=>c.toLowerCase()===v.toLowerCase())){ inp.value=''; return toast('Already added'); }
 if(customSymptoms.length>=6) return toast('Max 6 custom symptoms — remove one first');
 customSymptoms.push(v); inp.value=''; renderCustomChips(); inp.focus();
}
function removeCustomSymptom(i){ customSymptoms.splice(i,1); renderCustomChips(); }
function renderCustomChips(){
 const box=$('customSymChips'); if(!box) return;
 box.innerHTML=customSymptoms.map((c,i)=>'<span class="custom-chip">'+esc(c)+'<button type="button" onclick="removeCustomSymptom('+i+')" aria-label="Remove symptom">✕</button></span>').join('');
}
// Species-aware possible causes (no more "tooth pain" for a bird)
function causesFor(p,syms,customs){
 const out=[];
 syms.forEach(s=>{
   if(p.type==='bird'){
     const m={not_eating:'Infection, crop/digestive slowdown (crop stasis), beak/mouth/throat irritation, egg-binding (female birds), stress/environment change, or toxic food/seed issue',eye:'Eye infection, injury/scratch, dust/irritation, or a respiratory infection spreading to the eye',cough:'Respiratory infection, dust/smoke irritation, or air-sac mites',breathing:'Respiratory infection or airway obstruction — birds compensate poorly and need urgent care',lethargy:'Infection, pain, egg-binding, toxin/poisoning, or severe stress — birds hide illness until it is advanced',hairfall:'Feather plucking/stress, mites, diet deficiency, or normal moulting',diarrhea:'Infection, diet change, crop/digestive problem, or toxin',behavior:'Pain, stress, environment change, or early infection — birds hide illness, so behaviour change matters',fever_feel:'Likely infection/inflammation — birds often feel cooler than mammals, a warm body/fast breathing is a warning sign'};
     out.push(m[s.id]||s.causes);
   } else if(p.type==='rabbit'){
     const m={not_eating:'Dental pain/overgrown teeth, gut slowdown (stasis), pain, stress, or infection',eye:'Eye infection, injury, blocked tear duct, or tooth-root infection',lethargy:'Pain, gut stasis, infection, or dehydration',breathing:'Respiratory infection, tooth-root pressure, or heat stress',diarrhea:'Diet change, gut imbalance/stasis, infection, or parasites'};
     out.push(m[s.id]||s.causes);
   } else out.push(s.causes);
 });
 if(customs&&customs.length) out.push('Your typed symptom(s) ('+customs.join(', ')+') — assessed specifically by the AI check below');
 return [...new Set(out)];
}
function buildSymptomGrid(){
 $('symptomGrid').innerHTML = SYMPTOMS.map(s=>`<label class="sym-chip"><input type="checkbox" class="sym-check" value="${s.id}"> ${s.label}</label>`).join('');
}
// ── Notes parser (Stage 2 fix): free-text notes are authoritative — detect symptoms + REAL duration from them ──
const WORDNUM={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
function parseSymptomNotes(notes){
 const t=' '+String(notes||'').toLowerCase()+' ';
 const found=new Set(); let durationDays=0;
 const add=(id,cond)=>{ if(cond) found.add(id); };
 const eyeStrong=/\beyes?\b[^.]{0,60}\b(clos(ed|e)|shut|sealed|swollen|swelling|stuck)\b/.test(t)
   || /\b(clos(ed|e)|shut|sealed)\b[^.]{0,40}\beyes?\b/.test(t)
   || /(cannot|can not|can't|cant|unable|not able|isn't able|is not able|won't|wont)\s+(to\s+)?open[^.]{0,30}\beyes?\b/.test(t)
   || (/\beyes?\b/.test(t) && /\b(cannot|can't|unable|not able|isn't able|is not able|won't|wont)\b[^.]{0,60}\bopen\b/.test(t))
   || /\beyes?\b[^.]{0,40}(red|discharge|watery|pus|painful|sore)/.test(t);
 add('eye', /\beyes?\b/.test(t));
 add('breathing', /\b(breath|breathing|wheez|gasp|panting heavily|open.mouth breathing)\b/.test(t));
 add('seizure', /\b(seizure|seizures|convulsion|fits?|collapse|collapsed)\b/.test(t));
 add('blood', /\b(blood|bleeding|bleeds)\b/.test(t));
 add('not_eating', /(not eating|won't eat|wont eat|stopped eating|refusing food|no interest in (food|eating)|hasn't eaten|hasnt eaten|not been eating)/.test(t));
 add('vomiting', /\b(vomit|vomiting|throwing up|threw up)\b/.test(t));
 add('diarrhea', /\b(diarrh(o)?ea|loose motion|watery stool|runny stool)\b/.test(t));
 add('cough', /\b(cough|coughing|sneez|sternut)\b/.test(t));
 add('not_drinking', /(not drinking|refusing water|won't drink|stopped drinking)/.test(t));
 add('limping', /\b(limp|limping|favoring|favouring|favoring a leg)\b/.test(t));
 add('urine', /(not urinating|not peeing|straining to (urinate|pee)|no urine)/.test(t));
 add('itching', /\b(itching|itchy|scratching a lot)\b/.test(t));
 add('hairfall', /\b(hair fall|hairfall|bald|feather loss|losing feathers|plucking)\b/.test(t));
 add('lethargy', /\b(lethargic|fluffed up|puffed up|sitting fluffed|very weak|barely moving|very sleepy)\b/.test(t));
 add('behavior', /\b(hiding|hiding away|not chirping|quieter than usual|behavi(o)?ur change|stopped chirping)\b/.test(t));
 add('swelling', /\b(wound|injury|injured|swollen|swelling|bite)\b/.test(t));
 add('drooling', /\b(drool|drooling|saliva)\b/.test(t));
 add('fever_feel', /\b(fever|hot (ears|nose|body))\b/.test(t));
 const bump=d=>{ if(d>durationDays) durationDays=d; };
 let m; const reNum=/(\d+)\s*(days?|weeks?|months?)/g;
 while((m=reNum.exec(t))){ let n=+m[1]; if(m[2].indexOf('week')===0)n*=7; if(m[2].indexOf('month')===0)n*=30; bump(n); }
 const reWord=/\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+(days?|weeks?)\b/g;
 while((m=reWord.exec(t))){ let n=WORDNUM[m[1]]; if(m[2].indexOf('week')===0)n*=7; bump(n); }
 if(/more than (a|one) week|over a week/.test(t)) bump(8);
 else if(/\ba week\b|\bone week\b/.test(t)) bump(7);
 if(/\b(few|several) days\b/.test(t)) bump(3);
 if(/more than (a |one )?month/.test(t)) bump(30);
 if(/\byesterday\b|\blast night\b/.test(t)) bump(1);
 return {found:[...found],durationDays,eyeStrong};
}
// ── Gemini enrichment (Stage 2): adds AI guidance under the rule-based result; rule level always wins ──
function enrichSymptomAI(p,syms,level,since,appetite,energy,notes,durationDays,detected,customSymptoms){
 if(!window.PC||!PC.configured||!PC.session||!user||!user.cloud) return;
 const card=$('symResult');
 const box=document.createElement('div'); box.className='disclaimer'; box.style.marginTop='12px';
 box.innerHTML='🤖 <b>PawCare AI</b> is reviewing this case…';
 // Place INSIDE the result card, just above the disclaimer — rule flow reads: actions → causes → AI → disclaimer
 const disc=card?card.querySelector('.disclaimer'):null;
 if(card&&disc){ disc.before(box); } else { $('symptomResult').appendChild(box); }
 const showUnavailable=(reason)=>{ box.innerHTML='🤖 <b>PawCare AI</b> unavailable ('+esc(reason||'network')+') — the safety result above is complete.'; };
 (async()=>{
   try{
     const token=await window.pcToken(); if(!token){ showUnavailable('no_session'); return; }
     const r=await fetch('/api/symptom-ai',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({petName:p.name,petType:p.type,petBreed:p.breed,symptoms:syms.map(s=>s.label),since,appetite,energy,notes,ruleLevel:level,durationDays:durationDays||0,detectedFromNotes:detected||[],customSymptoms:customSymptoms||[]})});
     const d=await r.json().catch(()=>({}));
     if(!r.ok||d.fallback||!d.ai){ showUnavailable(d.reason||('http_'+r.status)); return; }
     const ai=d.ai;
     // Merge levels: AI can escalate, never de-escalate below the safety floor
     const RANK={LOW:0,MEDIUM:1,HIGH:2,URGENT:3};
     let merged=level;
     if(ai.levelSuggestion&&RANK[ai.levelSuggestion]>RANK[merged]) merged=ai.levelSuggestion;
     if(merged!==level&&card){
       card.classList.remove('low','medium','high','urgent'); card.classList.add(merged.toLowerCase());
       const pill=card.querySelector('.pill');
       if(pill){ pill.textContent=pill.textContent.replace(/^(LOW|MEDIUM|HIGH|URGENT)/,merged); pill.className='pill '+(merged==='LOW'?'green':merged==='URGENT'?'red':'amber'); }
       const h=card.querySelector('h3');
       if(h) h.textContent=merged==='URGENT'?'🚨 URGENT — Visit a vet / emergency today':(p.type==='bird'?'⚠️ HIGH — Avian vet visit today':'⚠️ HIGH — Vet visit recommended today');
       const spans=card.querySelectorAll('.risk-meter span');
       const meterCls=merged==='LOW'?'on-low':merged==='MEDIUM'?'on-med':merged==='HIGH'?'on-high':'on-urgent';
       const meterOn=RANK[merged]+1;
       spans.forEach((s,i)=>{ s.className=i<meterOn?meterCls:''; });
     }
     box.innerHTML='<b>🤖 PawCare AI</b>'+(merged!==level?' ⬆️ <b>AI escalated this alert to '+merged+'</b> (safety level was '+level+')':'')
       +(ai.detectedSymptoms&&ai.detectedSymptoms.length?'<br><small>Detected from your notes: '+esc(ai.detectedSymptoms.join(', '))+(ai.durationDays?' · ~'+ai.durationDays+' day(s)':'')+'</small>':'')
       +'<br>'+esc(ai.summary)
       +(ai.actions&&ai.actions.length?'<ul>'+ai.actions.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul>':'')
       +(ai.causes&&ai.causes.length?'<b>Possible causes (AI):</b> '+esc(ai.causes.join('; '))+'<br>':'')
       +(ai.watchFor&&ai.watchFor.length?'<b>Watch for:</b> '+esc(ai.watchFor.join('; '))+'<br>':'')
       +'<small>AI guidance only — not a diagnosis. Final level is the higher of the safety rules and the AI assessment.</small>';
   }catch(e){ showUnavailable('network_error'); }
 })();
}
function runSymptomCheck(){
 const p=currentPet();
 if(!p) return toast('🐾 Add a pet first (My Pets)');
 const notes=$('symNotes').value.trim();
 const parsed=parseSymptomNotes(notes);
 // Custom typed symptoms: parse them too (keywords can map to known/red-flag symptoms)
 const customParsed=parseSymptomNotes(customSymptoms.join('. '));
 parsed.found=[...new Set([...parsed.found,...customParsed.found])];
 parsed.durationDays=Math.max(parsed.durationDays||0, customParsed.durationDays||0);
 parsed.eyeStrong=parsed.eyeStrong||customParsed.eyeStrong;
 let checked=[...document.querySelectorAll('.sym-check:checked')].map(c=>c.value);
 const detected=parsed.found.filter(id=>!checked.includes(id));
 // Auto-tick symptoms detected in the notes/custom text so the UI reflects what was used
 detected.forEach(id=>{ const el=document.querySelector('.sym-check[value="'+id+'"]'); if(el) el.checked=true; });
 checked=[...new Set([...checked,...parsed.found])];
 if(!checked.length && !customSymptoms.length) return toast('⚠️ Tick a symptom, type a custom symptom, or describe it in the notes');
 if(!isPro() && freeChecksLeft()<=0){ toast('👑 Free trial checks over — upgrade for ₹99/month unlimited'); showPage('pricing'); return; }
 const syms=SYMPTOMS.filter(s=>checked.includes(s.id));
 let score=syms.reduce((a,s)=>a+s.pts,0);
 // Unmapped custom symptoms still count (2 pts each, cap 4) — Gemini can escalate further
 const customUnmatched=customSymptoms.filter(c=>parseSymptomNotes(c).found.length===0);
 score+=Math.min(4, customUnmatched.length*2);
 const since=$('symSince').value, appetite=$('symAppetite').value, energy=$('symEnergy').value;
 // Effective duration: the longer of the dropdown and what the notes actually say (notes win)
 const dropdownDays = since==='week'?7 : since==='2days'?3 : since==='1day'?1 : 0;
 const durationDays = Math.max(dropdownDays, parsed.durationDays||0);
 const effectiveSince = parsed.durationDays ? (durationDays+' day(s) — from your notes') : since;
 if(durationDays>=5) score+=3; else if(durationDays>=3) score+=2; else if(durationDays>=2) score+=1;
 if(appetite==='none') score+=2; else if(appetite==='less') score+=1;
 if(energy==='verylow') score+=3; else if(energy==='low') score+=1;
 const red=syms.filter(s=>s.red);
 const hasEye=checked.includes('eye');
 const smallPrey=['bird','rabbit','other'].includes(p.type);
 // Species-aware escalation floors: prey animals hide illness; a stuck-closed eye is never "watch 24h"
 let floor=null, escalation='';
 if(smallPrey && hasEye && durationDays>=3){ floor='HIGH'; escalation='An eye problem in a bird/small pet lasting '+durationDays+' day(s) needs a vet today — birds hide illness and can decline fast, so do not watch-and-wait.'; }
 else if(smallPrey && parsed.eyeStrong && durationDays>=2){ floor='HIGH'; escalation='Birds/small pets hide illness and can decline quickly — an eye closed/cannot open for '+durationDays+' day(s) needs a vet today, not home monitoring.'; }
 else if(parsed.eyeStrong && durationDays>=4){ floor='HIGH'; escalation='An eye that has stayed closed/cannot open for '+durationDays+' day(s) is a prompt vet problem, not a watch-and-wait problem.'; }
 else if(smallPrey && checked.includes('not_eating') && durationDays>=1){ floor='HIGH'; escalation='A bird/small pet that is not eating can deteriorate within hours — vet today.'; }
 else if(smallPrey && customSymptoms.length && durationDays>=2){ floor='HIGH'; escalation='A typed/new symptom ('+customSymptoms.join(', ')+') lasting '+durationDays+' day(s) in a bird/small pet needs a vet today — these pets hide illness.'; }
 else if(smallPrey && checked.includes('lethargy') && (durationDays>=2 || hasEye)){ floor='HIGH'; escalation='Lethargy/hiding in a bird or small pet lasting 2+ days (or with an eye problem) needs a vet today.'; }
 let level,cls,title,verdict,actions;
 if(red.length || score>=10){ level='URGENT';cls='urgent';title='🚨 URGENT — Visit a vet / emergency today';
   verdict='One or more red-flag symptoms were selected. Do not wait and watch at home.';
   actions=['Take '+p.name+' to a vet or animal hospital today — call ahead if possible.','Keep '+p.name+' calm, warm and rested.','Do not force food, exercise or home medicines.','Carry vaccination card + note when symptoms started.'];
 } else if(score>=6){ level='HIGH';cls='high';title=p.type==='bird'?'⚠️ HIGH — Avian vet visit today':'⚠️ HIGH — Vet visit recommended today';
   verdict='This combination can become serious quickly, especially if it has lasted more than a day.';
   actions=['Book a vet visit today / within 24 hours.','Offer small sips of water often; light, easy food only if '+p.name+' wants it.','Keep a symptom diary (time, vomiting/stool, eating).','Watch breathing, energy and water intake closely.'];
 } else if(score>=3){ level='MEDIUM';cls='medium';title='🟠 MEDIUM — Monitor closely for 24 hours';
   verdict='Possibly a small problem, but it needs watching. Home care + vet if no improvement in 24 hours.';
   actions=['Rest, fresh water, light/small meals. Separate from other pets if vomiting/diarrhea.','Re-check after 6–12 hours. Note appetite, energy, stool/vomit.','See a vet if: no eating >24 hrs, vomiting/diarrhea continues, or '+p.name+' becomes weaker.','Avoid new treats/medicines unless vet advised.'];
 } else { level='LOW';cls='low';title='🟢 LOW — Probably a small problem';
   verdict='Symptoms look mild right now. Gentle home care and observation is usually enough.';
   actions=['Keep routine: water, light food, rest and a short gentle walk/play.','Observe for 24 hours — log any change in eating, energy or stool.','If symptoms increase or last beyond 1–2 days, do a fresh check / visit vet.'];
 }
 // Apply escalation floor
 const RANK={LOW:0,MEDIUM:1,HIGH:2,URGENT:3};
 if(floor && RANK[floor]>RANK[level]){ level=floor; cls=floor==='URGENT'?'urgent':'high'; title=p.type==='bird'?'⚠️ HIGH — Avian vet visit today':'⚠️ HIGH — Vet visit recommended today'; verdict=escalation; }
 // Symptom / species-specific actions
 if(hasEye){
   const eyeActions=[
     '👁️ Do NOT force the eye open, rub it, or put home drops/tea/creams in it.',
     p.type==='bird' ? ('Keep '+p.name+' warm, quiet and in dim light. For travel use a dark, ventilated carrier/box lined with tissue — this calms birds.') : ('Keep '+p.name+' calm and handle the eye as little as possible.'),
     'Tell the vet the eye has been closed/swollen for about '+Math.max(durationDays,1)+' day(s), and mention any discharge, swelling or possible injury.',
     'Watch eating, energy and '+(p.type==='bird'?'droppings/chirping':'toilet habits')+' — report any worsening to the vet.'
   ];
   actions=[...eyeActions, ...actions.filter(a=>!/Book a vet|Take .*vet|home medicines/i.test(a))];
 }
 if(p.type==='bird'){
   actions=actions.map(a=>a.replace(/stool\/vomit/gi,'eating, droppings and chirping').replace(/vomiting\/diarrhea/gi,'not eating or abnormal droppings').replace(/stool/gi,'droppings'));
   actions.unshift('🐦 Birds hide illness and can decline fast — if '+p.name+' gets weaker, fluffed-up, stops eating/chirping, or breathing changes, go to an avian vet immediately. Do not wait out a 24h watch period.');
 } else if(p.type==='rabbit'){
   actions.unshift('🐰 Rabbits hide illness and stop eating can become an emergency within hours — if '+p.name+' is not eating or is hiding/fluffed, see a rabbit-savvy vet today.');
 }
 // De-conflict: HIGH/URGENT must never also say "re-check in 6-12h / watch 24h"
 if(level==='HIGH'||level==='URGENT'){
   actions=actions.filter(a=>!/re-check after 6|watch-and-wait|watch 24|monitor closely/i.test(a));
 }
 const meterCls = level==='LOW'?'on-low':level==='MEDIUM'?'on-med':level==='HIGH'?'on-high':'on-urgent';
 const meterOn = level==='LOW'?1:level==='MEDIUM'?2:level==='HIGH'?3:4;
 logs.unshift({id:uid(),petId:p.id,petName:p.name,syms:checked,score,level,date:Date.now(),notes,user:user?.email,durationDays,detected,customSymptoms:[...customSymptoms]});
 saveAll();
 $('symptomResult').innerHTML=`
 <div class="result-card ${cls}" id="symResult">
   <span class="pill ${cls==='low'?'green':cls==='urgent'?'red':'amber'}">${level} ALERT · Score ${score}</span>
   <h3 style="font-size:1.4rem;margin:10px 0 6px">${title}</h3><p><b>${verdict}</b></p>
   <div class="risk-meter">${[1,2,3,4].map(i=>`<span class="${i<=meterOn?meterCls:''}"></span>`).join('')}</div>
   <div style="display:flex;justify-content:space-between;font-size:.72rem;font-weight:900;color:var(--muted)"><span>LOW — home care</span><span>MEDIUM</span><span>HIGH</span><span>URGENT — vet now</span></div>
   <h4 style="margin:16px 0 6px">What to do now for ${esc(p.name)}:</h4><ul>${actions.map(a=>`<li>${a}</li>`).join('')}</ul>
   <h4 style="margin:12px 0 6px">Possible causes (general info only):</h4>
   <ul>${causesFor(p,syms,customSymptoms).map(c=>`<li>${esc(c)}</li>`).join('')}</ul>
   <p class="muted">Symptoms logged: ${syms.map(s=>s.label).join(', ')}${customSymptoms.length?' · ✍️ Custom: '+customSymptoms.map(esc).join(', '):''} · Since: ${effectiveSince} · Appetite: ${appetite} · Energy: ${energy}</p>
   ${detected.length?'<div class="warn-box">🔎 From your notes we auto-added: <b>'+detected.map(id=>{const s=SYMPTOMS.find(x=>x.id===id); return s?s.label:id;}).join(', ')+'</b>'+(parsed.durationDays?' · duration ~'+parsed.durationDays+' day(s)':'')+'. If that is wrong, untick the symptom and run the check again.</div>':''}
   ${escalation&&floor?'<div class="warn-box" style="background:#FFF7ED;border-color:#FB923C">⬆️ <b>Escalated to '+floor+':</b> '+esc(escalation)+'</div>':''}
   ${red.length?'<div class="warn-box" style="background:#FEE2E2;border-color:#FCA5A5">🚨 <b>Red flag:</b> '+red.map(s=>s.label).join(', ')+' — treat as urgent even if score looks low.</div>':''}
   <div class="disclaimer">⚠️ PawCare AI gives guidance, <b>not a diagnosis</b> and cannot replace a vet. If you are worried, trust your instinct and visit a vet. In emergency (collapse, seizure, severe bleeding, breathing trouble) go immediately.</div>
   <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"><button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save report</button><button class="btn btn-outline" onclick="showPage('care')">⏰ Add follow-up reminder</button></div>
 </div>`;
 $('symResult').scrollIntoView({behavior:'smooth',block:'start'});
 toast(level==='LOW'?'🟢 Low alert — home care & watch':level==='URGENT'?'🚨 Urgent — vet today!':'🟠 '+level+' alert — '+p.name);
 enrichSymptomAI(p,syms,level,effectiveSince,appetite,energy,notes,durationDays,detected,customSymptoms);
 renderDashboard();
}

// ── Diet ──
function syncDietForm(){
 const p=currentPet();
 if(p){ $('dietWeight').value=p.weight||''; $('dietIdeal').value=p.ideal||''; }
 renderQuickBreeds();
}
function renderQuickBreeds(){
 const p=currentPet(); const list=Object.entries(BREED_IDEAL).slice(0,10);
 $('quickBreeds').innerHTML='<small class="muted" style="align-self:center">Quick ideal:</small>'+list.map(([b,v])=>`<button type="button" onclick="$('dietIdeal').value=${v};toast('Ideal set: ${b} ~${v} kg')">${b} ${v}kg</button>`).join('');
}
function runDietCheck(){
 const p=currentPet(); const w=parseFloat($('dietWeight').value), ideal=parseFloat($('dietIdeal').value);
 if(!w) return toast('⚠️ Enter current weight');
 const goal=$('dietGoal').value, age=$('dietAge').value, act=$('dietActivity').value, pref=$('dietPref').value;
 const targetKg = ideal||w;
 const pct = ideal? Math.round((w/ideal-1)*100):0;
 let status,cls,advice;
 if(!ideal){ status='Ideal weight unknown';cls='amber';advice='Add breed ideal weight (or ask your vet) for a precise status. Plan below uses current weight.'; }
 else if(pct<=-15){status='Underweight';cls='amber';advice='Increase calories slowly (+10–15%), add a healthy evening snack, and check with a vet if weight keeps falling.';}
 else if(pct<=10){status='Healthy weight ✅';cls='green';advice='Great! Maintain this routine. Weigh every 2 weeks.';}
 else if(pct<=25){status='Overweight';cls='amber';advice='Reduce calories by ~15%, measure food (no free-feeding), cut treats, add 10 min extra walk/play daily.';}
 else {status='Obese — needs vet-guided plan';cls='red';advice='Do not crash-diet. Vet should rule out thyroid/medical causes and set a safe loss plan (~1–2% body weight/week max).';}
 // Calories: MER ≈ 70 × kg^0.75 × factor
 const factor = age==='puppy'?2.0 : age==='senior'?1.3 : act==='high'?1.8 : act==='low'?1.4 : 1.6;
 let kcal = Math.round(70*Math.pow(targetKg,0.75)*factor);
 if(goal==='lose') kcal=Math.round(kcal*0.85);
 if(goal==='gain') kcal=Math.round(kcal*1.15);
 const cups = Math.max(0.3, kcal/350).toFixed(1); // ~350 kcal per cup dry food approx
 const grams = Math.round(kcal/3.6); // ~3.6 kcal/g dry food approx
 const isCat = p?.type==='cat';
 const meals = age==='puppy'?4:2;
 const protein = pref==='veg' ? 'Paneer/curd (small qty), cooked dal, veggies, vet-approved veg food — watch protein needs, ask vet for veg-only long term' :
   isCat ? 'Chicken/fish/egg (cooked, boneless), wet+dry cat food per pack' : 'Cooked chicken/egg/fish, curd, rice/roti in moderation, veggies';
 const barPct = ideal? Math.min(100, Math.round(w/ideal*100)) : 50;
 const idealPos = ideal? Math.min(96, Math.round(100/Math.max(w,ideal)* (ideal/Math.max(w,ideal)) * (w/ideal) *50)) : 50;
 $('dietResult').innerHTML=`
 <div class="card" style="border:2px solid ${cls==='green'?'#86EFAC':cls==='red'?'#FCA5A5':'#FCD34D'}">
  <span class="pill ${cls}">${status}</span>
  <h3 style="margin-top:10px">${esc(p?.name||'Your pet')} — ${w} kg ${ideal?'(ideal ~'+ideal+' kg, '+(pct>0?'+':'')+pct+'%)':''}</h3>
  <p>${advice}</p>
  <div class="weight-bar"><div class="weight-fill" style="width:${barPct}%"></div>${ideal?`<div class="weight-ideal" style="left:${Math.min(94,Math.round(ideal/w*100))}%"></div>`:''}</div>
  <small class="muted">Orange line = ideal weight · Fill = current vs ideal</small>
  <div class="rules" style="margin-top:14px">
    <div>🔥 Daily calories<br><b style="font-size:1.3rem">${kcal} kcal</b></div>
    <div>🥣 Dry food approx<br><b style="font-size:1.3rem">${grams} g/day</b> <small>(~${cups} cups)</small></div>
    <div>🍗 Best protein<br><b>${protein}</b></div>
    <div>🎯 Goal<br><b>${goal==='lose'?'Lose slowly & safely':goal==='gain'?'Gain healthy weight':'Maintain'}</b></div>
  </div>
  <h4 style="margin:16px 0 6px">Daily meal timetable (${meals} meals)</h4>
  <table class="meal-table"><tr><th>Time</th><th>What</th><th>How much</th></tr>
  ${age==='puppy'
    ?`<tr><td>8:00 AM</td><td>Breakfast</td><td>¼ of daily food</td></tr><tr><td>1:00 PM</td><td>Lunch</td><td>¼</td></tr><tr><td>5:00 PM</td><td>Snack meal</td><td>¼</td></tr><tr><td>8:30 PM</td><td>Dinner</td><td>¼</td></tr>`
    :`<tr><td>8:00 AM</td><td>Breakfast</td><td>½ of daily food (${Math.round(grams/2)}g if dry)</td></tr><tr><td>1:00 PM</td><td>Walk / play + water</td><td>—</td></tr><tr><td>7:00 PM</td><td>Dinner</td><td>½ of daily food</td></tr>`}
  <tr><td>Anytime</td><td>Fresh water</td><td>Always available, change daily</td></tr></table>
  <div class="warn-box">⚠️ Dry-food grams vary by brand — always cross-check your pack's feeding table. sudden diet changes cause stomach upset: switch food gradually over 5–7 days.</div>
  <button class="btn btn-primary btn-block" onclick="saveDietToPet(${w},${ideal||w})">💾 Save this weight to ${esc(p?.name||'pet')} profile</button>
 </div>`;
 toast('🥣 Diet plan ready — '+status);
}
function saveDietToPet(w,ideal){ const p=currentPet(); if(!p) return; p.weight=w; if(ideal) p.ideal=ideal; weights.push({petId:p.id,kg:w,date:Date.now()}); saveAll(); refreshAll(); toast('✅ Saved to '+p.name+' profile'); }

// ── Wash ──
function washKey(p){ return p?.type==='cat'?'cat':p?.type==='bird'?'bird':p?.type==='rabbit'?'rabbit':(p?.coat||'short'); }
function renderWash(){
 const p=currentPet();
 if(!p){ $('washSchedule').innerHTML='<p class="muted">Add a pet first</p>'; return; }
 const key=$('washCoat').value||washKey(p); $('washCoat').value = WASH_FREQ[key]?key:'short';
 const freq=WASH_FREQ[key];
 const mine=washes.filter(x=>x.petId===p.id).sort((a,b)=>b.date-a.date);
 const last=mine[0]?.date ? new Date(mine[0].date) : ($('washLast').value?new Date($('washLast').value):null);
 const lastDate = $('washLast').value ? new Date($('washLast').value) : (mine[0]?new Date(mine[0].date):new Date());
 const next=new Date(lastDate.getTime()+freq.days*864e5);
 const daysLeft=Math.ceil((next-Date.now())/864e5);
 $('washSchedule').innerHTML=`
  <div style="text-align:center;padding:10px 0">
   <div style="font-size:2.6rem">${EMOJI[p.type]}</div>
   <b style="font-size:1.15rem">${esc(p.name)}</b><br>
   <span class="pill ${daysLeft<0?'red':daysLeft<=3?'amber':'green'}">${freq.days>=999?'No routine baths':daysLeft<0?'⚠️ Bath overdue by '+Math.abs(daysLeft)+'d':daysLeft===0?'Due today!':'Next wash in '+daysLeft+' days'}</span>
   <p style="margin-top:10px"><b>${freq.label}</b></p><p class="muted">${freq.tip}</p>
   <p class="muted">Last wash: <b>${fmtDate(lastDate)}</b> · Next: <b>${freq.days>=999?'—':fmtDate(next)}</b></p>
  </div>`;
 $('washHistory').innerHTML = mine.length? mine.slice(0,6).map(x=>`<div class="log-row"><span>🫧</span><b>${fmtDate(x.date)}</b><span class="muted" style="margin-left:auto">${esc(x.shampoo||'Pet shampoo')}</span></div>`).join('') : '<p class="muted">No washes logged yet. Log your first bath →</p>';
 const mw=$('miniWash'); if(mw) mw.textContent = freq.days>=999?'Avoid full baths':daysLeft<0?Math.abs(daysLeft)+'d overdue':daysLeft===0?'Due today':'In '+daysLeft+' days';
}
function logWash(){
 const p=currentPet(); if(!p) return toast('Add a pet first');
 washes.push({petId:p.id,date:Date.now(),shampoo:$('washShampoo').value});
 saveAll(); renderWash(); renderDashboard(); toast('🫧 Wash logged for '+p.name+' — next reminder updated!');
}

// ── Dashboard ──
function renderDashboard(){
 const p=currentPet();
 renderPricing(); // keep sidebar Free-Trial counter in sync after symptom checks
 $('dashPetCards').innerHTML = pets.length? pets.map(x=>{
   const ws=weightStatus(x); const myLogs=logs.filter(l=>l.petId===x.id);
   const lastLog=myLogs[0];
   return `<div class="pet-hero ${x.id===selPetId?'sel':''}" onclick="selPetId='${x.id}';saveAll();refreshAll();renderDashboard()">
    <div class="pet-avatar">${EMOJI[x.type]}</div>
    <div style="flex:1"><b style="font-size:1.15rem">${esc(x.name)}</b> <span class="pill ${ws.cls}">${ws.label}</span><br>
    <small class="muted">${esc(x.breed)} · ${petAgeText(x)} · ⚖️ ${x.weight}kg / ideal ${x.ideal}kg</small><br>
    <small>${lastLog?'🩺 Last check: <b>'+lastLog.level+'</b> · '+fmtDate(lastLog.date):'🩺 No symptom checks yet'}</small></div></div>`;
 }).join('') : `<div class="card empty" style="grid-column:1/-1"><div class="empty-icon">🐾</div><h3>No pet added yet</h3><p>Go to My Pets and add your first pet.</p><button class="btn btn-primary" onclick="showPage('pets')">Add my pet →</button></div>`;
 // weight chart
 const ws=petWeights(p);
 if(ws.length){
   const max=Math.max(...ws.map(w=>w.kg))*1.15;
   $('weightChart').innerHTML=`<div class="chart-bars">${ws.slice(-6).map(w=>`<div class="bar" style="height:${Math.max(12, w.kg/max*100)}%"><span>${w.kg}kg</span></div>`).join('')}</div><small class="muted">${fmtDate(ws[0].date)} → ${fmtDate(ws[ws.length-1].date)} · Ideal ~${p.ideal}kg</small>`;
   const st=weightStatus(p);
   $('weightSummary').innerHTML=`${esc(p.name)} is <b>${st.label}</b> (${st.pct>0?'+':''}${st.pct}% vs ideal). ${st.pct>10?'Open Diet to reduce slowly.':st.pct<-15?'Open Diet to gain healthily.':'Keep it up! 🎉'}`;
 } else { $('weightChart').innerHTML='<p class="muted">Log weight from My Pets to see progress graph.</p>'; $('weightSummary').textContent=''; }
 // tasks
 if(p){ ensureTasks(p); const list=todayTasks(p).slice(0,5); const done=todayTasks(p).filter(t=>t.done).length;
   $('dashTasks').innerHTML=list.length?list.map(t=>`<div class="task-row ${t.done?'done':''}"><input type="checkbox" ${t.done?'checked':''} onchange="toggleTask('${t.id}')">${esc(t.label)}</div>`).join('')+`<p class="muted">${done} done today</p>`:'<p class="muted">No tasks</p>';
 } else $('dashTasks').innerHTML='<p class="muted">Add a pet first</p>';
 // logs
 const my=logs.slice(0,5);
 $('dashLogs').innerHTML = my.length? my.map(l=>`<div class="log-row"><span class="pill ${l.level==='LOW'?'green':l.level==='URGENT'?'red':l.level==='HIGH'?'amber':'amber'}">${l.level}</span><span><b>${esc(l.petName)}</b> · ${fmtDate(l.date)}<br><small class="muted">${l.syms.length} symptoms · score ${l.score}</small></span></div>`).join('') : '<p class="muted">No checks yet — try Symptom Checker 🩺</p>';
 // wash
 if(p){ renderWashMini(p); }
}
function renderWashMini(p){
 const freq=WASH_FREQ[washKey(p)]||WASH_FREQ.short;
 const mine=washes.filter(x=>x.petId===p.id).sort((a,b)=>b.date-a.date);
 const last=mine[0]?new Date(mine[0].date):new Date();
 const next=new Date(last.getTime()+freq.days*864e5); const dl=Math.ceil((next-Date.now())/864e5);
 $('dashWash').innerHTML=`<div class="log-row"><span style="font-size:1.6rem">🫧</span><span><b>${esc(p.name)}</b> · ${freq.label}<br><small class="muted">Last: ${fmtDate(last)} · Next: ${freq.days>=999?'—':fmtDate(next)}</small></span><span class="pill ${dl<0?'red':dl<=3?'amber':'green'}" style="margin-left:auto">${freq.days>=999?'No bath':dl<0?Math.abs(dl)+'d overdue':dl===0?'Due today':'in '+dl+'d'}</span></div>
 <div class="warn-box" style="margin-top:10px">💡 ${freq.tip}</div>`;
}

// ── Pricing / payment (demo) ──
function setBilling(b){ billing=b;
 $('togMonthly').classList.toggle('active',b==='monthly'); $('togYearly').classList.toggle('active',b==='yearly');
 $('payBtn').textContent = b==='monthly'?'Pay ₹99 & Activate Pro 👑':'Pay ₹999 & Activate Pro (1 year) 👑';
 renderPricing();
}
function renderPricing(){
 const pro=isPro();
 $('currentPlanPill').textContent = pro?('👑 PRO ACTIVE · '+billing.toUpperCase()):'Free Trial · '+freeChecksLeft()+' symptom checks left';
 $('currentPlanPill').className='pill '+(pro?'green':'');
 $('planHeading').textContent = pro?'You are on PawCare Pro 🎉':'Upgrade to PawCare Pro — ₹99/month';
 $('payBtn').style.display = pro?'none':'inline-flex';
 $('payBtn').textContent = billing==='monthly'?'Pay ₹99 & Activate Pro 👑':'Pay ₹999 & Activate Pro (1 year) 👑';
 $('planFeatures').innerHTML = ['✅ Unlimited symptom checks','✅ Up to 5 pets','✅ Full diet & meal plans','✅ Wash schedules + history','✅ Unlimited reminders','✅ Weight history graphs'].map(f=>`<div>${f}</div>`).join('');
 // sidebar plan
 $('sidePlan').innerHTML = pro? '👑 <b>PawCare Pro</b><br><small>'+(plan.billing==='yearly'?'Yearly ₹999':'Monthly ₹99')+' · Active ✓</small>' : '🎁 Free Trial<br><small>'+freeChecksLeft()+' checks left · <a href="#" onclick="showPage(\'pricing\');return false" style="color:#9A3412;text-decoration:underline">Upgrade ₹99 →</a></small><br>';
 $('userChip').innerHTML = user? `<b>👋 ${esc(user.name)}</b><br><small>${esc(user.email)} ${pro?'· 👑 Pro':''}</small>` : '';
}
async function payNow(){
 const amt = billing==='monthly'?99:999;
 // ── Stage 2: real Razorpay checkout for cloud (Supabase) users ──
 if(window.PC && PC.configured && PC.session && user && user.cloud){
   const btn=$('payBtn'); const oldText=btn.textContent; btn.disabled=true; btn.textContent='Processing…';
   try{
     const token=await window.pcToken();
     if(!token) throw new Error('Session expired — please logout and login again');
     const r=await fetch('/api/razorpay-order',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({billing,token})});
     const d=await r.json().catch(()=>({}));
     if(!r.ok) throw new Error(d.error||'Could not start payment. Check that /api functions are deployed with Vercel env vars.');
     if(!window.Razorpay) throw new Error('Razorpay checkout failed to load — check your connection');
     const rzp=new Razorpay({
       key:d.key_id, amount:d.amount, currency:d.currency||'INR', order_id:d.order_id,
       name:'PawCare AI', description:billing==='yearly'?'Pro Yearly · ₹999':'Pro Monthly · ₹99',
       prefill:{name:user.name||'',email:user.email||''}, theme:{color:'#0F766E'},
       handler: async function(resp){
         try{
           const vr=await fetch('/api/razorpay-verify',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(await window.pcToken())},body:JSON.stringify({razorpay_order_id:resp.razorpay_order_id,razorpay_payment_id:resp.razorpay_payment_id,razorpay_signature:resp.razorpay_signature})});
           const vd=await vr.json().catch(()=>({}));
           if(!vr.ok||!vd.success) throw new Error(vd.error||'Payment verification failed');
           plan={plan:'pro',billing,starts:Date.now(),txn:resp.razorpay_payment_id}; saveAll();
           $('paySuccessText').textContent='Welcome to PawCare Pro 👑 — '+(billing==='monthly'?'₹99/month':'₹999/year')+' activated!';
           $('invoiceBox').innerHTML=`<b>Invoice</b><br>Plan: PawCare Pro (${billing})<br>Amount: ₹${amt}<br>Payment ID: ${esc(resp.razorpay_payment_id)}<br>Date: ${fmtDate(Date.now())}<br>Email: ${esc(user.email||'—')}<br><small>Valid ${billing==='yearly'?'365':'30'} days from payment. Keep your Payment ID for support.</small>`;
           $('payModal').classList.remove('hidden'); renderPricing(); toast('👑 Pro activated! Unlimited checks unlocked');
         }catch(e){ toast('⚠️ '+e.message+' — if money was deducted, Pro activates automatically via webhook within a few minutes'); }
       },
       modal:{ondismiss:function(){ toast('Payment cancelled — you were not charged if UPI payment was not completed'); }}
     });
     rzp.open();
   }catch(e){ toast('⚠️ '+e.message); }
   finally{ btn.disabled=false; btn.textContent=oldText; renderPricing(); }
   return;
 }
 // ── Demo checkout (local/demo-login users, or before Supabase is configured) ──
 const txn='TXN'+Math.floor(100000+Math.random()*900000);
 plan={plan:'pro',billing,starts:Date.now(),txn};
 saveAll();
 $('paySuccessText').textContent='Welcome to PawCare Pro 👑 — '+(billing==='monthly'?'₹99/month':'₹999/year')+' activated!';
 $('invoiceBox').innerHTML=`<b>Invoice (demo)</b><br>Plan: PawCare Pro (${billing})<br>Amount: ₹${amt}<br>Transaction: ${txn}<br>Date: ${fmtDate(Date.now())}<br>Email: ${esc(user?.email||'—')}<br><small>Demo payment — login with a cloud account for real Razorpay checkout.</small>`;
 $('payModal').classList.remove('hidden'); renderPricing(); toast('👑 Pro activated! Unlimited checks unlocked');
}
// ── Refresh ──
function refreshAll(){
 $('petSelector').innerHTML = pets.length? pets.map(p=>`<option value="${p.id}" ${p.id===selPetId?'selected':''}>${EMOJI[p.type]} ${esc(p.name)}</option>`).join('') : '<option value="">No pets</option>';
 renderPricing(); syncDietForm();
 const mw=$('miniWeight'); const p=currentPet(); if(mw&&p) mw.textContent=p.weight+' kg · ideal '+p.ideal+' kg';
}
// init
buildSymptomGrid();
(function init(){
 if(user){ seedDemoPets(); }
 const today=new Date().toISOString().slice(0,10);
 const wl=$('washLast'); if(wl) wl.value=today;
 if(store.get('user',null)){ user=store.get('user',null); }
 if(window.initCloud) window.initCloud();
 refreshAll();
 // Restore a Supabase session (Stage 2) and load cloud data if present
 (async function restoreCloudSession(){
   try{
     if(!window.PC||!PC.configured) return;
     const {data}=await PC.client.auth.getSession();
     if(!data||!data.session) return;
     PC.session=data.session;
     const u=data.session.user;
     user={name:(u.user_metadata&&u.user_metadata.display_name)||u.email.split('@')[0],email:u.email,id:u.id,cloud:true};
     await cloudLoadOrMigrate();
     saveAll(); refreshAll();
     if(!$('app').classList.contains('hidden')) renderDashboard();
   }catch(e){}
 })();
})();
document.addEventListener('click',e=>{ if(e.target.id==='authModal') closeModal('authModal'); });

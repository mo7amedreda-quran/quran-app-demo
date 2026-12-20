'use strict';
const $ = (s, r=document) => r.querySelector(s);
const el = (t, cls, html) => { const e=document.createElement(t); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e; };
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const main = $('#main');

const state = { quran:null, hadith:null, meta:null, hadithMap:null, expl:{}, route:'', hadithLimit:30, hadithCat:null, hadithQuery:'' };

/* ---------- normalization for search ---------- */
const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
function norm(s){
  return String(s||'')
    .replace(TASHKEEL,'')
    .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/ؤ/g,'و').replace(/ئ/g,'ي')
    .replace(/[^\p{L}\p{N} ]/gu,' ')
    .replace(/\s+/g,' ')
    .trim();
}

/* ---------- data loading ---------- */
async function getJSON(url, onProgress){
  const r = await fetch(url, {cache:'force-cache'});
  if(!r.ok) throw new Error(url+' '+r.status);
  if(!r.body || !onProgress) return r.json();
  const total = +r.headers.get('content-length')||0;
  const reader = r.body.getReader(); let got=0; const chunks=[];
  while(true){ const {done,value}=await reader.read(); if(done)break; chunks.push(value); got+=value.length; if(total) onProgress(Math.min(99, Math.round(got/total*100))); }
  const buf = new Uint8Array(got); let off=0; for(const c of chunks){ buf.set(c,off); off+=c.length; }
  return JSON.parse(new TextDecoder('utf-8').decode(buf));
}
function loading(msg, pct){
  main.innerHTML = `<div class="loader"><span class="spin"></span>${esc(msg)}</div>` + (pct!=null?`<div class="progress"><i style="width:${pct}%"></i></div>`:'');
}
async function ensureQuran(onProg){
  if(state.quran) return state.quran;
  state.quran = await getJSON('data/quran.json', onProg);
  return state.quran;
}
async function ensureHadith(onProg){
  if(state.hadith) return state.hadith;
  state.hadith = await getJSON('data/hadith.json', onProg);
  state.hadithMap = new Map(state.hadith.hadith.map(h=>[String(h.id), h]));
  return state.hadith;
}
async function ensureExpl(id){
  const list = state.hadith.hadith;
  const idx = list.findIndex(h=>String(h.id)===String(id));
  if(idx<0) return '';
  const chunk = Math.min(15, Math.floor(idx*16/list.length));
  if(!state.expl[chunk]){
    const data = await getJSON(`data/expl/${chunk}.json`);
    Object.assign(state.expl, data);
  }
  return state.expl[String(id)] || '';
}

/* ---------- theme ---------- */
const savedTheme = localStorage.getItem('theme');
if(savedTheme) document.documentElement.dataset.theme = savedTheme;
$('#themeBtn').onclick = ()=>{
  const d = document.documentElement.dataset.theme==='dark'?'light':'dark';
  document.documentElement.dataset.theme = d; localStorage.setItem('theme', d);
  $('#themeBtn').textContent = d==='dark'?'☀':'☾';
};
$('#themeBtn').textContent = document.documentElement.dataset.theme==='dark'?'☀':'☾';

/* ---------- last read ---------- */
const getLast = ()=>JSON.parse(localStorage.getItem('lastRead')||'null');
function setLast(s,a,name){ localStorage.setItem('lastRead', JSON.stringify({s,a,name})); }

/* ---------- views ---------- */
function go(hash){ if(location.hash===hash) render(); else location.hash=hash; }

async function viewHome(){
  loading('جاري تحميل نص القرآن…');
  await ensureQuran(p=>loading('جاري تحميل نص القرآن…', p));
  main.innerHTML = `
    <div class="card">
      <div class="cont">
        <div>
          <div style="font-size:13px;color:var(--muted)">أهلاً بك</div>
          <div style="font-size:19px;font-weight:700">اقرأ وابحث في القرآن والأحاديث</div>
        </div>
        <div style="font-size:30px;color:var(--gold)">۞</div>
      </div>
      <div class="progress"><i id="homeBar" style="width:0"></i></div>
    </div>
    <div class="stats">
      <div class="stat"><b id="stAyahs">…</b><span>آية</span></div>
      <div class="stat"><b id="stHadith">…</b><span>حديث</span></div>
      <div class="stat"><b>114</b><span>سورة</span></div>
    </div>
    <div id="contCard"></div>
    <div class="section-title"><h2>السور</h2><a href="#/quran">الكل</a></div>
    <div class="list surahs" id="homeSurahs"></div>
    <div class="section-title"><h2>أحاديث مختارة</h2><a href="#/hadith">الكل</a></div>
    <div class="list" id="homeHadith"><div class="loader"><span class="spin"></span>جاري التحميل…</div></div>
    <p class="note" style="margin-top:18px">المصادر: نص القرآن من Tanzil.net (رخصة CC BY 3.0)، والأحاديث من موسوعة الأحاديث المترجمة HadeethEnc.com — بدون أي تعديل على النصوص.</p>
  `;
  const l = getLast();
  if(l){
    $('#contCard').innerHTML = `<div class="card" style="margin-top:10px"><div class="cont"><div><div class="muted">متابعة القراءة</div><div style="font-weight:700">سورة ${esc(l.name)} — الآية ${l.a}</div></div><button class="btn" onclick="location.hash='#/surah/${l.s}?a=${l.a}'">افتح</button></div></div>`;
  }
  try{
    $('#stAyahs').textContent = state.quran.surahs.reduce((n,s)=>n+s.ayahs.length,0);
    $('#homeSurahs').innerHTML = state.quran.surahs.slice(0,6).map(surahCard).join('');
  }catch(e){ $('#homeSurahs').innerHTML = '<div class="empty">تعذّر تحميل البيانات</div>'; }
  fetch('data/meta.json').then(r=>r.json()).then(m=>{ const s=$('#stHadith'); if(s) s.textContent = m.hadith; }).catch(()=>{});
  $('#homeHadith').innerHTML = `<a class="card" href="#/hadith" style="display:flex;align-items:center;justify-content:space-between">
      <div><div style="font-weight:700">موسوعة الأحاديث</div><div class="muted">ابحث في ٣٥٨٢ حديثًا مع الحكم والشرح والمرجع</div></div>
      <span style="color:var(--primary);font-weight:700">افتح ›</span></a>`;
}

function surahCard(s){
  return `<a class="surah" href="#/surah/${s.n}"><div class="num">${s.n}</div><div class="nm"><b>${esc(s.name)}</b><span>${esc(s.type)} · ${s.count} آية</span></div><div class="cnt">›</div></a>`;
}
function hadithCard(h){
  const tags = [];
  if(h.g) tags.push(`<span class="tag g">${esc(h.g)}</span>`);
  if(h.a) tags.push(`<span class="tag">${esc(h.a)}</span>`);
  return `<div class="hadith" onclick="location.hash='#/hadith/${h.id}'">
    <h3>${esc(h.title||h.t).slice(0,110)}</h3>
    <p>${esc(h.t).slice(0,160)}</p>
    <div class="tags">${tags.join('')}</div>
  </div>`;
}

async function viewQuran(){
  loading('جاري تحميل السور…');
  await ensureQuran(p=>loading('جاري تحميل السور…', p));
  main.innerHTML = `
    <div class="section-title"><h2>سور القرآن الكريم</h2><span class="muted">114 سورة</span></div>
    <div class="searchbar" style="margin:0 0 12px;background:var(--card);border:1px solid var(--line)">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="surahFilter" placeholder="ابحث باسم السورة أو رقمها" autocomplete="off">
    </div>
    <div class="list surahs" id="surahsAll">${state.quran.surahs.map(surahCard).join('')}</div>`;
  $('#surahFilter').oninput = e=>{
    const q = norm(e.target.value);
    const rows = state.quran.surahs.filter(s=>!q || norm(s.name).includes(q) || norm(s.ename).includes(q) || String(s.n)===q);
    $('#surahsAll').innerHTML = rows.length? rows.map(surahCard).join('') : '<div class="empty">لا توجد سورة بهذا الاسم</div>';
  };
}

async function viewSurah(n, anchor){
  loading('جاري تحميل السورة…');
  await ensureQuran(p=>loading('جاري تحميل السورة…', p));
  const s = state.quran.surahs[n-1];
  if(!s){ main.innerHTML='<div class="empty">السورة غير موجودة</div>'; return; }
  setLast(s.n, anchor||1, s.name);
  const showBasmala = s.n!==1 && s.n!==9;
  main.innerHTML = `
    <div class="crumb"><button onclick="location.hash='#/quran'">‹ السور</button><span>سورة ${esc(s.name)}</span></div>
    <div class="card" style="text-align:center;margin-bottom:12px">
      <div style="font-size:22px;font-weight:700">سورة ${esc(s.name)}</div>
      <div class="muted">${esc(s.type)} · ${s.count} آية · ترتيب النزول ${s.n}</div>
    </div>
    ${showBasmala?'<div class="basmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>':''}
    <div class="card" id="ayahs">${s.ayahs.map(a=>`
      <div class="ayah" id="a${a.n}">
        <div class="ayah-top"><div class="ayah-no">${a.n}</div></div>
        <div class="ayah-txt">${esc(a.t)}</div>
        <div class="ayah-actions">
          <button class="mini" onclick="copyAyah(${s.n},${a.n})">نسخ</button>
          <button class="mini" onclick="shareAyah(${s.n},${a.n})">مشاركة</button>
        </div>
      </div>`).join('')}</div>
    <div class="cont" style="margin-top:14px">
      ${s.n>1?`<button class="btn ghost" onclick="location.hash='#/surah/${s.n-1}'">‹ السابقة</button>`:'<span></span>'}
      ${s.n<114?`<button class="btn" onclick="location.hash='#/surah/${s.n+1}'">التالية ›</button>`:'<span></span>'}
    </div>`;
  if(anchor) setTimeout(()=>{ const t=$('#a'+anchor); if(t) t.scrollIntoView({block:'center'}); },60);
  window.__surah = s;
}
window.copyAyah = (sn,an)=>{ const s=state.quran.surahs[sn-1]; const a=s.ayahs.find(x=>x.n===an); const txt=`${a.t}\n\n[سورة ${s.name} — الآية ${an}]`; navigator.clipboard?.writeText(txt); toast('تم النسخ'); };
window.shareAyah = (sn,an)=>{ const s=state.quran.surahs[sn-1]; const a=s.ayahs.find(x=>x.n===an); const txt=`${a.t}\n\n[سورة ${s.name} — الآية ${an}]`; if(navigator.share) navigator.share({text:txt}).catch(()=>{}); else { navigator.clipboard?.writeText(txt); toast('تم النسخ للمشاركة'); } };

function toast(msg){
  const t = el('div','', esc(msg));
  t.style.cssText='position:fixed;bottom:88px;left:50%;transform:translateX(-50%);background:var(--primary);color:#fff;padding:8px 16px;border-radius:12px;font-size:13px;z-index:99;box-shadow:var(--shadow)';
  document.body.appendChild(t); setTimeout(()=>t.remove(), 1600);
}

async function viewSearch(q){
  q = (q||'').trim();
  main.innerHTML = `<div class="section-title"><h2>البحث</h2></div>
    <div class="card"><div class="muted" style="margin-bottom:6px">اكتب كلمة أو جزء من آية أو حديث</div>
    <input id="sq" class="mini" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--line);background:transparent;font:inherit" value="${esc(q)}" placeholder="مثال: الصبر، إنما الأعمال، آية الكرسي">
    <div class="chips" style="margin-top:10px">
      <button class="chip on" data-scope="all">الكل</button>
      <button class="chip" data-scope="quran">القرآن</button>
      <button class="chip" data-scope="hadith">الأحاديث</button>
    </div></div>
    <div id="sres" style="margin-top:14px"></div>`;
  let scope='all';
  const doSearch = async ()=>{
    const term = $('#sq').value.trim();
    if(term.length<2){ $('#sres').innerHTML='<div class="empty">اكتب حرفين على الأقل</div>'; return; }
    $('#sres').innerHTML='<div class="loader"><span class="spin"></span>جاري البحث…</div>';
    const nq = norm(term);
    let out='';
    if(scope!=='hadith'){
      await ensureQuran();
      const hits=[];
      for(const s of state.quran.surahs){
        for(const a of s.ayahs){ if(norm(a.t).includes(nq)){ hits.push({s,a}); if(hits.length>=60) break; } }
        if(hits.length>=60) break;
      }
      out += `<div class="section-title"><h2>القرآن</h2><span class="muted">${hits.length} نتيجة</span></div>`;
      out += hits.length? hits.map(h=>`<a class="result" href="#/surah/${h.s.n}?a=${h.a.n}"><div class="src">سورة ${esc(h.s.name)} — الآية ${h.a.n}</div><div class="tx">${hl(h.a.t, nq)}</div></a>`).join('') : '<div class="empty">لا نتائج في القرآن</div>';
    }
    if(scope!=='quran'){
      await ensureHadith();
      const hits = state.hadith.hadith.filter(h=>norm(h.t).includes(nq)||norm(h.title).includes(nq)).slice(0,60);
      out += `<div class="section-title"><h2>الأحاديث</h2><span class="muted">${hits.length} نتيجة</span></div>`;
      out += hits.length? hits.map(h=>`<a class="result" href="#/hadith/${h.id}"><div class="src">${esc(h.g||'')} ${h.a?'· '+esc(h.a):''}</div><div class="tx hadith-tx">${hl(h.t, nq)}</div></a>`).join('') : '<div class="empty">لا نتائج في الأحاديث</div>';
    }
    $('#sres').innerHTML = out;
  };
  document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{ scope=b.dataset.scope; document.querySelectorAll('[data-scope]').forEach(x=>x.classList.toggle('on', x===b)); doSearch(); });
  $('#sq').oninput = ()=>{ clearTimeout(window.__st); window.__st=setTimeout(doSearch,350); };
  doSearch();
}
function hl(text, nq){
  // highlight on normalized match is complex; simple approach: mark whole words matching
  const words = norm(text).split(' ');
  const target = nq.split(' ').filter(Boolean);
  if(!target.length) return esc(text);
  const raw = text.split(/\s+/);
  return raw.map(w=> norm(w).includes(target[0]) ? `<mark>${esc(w)}</mark>` : esc(w)).join(' ');
}

async function viewHadith(){
  loading('جاري تحميل الأحاديث…');
  await ensureHadith(p=>loading('جاري تحميل الأحاديث…', p));
  const cats = state.hadith.categories.filter(c=>!c.parent).slice(0,24);
  main.innerHTML = `
    <div class="section-title"><h2>الأحاديث</h2><span class="muted">${state.hadith.hadith.length} حديث</span></div>
    <div class="searchbar" style="margin:0 0 10px;background:var(--card);border:1px solid var(--line)">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="hq" placeholder="ابحث في نص الأحاديث" autocomplete="off">
    </div>
    <div class="chips" id="hcats"><button class="chip on" data-cat="">الكل</button>${cats.map(c=>`<button class="chip" data-cat="${c.id}">${esc(c.title)}</button>`).join('')}</div>
    <div class="list" id="hlist" style="margin-top:12px"></div>
    <div style="text-align:center;margin-top:14px"><button class="btn ghost" id="more">المزيد</button></div>`;
  const renderList = ()=>{
    const q = norm(state.hadithQuery);
    let rows = state.hadith.hadith;
    if(state.hadithCat) rows = rows.filter(h=>(h.c||[]).includes(+state.hadithCat));
    if(q) rows = rows.filter(h=>norm(h.t).includes(q)||norm(h.title).includes(q));
    const slice = rows.slice(0, state.hadithLimit);
    $('#hlist').innerHTML = slice.length? slice.map(hadithCard).join('') : '<div class="empty">لا نتائج</div>';
    $('#more').style.display = rows.length>slice.length?'inline-block':'none';
    $('#more').onclick = ()=>{ state.hadithLimit+=30; renderList(); };
  };
  $('#hq').oninput = e=>{ state.hadithQuery=e.target.value; state.hadithLimit=30; renderList(); };
  document.querySelectorAll('#hcats .chip').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('#hcats .chip').forEach(x=>x.classList.toggle('on',x===b));
    state.hadithCat = b.dataset.cat || null; state.hadithLimit=30; renderList();
  });
  renderList();
}

async function viewHadithDetail(id){
  loading('جاري تحميل الحديث…');
  await ensureHadith(p=>loading('جاري تحميل الحديث…', p));
  const h = state.hadithMap.get(String(id));
  if(!h){ main.innerHTML='<div class="empty">الحديث غير موجود</div>'; return; }
  const cats = (h.c||[]).map(cid=>state.hadith.categories.find(c=>c.id===cid)).filter(Boolean).map(c=>c.title);
  main.innerHTML = `
    <div class="crumb"><button onclick="location.hash='#/hadith'">‹ الأحاديث</button><span>حديث</span></div>
    <div class="card">
      <h2 class="hd-title">${esc(h.title||'')}</h2>
      <div class="tags">${h.g?`<span class="tag g">${esc(h.g)}</span>`:''}${h.a?`<span class="tag">${esc(h.a)}</span>`:''}${cats.slice(0,2).map(c=>`<span class="tag">${esc(c)}</span>`).join('')}</div>
      <div class="hd-body" style="margin-top:12px">${esc(h.t)}</div>
      <div class="block"><h4>المرجع</h4><p style="white-space:pre-line">${esc(h.r)}</p></div>
      <div class="block" id="explBox"><h4>الشرح</h4><div class="loader"><span class="spin"></span>جاري تحميل الشرح…</div></div>
    </div>
    <div class="cont" style="margin-top:12px"><button class="btn ghost" id="copyH">نسخ الحديث</button></div>`;
  const cb = document.getElementById('copyH');
  if(cb) cb.onclick = ()=>{ const txt = h.t + '\n\n[' + (h.g||'') + (h.a? ' — '+h.a : '') + ']'; navigator.clipboard?.writeText(txt); toast('تم النسخ'); };
  try{
    const e = await ensureExpl(h.id);
    $('#explBox').innerHTML = `<h4>الشرح</h4><p style="white-space:pre-line">${esc(e||'لا يوجد شرح متاح لهذا الحديث.')}</p>`;
  }catch(err){ $('#explBox').innerHTML = '<h4>الشرح</h4><p class="muted">تعذّر تحميل الشرح</p>'; }
}

function viewMore(){
  main.innerHTML = `
    <div class="section-title"><h2>المزيد</h2></div>
    <div class="card">
      <div class="cont"><div><b>الوضع الليلي</b><div class="muted">تبديل بين الفاتح والداكن</div></div><button class="btn ghost" onclick="document.getElementById('themeBtn').click()">تبديل</button></div>
    </div>
    <div class="card" style="margin-top:10px">
      <h4 style="margin:0 0 8px;color:var(--gold)">المصادر والتراخيص</h4>
      <p class="note">• نص القرآن الكريم (رواية حفص عن عاصم) من <b>Tanzil.net</b> — رخصة CC BY 3.0، ويُستخدم كما هو دون تعديل.<br>
      • الأحاديث وشرحها من <b>موسوعة الأحاديث النبوية المترجمة (HadeethEnc.com)</b> — الإصدار 1.8.0، مع الحكم والعزو والمرجع.<br>
      • البيانات محفوظة داخل التطبيق نفسه، والبحث يعمل محليًا بدون إنترنت.</p>
    </div>
    <div class="card" style="margin-top:10px">
      <h4 style="margin:0 0 8px;color:var(--gold)">عن التطبيق</h4>
      <p class="note">تطبيق لقراءة القرآن والبحث فيه، والاطلاع على الأحاديث النبوية مع أحكامها وشروحها ومراجعها. لا يعرض نصًا دينيًا مولّدًا أو معدّلًا، وكل نص يُعرض بمرجعه.</p>
    </div>
    <p class="note" style="text-align:center;margin-top:16px">الإصدار 2.0 — بيانات: <span id="metaLine">…</span></p>`;
  fetch('data/meta.json').then(r=>r.json()).then(m=>{
    $('#metaLine').textContent = `${m.ayahs} آية · ${m.hadith} حديث · ${m.surahs} سورة`;
  }).catch(()=>{});
}

/* ---------- router ---------- */
async function render(){
  const hash = location.hash || '#/';
  state.route = hash;
  const [path, qs] = hash.replace(/^#/,'').split('?');
  const parts = path.split('/').filter(Boolean);
  document.querySelectorAll('#tabbar button').forEach(b=>{
    const r = b.dataset.route;
    const on = (r==='#/'&&parts.length===0) || (r!=='#/'&&('#'+path).startsWith(r));
    b.classList.toggle('on', on);
  });
  window.scrollTo({top:0});
  try{
    if(parts.length===0) return viewHome();
    if(parts[0]==='quran') return viewQuran();
    if(parts[0]==='surah'){ const a = new URLSearchParams(qs||'').get('a'); return viewSurah(+parts[1], a?+a:0); }
    if(parts[0]==='search') return viewSearch(new URLSearchParams(qs||'').get('q')||'');
    if(parts[0]==='hadith' && parts[1]) return viewHadithDetail(parts[1]);
    if(parts[0]==='hadith') return viewHadith();
    if(parts[0]==='more') return viewMore();
    return viewHome();
  }catch(e){
    main.innerHTML = `<div class="empty">حدث خطأ في التحميل.<br><button class="btn ghost" onclick="location.reload()">إعادة المحاولة</button></div>`;
    console.error(e);
  }
}
document.querySelectorAll('#tabbar button').forEach(b=> b.onclick = ()=> go(b.dataset.route));
$('#topSearch').onsubmit = e=>{ e.preventDefault(); const v=$('#q').value.trim(); if(v) location.hash = '#/search?q='+encodeURIComponent(v); };
window.addEventListener('hashchange', render);
render();

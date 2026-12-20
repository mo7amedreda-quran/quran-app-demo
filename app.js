'use strict';
/* الواجهة — عميل البيانات والبحث: js/quran-static.js (quran-static v5) */
const $ = (s, r=document) => r.querySelector(s);
const el = (t, cls, html) => { const e=document.createElement(t); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e; };
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const main = $('#main');
const norm = (s) => QuranStatic.normalize(s);
const TASH = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
function strictNorm(s){
  return String(s||'').replace(TASH,'').replace(/\u0671/g,'ا').replace(/ى/g,'ي')
    .replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
}

/* تحميل JSON مع إعادة محاولة — مفيش كاش للفشل */
const jsonCache = new Map();
async function loadJsonRetry(rel){
  if(jsonCache.has(rel)) return jsonCache.get(rel);
  const p = (async ()=>{
    let lastErr;
    for(let i=0;i<3;i++){
      try{
        const r = await fetch('data/' + rel, { cache: 'no-store' });
        if(r.ok) return await r.json();
        lastErr = new Error(rel + ' ' + r.status);
      }catch(e){ lastErr = e; }
      await new Promise(res=>setTimeout(res, 200*(i+1)));
    }
    throw lastErr;
  })();
  jsonCache.set(rel, p);
  p.catch(()=>jsonCache.delete(rel));
  return p;
}
const client = QuranStatic.createClient({ baseUrl: 'data/', loadJson: loadJsonRetry });
const state = { manifest:null, surahs:null, config:null, lessons:null, route:'', chunkMap:null, catMap:null, reciters:null, hadithPages:null };

async function getJSON(rel){
  return loadJsonRetry(rel);
}

/* ---------- theme ---------- */
const savedTheme = localStorage.getItem('theme');
if(savedTheme) document.documentElement.dataset.theme = savedTheme;
const themeBtn = $('#themeBtn');
if(themeBtn){
  themeBtn.textContent = document.documentElement.dataset.theme==='dark'?'☀':'☾';
  themeBtn.onclick = ()=>{
    const d = document.documentElement.dataset.theme==='dark'?'light':'dark';
    document.documentElement.dataset.theme = d; localStorage.setItem('theme', d);
    themeBtn.textContent = d==='dark'?'☀':'☾';
  };
}

/* ---------- audio (mp3quran.net direct files) ---------- */
async function ensureReciters(){
  if(!state.reciters) state.reciters = await getJSON('audio/reciters.json');
  return state.reciters;
}
function detectReciter(nq){
  if(!state.reciters) return null;
  let best = null;
  for(const rec of state.reciters.reciters){
    for(const a of (rec.aliases||[])){
      const na = strictNorm(a);
      if(na && nq.includes(na) && (!best || na.length > best.len)) best = { rec, len: na.length };
    }
  }
  return best ? best.rec : null;
}
function recHasSurah(rec, sid){
  if(!rec) return false;
  if(!rec.surah_list) return true;
  return rec.surah_list.split(',').indexOf(String(sid)) >= 0;
}
const UNAVAIL_NOTE = 'التلاوة دي مش متاحة للقارئ ده — اختار قارئ تاني من القائمة.';
const audioUrl = (rec, surahId) => rec.server + String(surahId).padStart(3,'0') + '.mp3';
function playerCard(surah, rec){
  return `<div class="card" style="margin-bottom:12px">
    <div class="cont"><div><b>تلاوة سورة ${esc(surah.name_ar)}</b><div class="muted">${esc(rec.name)} · ${esc(rec.rewaya)}</div></div>
    <div style="display:flex;gap:8px"><button class="btn" onclick="startSurahAudio(${surah.id}, '${esc(surah.name_ar)}', '${esc(rec.id)}')">▶ تشغيل</button>
    <button class="btn ghost" onclick="downloadSurah(${surah.id}, '${esc(surah.name_ar)}', '${esc(rec.id)}')">تحميل</button></div></div>
  </div>`;
}

/* مشغل عام مستمر: الصوت بيكمل لما تتنقل بين الصفحات */
function ensureGlobalAudio(){
  let a = document.getElementById('globalAudio');
  if(!a){
    a = document.createElement('audio');
    a.id = 'globalAudio';
    a.preload = 'none';
    document.body.appendChild(a);
  }
  let bar = document.getElementById('miniPlayer');
  if(!bar){
    bar = document.createElement('div');
    bar.id = 'miniPlayer';
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(64px + env(safe-area-inset-bottom));z-index:45;display:none;align-items:center;gap:10px;padding:8px 12px;background:var(--card);border-top:1px solid var(--line);box-shadow:0 -6px 18px -12px rgba(0,0,0,.5)';
    bar.innerHTML = '<button class="mini" id="miniToggle" style="min-width:46px">⏸</button><div style="flex:1;min-width:0"><div id="miniTitle" style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><div id="miniSub" class="muted" style="font-size:11px"></div></div><button class="mini" id="miniClose">✕</button>';
    document.body.appendChild(bar);
    bar.querySelector('#miniToggle').onclick = ()=>{
      const au = document.getElementById('globalAudio');
      if(!au) return;
      if(au.paused) au.play().catch(()=>{}); else au.pause();
    };
    bar.querySelector('#miniClose').onclick = ()=>{
      const au = document.getElementById('globalAudio');
      if(au){ au.pause(); au.removeAttribute('src'); au.load(); }
      bar.style.display = 'none';
    };
  }
  return a;
}
window.startSurahAudio = async (surahId, nameAr, recId)=>{
  const recs = await ensureReciters();
  const rec = recs.reciters.find(r=>r.id===(recId||localStorage.getItem('reciter'))) || recs.reciters.find(r=>r.id===recs.default);
  if(rec && !recHasSurah(rec, surahId)){ toast(UNAVAIL_NOTE); return; }
  if(rec) localStorage.setItem('reciter', rec.id);
  const ay = document.getElementById('ayahAudio'); if(ay) ay.pause();
  const a = ensureGlobalAudio();
  const bar = document.getElementById('miniPlayer');
  const url = audioUrl(rec, surahId);
  a.src = url;
  document.getElementById('miniTitle').textContent = 'سورة ' + nameAr;
  document.getElementById('miniSub').textContent = rec.name;
  bar.style.display = 'flex';
  a.play().catch(()=>{});
};
window.__playNow = ()=>{
  const a = document.getElementById('globalAudio');
  if(!a || !a.src) return;
  if(a.paused) a.play().catch(()=>{}); else a.pause();
};
document.addEventListener('play', (e)=>{
  const a = document.getElementById('globalAudio');
  const bar = document.getElementById('miniPlayer');
  if(e.target && e.target.id==='globalAudio' && bar){
    bar.style.display = 'flex';
    const t = bar.querySelector('#miniToggle'); if(t) t.textContent = '⏸';
  }
}, true);
document.addEventListener('pause', (e)=>{
  const bar = document.getElementById('miniPlayer');
  if(e.target && e.target.id==='globalAudio' && bar){
    const t = bar.querySelector('#miniToggle'); if(t) t.textContent = '▶';
  }
}, true);
window.__playNow = ()=>{
  const a = document.getElementById('player'); if(!a) return;
  if(a.paused) a.play().catch(()=>{}); else a.pause();
  const b = document.getElementById('playBtn'); if(b) b.textContent = a.paused ? '▶ تشغيل' : '⏸ إيقاف';
};
window.playAyah = (sn, an)=>{
  const mainP = document.getElementById('globalAudio'); if(mainP) mainP.pause();
  const old = document.getElementById('ayahAudio'); if(old) old.pause();
  const rec = window.__curRec;
  if(!rec || !rec.everyayah){ toast('التلاوة آية بآية مش متاحة للقاريء ده'); return; }
  let el = document.getElementById('ayahAudio');
  if(!el){ el = document.createElement('audio'); el.id='ayahAudio'; el.style.display='none'; document.body.appendChild(el); }
  el.src = rec.everyayah + String(sn).padStart(3,'0') + String(an).padStart(3,'0') + '.mp3';
  el.play().catch(()=>{});
};

/* ---------- last read ---------- */
const getLast = ()=>JSON.parse(localStorage.getItem('lastRead')||'null');
const setLast = (s,a,name)=>localStorage.setItem('lastRead', JSON.stringify({s,a,name}));

function toast(msg){
  const t = el('div','', esc(msg));
  t.style.cssText='position:fixed;bottom:88px;left:50%;transform:translateX(-50%);background:var(--primary);color:#fff;padding:8px 16px;border-radius:12px;font-size:13px;z-index:99;box-shadow:var(--shadow)';
  document.body.appendChild(t); setTimeout(()=>t.remove(), 1700);
}
function loading(msg){ main.innerHTML = `<div class="loader"><span class="spin"></span>${esc(msg)}</div>`; }

/* ---------- shared data ---------- */
async function ensureManifest(){ if(!state.manifest) state.manifest = await getJSON('manifest.json'); return state.manifest; }
async function ensureSurahs(){ if(!state.surahs) state.surahs = await client.getSurahs(); return state.surahs; }
async function ensureConfig(){ if(!state.config) state.config = await getJSON('search-config.json'); return state.config; }
async function ensureHadithMap(){
  if(state.chunkMap && state.catMap) return;
  const m = await getJSON('app/hadith-map.json');
  state.chunkMap = m.chunks; state.catMap = m.cats; state.hadithPages = m.parts || m.pages;
}

/* ---------- sharded index ---------- */
const SHARD_COUNT = 128, ENTRY_SHARD = 100;
function fnv1a(str){ let h=2166136261; for(const b of new TextEncoder().encode(str)){ h^=b; h=Math.imul(h,16777619)>>>0; } return h; }
const shardOf = (tri)=> fnv1a(tri) % SHARD_COUNT;
const trigramsOf = (w)=>{ const o=[]; for(let i=0;i+3<=w.length;i++) o.push(w.slice(i,i+3)); return o; };
const esc_re = (x)=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

const shardCache = new Map(), entryCache = new Map();
function loadShardFile(kind, i){
  const rel = `search/${kind}/shard-${String(i).padStart(2,'0')}.json`;
  if(!shardCache.has(rel)) shardCache.set(rel, getJSON(rel));
  return shardCache.get(rel);
}
function loadEntryFile(kind, i){
  const rel = `search/${kind}/entries-${String(i).padStart(3,'0')}.json`;
  if(!entryCache.has(rel)) entryCache.set(rel, getJSON(rel));
  return entryCache.get(rel);
}
/* v6: trigram shards — بيحمّل بس الشاردز اللي فيها حروف الكلمة */
async function candidates(kind, words, cap=400){
  const tris = [...new Set(words.flatMap(trigramsOf))];
  if(!tris.length) return [];
  const ids = [...new Set(tris.map(shardOf))];
  const shards = await Promise.all(ids.map(i=>loadShardFile(kind, i)));
  const byTri = new Map();
  for(const sh of shards){
    for(const [tri, postings] of Object.entries(sh.terms||{})) if(tris.includes(tri)) byTri.set(tri, postings);
  }
  const scored = new Map();
  for(const word of words){
    let cand = null;
    for(const tri of trigramsOf(word)){
      const postings = new Map(byTri.get(tri)||[]);
      cand = cand === null ? postings : new Map([...cand].filter(([idx])=>postings.has(idx)));
      if(!cand.size) break;
    }
    for(const [idx, len] of cand || []){
      const cur = scored.get(idx) || { hits:0, len };
      cur.hits += 1; scored.set(idx, cur);
    }
  }
  const top = [...scored.entries()].sort((a,b)=> b[1].hits-a[1].hits || a[1].len-b[1].len).slice(0, cap);
  const eids = [...new Set(top.map(([idx])=>Math.floor(idx/ENTRY_SHARD)))];
  const parts = await Promise.all(eids.map(i=>loadEntryFile(kind, i)));
  const entries = new Map();
  for(const part of parts) part.entries.forEach((e,j)=> entries.set(part.start + j, e));
  return top.map(([idx, sc])=>({ entry: entries.get(idx), hits: sc.hits })).filter(x=>x.entry);
}

const AR_SUFFIX = /^(ا|ة|ه|ها|هم|هما|كم|كما|نا|ني|ي|ين|ون|ان|ات|تان|تين|يات|يه|تين|وا|تم|تما|هن)$/;
function wordRe(w){ return new RegExp('(^|\\s)' + esc_re(w) + '(\\S*)', 'g'); }
function matchWord(n, w){
  const re = wordRe(w);
  let m;
  while((m = re.exec(n)) !== null){
    const rest = m[2] || '';
    if(rest === '' || AR_SUFFIX.test(rest)) return true;
  }
  return false;
}
async function quranMatches(phrase, words){
  const cands = await candidates('quran', words, 400);
  const bySurah = new Map();
  for(const c of cands){
    const sid = c.entry.surah_id;
    if(!bySurah.has(sid)) bySurah.set(sid, []);
    bySurah.get(sid).push(c.entry);
  }
  const re = phrase.includes(' ') ? new RegExp('(^|\\s)' + esc_re(phrase).replace(/\\s+/g,'\\s+')) : null;
  const out = [];
  for(const [sid, refs] of bySurah){
    let surah;
    try { surah = await client.getSurah(sid); } catch(e){ continue; }
    for(const e of refs){
      const a = surah.ayahs.find(x=>x.ayah===e.ayah);
      if(!a) continue;
      const t = a.display_text || a.text;
      const n = strictNorm(t);
      const okPhrase = re ? re.test(n) : false;
      const okWords = words.every(w=>matchWord(n, w));
      if(okPhrase || okWords) out.push({ surah_id:sid, ayah:e.ayah, surah_name_ar:surah.name_ar, text:t, phrase:okPhrase });
    }
  }
  out.sort((a,b)=> (b.phrase?1:0)-(a.phrase?1:0) || a.surah_id-b.surah_id || a.ayah-b.ayah);
  return out;
}
async function hadithMatches(words){
  const cands = await candidates('hadith', words, 300);
  const byChunk = new Map();
  for(const c of cands){
    const ch = c.entry.chunk;
    if(!byChunk.has(ch)) byChunk.set(ch, new Set());
    byChunk.get(ch).add(String(c.entry.provider_id));
  }
  const out = [];
  for(const [ch, pids] of byChunk){
    let data;
    try { data = await getJSON(ch); } catch(e){ continue; }
    for(const h of data.hadiths){
      if(!pids.has(String(h.provider_id))) continue;
      const n = strictNorm((h.title||'') + ' ' + (h.text||''));
      if(words.every(w=>matchWord(n, w))) out.push(h);
    }
  }
  return out;
}

/* ---------- cards ---------- */
const surahCard = (s)=>`<a class="surah" href="#/surah/${s.id}"><div class="num">${s.id}</div><div class="nm"><b>${esc(s.name_ar)}</b><span>${s.ayah_count} آية</span></div><div class="cnt">›</div></a>`;
function hadithCard(h){
  const tags = [];
  if(h.grade) tags.push(`<span class="tag g">${esc(h.grade)}</span>`);
  if(h.attribution) tags.push(`<span class="tag">${esc(h.attribution)}</span>`);
  return `<div class="hadith" onclick="location.hash='#/hadith/${esc(h.provider_id)}'">
    <h3>${esc((h.title||h.text||'').slice(0,120))}</h3>
    <p>${esc(h.text||'')}</p>
    <div class="tags">${tags.join('')}</div>
  </div>`;
}

/* ---------- home ---------- */
async function viewHome(){
  loading('جاري التحميل…');
  const [man, surahs] = await Promise.all([ensureManifest(), ensureSurahs()]);
  const c = man.counts || {};
  main.innerHTML = `
    <div class="card">
      <div class="cont">
        <div><div style="font-size:13px;color:var(--muted)">أهلاً بك</div>
        <div style="font-size:19px;font-weight:700">اقرأ وابحث في القرآن والأحاديث</div></div>
        <div style="font-size:30px;color:var(--gold)">۞</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${c.ayahs}</b><span>آية</span></div>
      <div class="stat"><b>${c.hadiths}</b><span>حديث</span></div>
      <div class="stat"><b>${c.surahs}</b><span>سورة</span></div>
    </div>
    <div id="contCard"></div>
    <div class="section-title"><h2>السور</h2><a href="#/quran">الكل</a></div>
    <div class="list surahs">${surahs.slice(0,6).map(surahCard).join('')}</div>
    <div class="section-title"><h2>المزيد</h2></div>
    <div class="grid2">
      <a class="card" href="#/hadith"><div style="font-weight:700">الأحاديث</div><div class="muted">${c.hadiths} حديث · ${c.hadith_categories} باب</div></a>
      <a class="card" href="#/lessons"><div style="font-weight:700">الدروس</div><div class="muted">${c.lessons} درسًا</div></a>
    </div>
    <p class="note" style="margin-top:18px">المصادر: نص القرآن من Tanzil.net (رخصة CC BY 3.0)، والأحاديث من موسوعة الأحاديث النبوية المترجمة HadeethEnc.com — بدون أي تعديل على النصوص.</p>`;
  const l = getLast();
  if(l) $('#contCard').innerHTML = `<div class="card" style="margin-top:10px"><div class="cont"><div><div class="muted">متابعة القراءة</div><div style="font-weight:700">سورة ${esc(l.name)} — الآية ${l.a}</div></div><button class="btn" onclick="location.hash='#/surah/${l.s}?a=${l.a}'">افتح</button></div></div>`;
}

/* ---------- quran list ---------- */
async function viewQuran(){
  loading('جاري تحميل السور…');
  const surahs = await ensureSurahs();
  main.innerHTML = `
    <div class="section-title"><h2>سور القرآن الكريم</h2><span class="muted">${surahs.length} سورة</span></div>
    <div class="searchbar" style="margin:0 0 12px;background:var(--card);border:1px solid var(--line)">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="surahFilter" placeholder="ابحث باسم السورة أو رقمها" autocomplete="off">
    </div>
    <div class="list surahs" id="surahsAll">${surahs.map(surahCard).join('')}</div>`;
  $('#surahFilter').oninput = e=>{
    const q = strictNorm(e.target.value);
    const rows = surahs.filter(s=>!q || strictNorm(s.name_ar).includes(q) || String(s.id)===q);
    $('#surahsAll').innerHTML = rows.length? rows.map(surahCard).join('') : '<div class="empty">لا توجد سورة بهذا الاسم</div>';
  };
}

/* ---------- surah view (progressive) ---------- */
async function viewSurah(n, anchor){
  loading('جاري تحميل السورة…');
  const [s, recs] = await Promise.all([client.getSurah(n), ensureReciters()]);
  if(!s || !s.ayahs){ main.innerHTML='<div class="empty">السورة غير موجودة</div>'; return; }
  setLast(s.surah_id, anchor||1, s.name_ar);
  window.__surah = s;
  const curRec = recs.reciters.find(r=>r.id===localStorage.getItem('reciter')) || recs.reciters.find(r=>r.id===recs.default) || recs.reciters[0];
  const showBasmala = s.surah_id!==1 && s.surah_id!==9 && s.basmala_heading;
  let shown = anchor ? Math.max(20, Math.min(s.ayahs.length, anchor+10)) : 20;
  let transOn = localStorage.getItem('transEn') !== '0';
  let transMap = null;
  if(transOn){
    try{
      const tr = await getJSON('trans/en/' + String(s.surah_id).padStart(3,'0') + '.json');
      transMap = new Map(tr.ayahs.map(x=>[x.ayah, x.text]));
    }catch(e){ transMap = null; }
  }
  main.innerHTML = `
    <div class="crumb"><button onclick="location.hash='#/quran'">‹ السور</button><span>سورة ${esc(s.name_ar)}</span></div>
    <div class="card" style="text-align:center;margin-bottom:12px">
      <div style="font-size:22px;font-weight:700">سورة ${esc(s.name_ar)}</div>
      <div class="muted">${s.ayah_count} آية · ${esc(s.text_source||'tanzil')}</div>
      <div style="margin-top:10px"><button class="chip ${transOn?'on':''}" id="transBtn">${transOn?'الترجمة English ✓':'الترجمة English'}</button></div>
    </div>
    <div class="card" style="margin-bottom:12px">
      <div class="cont" style="gap:8px">
        <select id="recSel" style="flex:1;padding:8px;border-radius:10px;border:1px solid var(--line);background:transparent;font:inherit;font-size:13px">
          ${recs.reciters.map(r=>`<option value="${esc(r.id)}"${r.id===curRec.id?' selected':''}>${esc(r.name)}${recHasSurah(r,s.surah_id)?'':' — مش متاح لهذه السورة'}</option>`).join('')}
        </select>
        <button class="btn" id="playBtn" ${recHasSurah(curRec,s.surah_id)?'':'disabled style="opacity:.5"'} onclick="startSurahAudio(${s.surah_id}, '${esc(s.name_ar)}', '${esc(curRec.id)}')">▶ تشغيل</button>
        <button class="btn ghost" id="dlBtn" ${recHasSurah(curRec,s.surah_id)?'':'disabled style="opacity:.5"'} onclick="downloadSurah(${s.surah_id}, '${esc(s.name_ar)}', '${esc(curRec.id)}')">تحميل</button>
      </div>
      <div class="note" id="recNote" style="margin-top:6px;${recHasSurah(curRec,s.surah_id)?'':'color:#b45309;font-weight:600'}">${recHasSurah(curRec,s.surah_id)?'التلاوة من mp3quran.net — الصوت بيكمل لو اتنقلت لصفحة تانية.':UNAVAIL_NOTE}</div>
    </div>
    <div class="card" style="margin-bottom:12px">
      <div class="cont" style="gap:8px">
        <input id="gotoAyah" inputmode="numeric" placeholder="انتقل لآية رقم" style="flex:1;padding:8px;border-radius:10px;border:1px solid var(--line);background:transparent;font:inherit;font-size:13px">
        <button class="btn ghost" id="gotoBtn">انتقال</button>
      </div>
    </div>
    ${showBasmala?`<div class="basmala">${esc(s.basmala_heading)}</div>`:''}
    <div class="card" id="ayahs"></div>
    <div style="text-align:center;margin-top:12px"><button class="btn ghost" id="moreAyahs" style="display:none">عرض المزيد من الآيات</button></div>
    <div class="cont" style="margin-top:14px">
      ${s.surah_id>1?`<button class="btn ghost" onclick="location.hash='#/surah/${s.surah_id-1}'">‹ السابقة</button>`:'<span></span>'}
      ${s.surah_id<114?`<button class="btn" onclick="location.hash='#/surah/${s.surah_id+1}'">التالية ›</button>`:'<span></span>'}
    </div>`;
  const observeAyahs = ()=>{
    const io = window.__ayahIO;
    if(!io) return;
    document.querySelectorAll('.ayah').forEach(node=>{ if(!node.dataset.obs){ node.dataset.obs='1'; io.observe(node); } });
  };
  const BASM = strictNorm(s.basmala_heading || 'بسم الله الرحمن الرحيم');
  const cleanAyah = (a)=>{
    let t = (a.display_text || a.text || '');
    if(s.surah_id !== 1){
      const n = strictNorm(t);
      if(n.startsWith(BASM)) t = t.slice(t.indexOf(' ') >= 0 ? t.split(/\s+/).slice(BASM.split(' ').length).join(' ') : 0);
    }
    return t;
  };
  const ayahHTML = (a)=>`<div class="ayah" id="a${a.ayah}">
        <div class="ayah-top"><div class="ayah-no">${a.ayah}</div></div>
        <div class="ayah-txt">${esc(cleanAyah(a))}</div>
        ${transOn && transMap && transMap.get(a.ayah) ? `<div class="tr">${esc(transMap.get(a.ayah))}</div>` : ''}
        <div class="ayah-actions">
          <button class="mini" onclick="playAyah(${s.surah_id},${a.ayah})">▶ تلاوة</button>
          <button class="mini" onclick="copyAyah(${s.surah_id},${a.ayah})">نسخ</button>
          <button class="mini" onclick="shareAyah(${s.surah_id},${a.ayah})">مشاركة</button>
        </div>
      </div>`;
  const draw = ()=>{
    $('#ayahs').innerHTML = s.ayahs.slice(0, shown).map(ayahHTML).join('');
    $('#moreAyahs').style.display = shown < s.ayahs.length ? 'inline-block' : 'none';
    observeAyahs();
  };
  const jumpTo = (v)=>{
    shown = Math.max(shown, Math.min(s.ayahs.length, v + 8));
    draw();
    const go = ()=>{
      const t = $('#a'+v);
      if(t){ const y = t.getBoundingClientRect().top + window.scrollY - 88; window.scrollTo({top: Math.max(0, y)}); }
    };
    requestAnimationFrame(()=>requestAnimationFrame(go));
    setTimeout(go, 250);
    setTimeout(go, 600);
    setLast(s.surah_id, v, s.name_ar);
  };
  draw();
  $('#moreAyahs').onclick = ()=>{ shown = Math.min(s.ayahs.length, shown+30); draw(); };
  $('#transBtn').onclick = ()=>{
    transOn = !transOn;
    localStorage.setItem('transEn', transOn?'1':'0');
    const btn = $('#transBtn');
    if(btn){ btn.textContent = transOn?'الترجمة English ✓':'الترجمة English'; btn.classList.toggle('on', transOn); }
    document.querySelectorAll('.ayah').forEach(node=>{
      const n = +node.id.slice(1);
      const existing = node.querySelector('.tr');
      const txt = transMap && transMap.get(n);
      if(transOn && txt && !existing){
        const d = document.createElement('div'); d.className='tr'; d.textContent = txt;
        node.querySelector('.ayah-txt').insertAdjacentElement('afterend', d);
      } else if(!transOn && existing){ existing.remove(); }
    });
  };
  $('#gotoBtn').onclick = ()=>{
    const v = +$('#gotoAyah').value;
    if(!v || v<1 || v>s.ayahs.length){ toast('رقم آية غير صحيح'); return; }
    jumpTo(v);
  };
  window.__curRec = curRec;
  $('#recSel').onchange = ()=>{
    const rid = $('#recSel').value;
    localStorage.setItem('reciter', rid);
    const r = (state.reciters?state.reciters.reciters:[]).find(x=>x.id===rid);
    const ok = recHasSurah(r, s.surah_id);
    ['playBtn','dlBtn'].forEach(id=>{ const b=document.getElementById(id); if(b){ b.disabled = !ok; b.style.opacity = ok?'':'0.5'; } });
    const note = document.getElementById('recNote');
    if(note){ note.textContent = ok ? 'التلاوة من mp3quran.net — الصوت بيكمل لو اتنقلت لصفحة تانية.' : UNAVAIL_NOTE; note.style.color = ok?'':'#b45309'; note.style.fontWeight = ok?'':'600'; }
    if(ok) startSurahAudio(s.surah_id, s.name_ar, rid);
  };
  if(anchor) jumpTo(anchor);
  if('IntersectionObserver' in window){
    const seen = new Map();
    const io = new IntersectionObserver(()=>{
      const nodes = [...document.querySelectorAll('.ayah')];
      const vis = nodes.filter(n=>{ const r=n.getBoundingClientRect(); return r.bottom > 100 && r.top < window.innerHeight*0.7; });
      if(vis.length){ const first = +vis[0].id.slice(1); setLast(s.surah_id, first, s.name_ar); }
    }, {threshold:[0, .25, .6]});
    observeAyahs();
    window.__ayahIO = io;
  }
}
function ayahText(sn, an){
  const s = window.__surah && window.__surah.surah_id===sn ? window.__surah : null;
  const a = s ? s.ayahs.find(x=>x.ayah===an) : null;
  return a ? { txt:(a.display_text||a.text), label:`[سورة ${s.name_ar} — الآية ${an}]` } : null;
}
window.copyAyah = (sn,an)=>{ const t=ayahText(sn,an); if(!t) return; navigator.clipboard?.writeText(`${t.txt}\n\n${t.label}`); toast('تم النسخ'); };
window.shareAyah = (sn,an)=>{ const t=ayahText(sn,an); if(!t) return; const txt=`${t.txt}\n\n${t.label}`;
  if(navigator.share) navigator.share({text:txt}).catch(()=>{}); else { navigator.clipboard?.writeText(txt); toast('تم النسخ للمشاركة'); } };

/* ---------- search ---------- */
const INTENT_WORDS = ['شغل','شغللي','اسمع','اسماعي','تلاوه','تلاوة','بصوت','صوت','الشيخ','سوره','سورة','ايه','آية','اية','حديث','احاديث','أحاديث','اقرا','اقرأ','هات','هاتلي','عايز','عاوز','وريني','دورلي','ابحث','بحث','انا','أنا','ممكن','لو','سمحت','ياريت','محتاج','محتاجة','نفسي','عايزني','عاوزني','بدي','اريد','أريد','قالي','قولي','فين','ايه رايك'];
const FEELINGS = {
  'حزين':['الحزن'], 'زعلان':['الحزن'], 'ضايق':['الحزن'], 'مضايق':['الحزن'], 'مكتئب':['الحزن'], 'وجع':['الحزن'],
  'خايف':['الطمأنينة','الطمأنينه'], 'قلقان':['الطمأنينة','الطمأنينه'], 'محتار':['الطمأنينة','الطمأنينه'],
  'تعبان':['الصبر'], 'مضغوط':['الصبر'], 'مطمن':['الطمأنينة','الطمأنينه'], 'طمانينة':['الطمأنينة','الطمأنينه'], 'سكينة':['الطمأنينة','الطمأنينه']
};
const EMOTIONS = {
  'حزين':['الحزن'], 'زعلان':['الحزن'], 'ضايق':['الحزن'], 'مضايق':['الحزن'], 'مكتئب':['الحزن'], 'وجع':['الحزن'],
  'خايف':['الطمأنينة','الطمأنينه'], 'قلقان':['الطمأنينة','الطمأنينه'], 'محتار':['الطمأنينة','الطمأنينه'],
  'تعبان':['الصبر'], 'مضغوط':['الصبر'], 'صبر':['الصبر'], 'صابر':['الصبر'],
  'رزق':['الرزق'], 'فلوس':['الرزق'], 'شغل':['الرزق'], 'وظيفة':['الرزق'],
  'مطمن':['الطمأنينة','الطمأنينه'], 'طمانينة':['الطمأنينة','الطمأنينه'], 'سكينة':['الطمأنينة','الطمأنينه'],
  'توبة':['التوبة'], 'ذنب':['التوبة'], 'استغفار':['التوبة'], 'مغفرة':['التوبة']
};
function cleanQuery(nq){
  const toks = nq.split(' ').filter(Boolean);
  const drop = new Set(INTENT_WORDS.map(strictNorm));
  let out = toks.filter(t=>!drop.has(t));
  if(out.length>=2) out = out.filter(t=>t!=='عن');
  return out.join(' ').trim();
}
function hl(text, words){
  if(!words || !words.length) return esc(text);
  const raw = String(text||'').split(/\s+/);
  return raw.map(w=>{
    const nw = strictNorm(w);
    return words.some(t=> nw.includes(t)) ? `<mark>${esc(w)}</mark>` : esc(w);
  }).join(' ');
}

async function viewSearch(q){
  q = (q||'').trim();
  const saved = JSON.parse(sessionStorage.getItem('searchState')||'null');
  const sameQuery = saved && saved.q === q;
  let scope = sameQuery ? (saved.scope||'all') : 'all';
  main.innerHTML = `<div class="section-title"><h2>البحث</h2><span class="muted">${q?esc(q):''}</span></div>
    <div class="chips">
      <button class="chip" data-scope="all">الكل</button>
      <button class="chip" data-scope="quran">القرآن</button>
      <button class="chip" data-scope="hadith">الأحاديث</button>
    </div>
    <div id="sres" style="margin-top:14px"></div>`;
  let token=0, result=null, shownQ=15, shownH=12;
  const top = $('#q'); if(top) top.value = q;

  const paint = ()=>{
    if(!result) return;
    const r = result;
    let out = '';
    if(r.player) out += r.player;
    if(r.surahs.length){
      out += `<div class="section-title"><h2>السور</h2></div>` +
        r.surahs.map(s=>`<a class="result" href="#/surah/${s.id}"><div class="src">سورة ${esc(s.name_ar)}</div><div class="tx">${s.ayah_count} آية</div></a>`).join('');
    }
    if(scope!=='hadith' && !r.playOnly){
      if(r.player && r.quranTotal===0) out += `<div class="section-title"><h2>تلاوة جاهزة</h2><span class="muted">دوس تشغيل</span></div>`;
      else out += `<div class="section-title"><h2>القرآن</h2><span class="muted">${r.quranTotal} نتيجة</span></div>`;
      if(r.quran.length){
        out += r.quran.slice(0, shownQ).map(x=>`<a class="result" href="#/surah/${x.surah_id}?a=${x.ayah}" data-ayah="${x.ayah}"><div class="src">سورة ${esc(x.surah_name_ar)} — الآية ${x.ayah}</div><div class="tx">${hl(x.text, r.words)}</div></a>`).join('');
        if(r.quran.length > shownQ) out += `<div style="text-align:center;margin:10px 0"><button class="btn ghost" id="moreQ">عرض المزيد (${r.quran.length - shownQ} متبقية)</button></div>`;
      } else if(!(r.player && r.quranTotal===0)) out += '<div class="empty">لا نتائج في القرآن</div>';
    }
    if(scope!=='quran' && !r.playOnly){
      if(r.hadithPending){
        out += `<div class="section-title"><h2>الأحاديث</h2><span class="muted">جاري البحث…</span></div><div class="loader"><span class="spin"></span>بنبحث في الأحاديث… ${r.hadithProgress||''}</div>`;
      } else {
        out += `<div class="section-title"><h2>الأحاديث</h2><span class="muted">${r.hadithTotal} نتيجة</span></div>`;
        if(r.hadith.length){
          out += r.hadith.slice(0, shownH).map(h=>`<a class="result" href="#/hadith/${esc(h.provider_id)}"><div class="src">${esc(h.grade||'')}${h.attribution?' · '+esc(h.attribution):''}</div><div class="tx hadith-tx">${hl(h.text, r.words)}</div></a>`).join('');
          if(r.hadith.length > shownH) out += `<div style="text-align:center;margin:10px 0"><button class="btn ghost" id="moreH">عرض المزيد (${r.hadith.length - shownH} متبقية)</button></div>`;
        } else out += '<div class="empty">لا نتائج في الأحاديث</div>';
      }
    }
    if(r.note) out += `<p class="note" style="margin-top:12px">${esc(r.note)}</p>`;
    $('#sres').innerHTML = out;
    document.querySelectorAll('[data-scope]').forEach(x=>x.classList.toggle('on', x.dataset.scope===scope));
    const mq = $('#moreQ'); if(mq) mq.onclick = ()=>{ shownQ += 15; paint(); };
    const mh = $('#moreH'); if(mh) mh.onclick = ()=>{ shownH += 12; paint(); };
  };

  const run = async ()=>{
    const my = ++token;
    const term = ($('#q') ? $('#q').value : q).trim();
    if(history.replaceState) history.replaceState(null,'', term ? '#/search?q='+encodeURIComponent(term) : '#/search');
    sessionStorage.setItem('searchState', JSON.stringify({q:term, scope, scroll:0}));
    if(term.length<2){ $('#sres').innerHTML='<div class="empty">اكتب حرفين على الأقل</div>'; result=null; return; }
    $('#sres').innerHTML = '<div class="loader"><span class="spin"></span>جاري البحث…</div>';
    const cfg = await ensureConfig();
    const p = QuranStatic.parseQuery(term, cfg);
    const recs = await ensureReciters();
    const nq = strictNorm(term);
    const rec = detectReciter(nq) || recs.reciters.find(r=>r.id===recs.default);
    const phrase = cleanQuery(nq);
    const words = phrase.split(' ').filter(w=>w.length>1);
    const res = { quran:[], hadith:[], surahs:[], words, quranTotal:0, hadithTotal:0, player:null, note:'', hadithPending:false, hadithProgress:'' };

    if((p.intent==='play' || rec) && p.surah_id){
      const s = (await ensureSurahs()).find(x=>x.id===p.surah_id);
      if(s){ res.player = playerCard(s, rec); res.surahs.push(s); }
    } else if(p.surah_id){
      const s = (await ensureSurahs()).find(x=>x.id===p.surah_id);
      if(s) res.surahs.push(s);
    }
    const playOnly = (p.intent==='play' && !!res.player);
    res.playOnly = playOnly;

    const seen = new Set();
    const surahNames = new Map((await ensureSurahs()).map(x=>[x.id, x.name_ar]));
    const addAyah = async (ref)=>{
      if(seen.has(ref)) return; seen.add(ref);
      const a = await client.getAyah(ref);
      if(a) res.quran.push({surah_id:a.surah_id, ayah:a.ayah, surah_name_ar:a.surah_name_ar, text:(a.display_text||a.text)});
    };
    if(p.ayah_ref) await addAyah(p.ayah_ref);
    const toks = nq.split(' ');
    const emo = Object.keys(FEELINGS).filter(k=> toks.some(t=> t===k || t==='ال'+k));
    const hintKeys = Object.keys(EMOTIONS).filter(k=> toks.some(t=> t===k || t==='ال'+k));
    const emoTopics = [...new Set([...emo.flatMap(k=>FEELINGS[k]), ...hintKeys.flatMap(k=>EMOTIONS[k])])];
    const emotional = emo.length > 0 && toks.length > 1;
    for(const t of [...p.topics, ...emoTopics]) for(const ref of (cfg.topics[t]||[])) await addAyah(ref);

    if(!playOnly && scope!=='hadith' && words.length){
      const final = await quranMatches(phrase, words);
      if(my!==token) return;
      if(final.length && !final.some(x=>x.phrase) && words.length>1) res.note = 'مفيش مطابقة للجملة كاملة؛ النتائج دي فيها كل الكلمات في نفس الآية.';
      for(const e of final){ const key = e.surah_id + ':' + e.ayah; if(seen.has(key)) continue; seen.add(key); res.quran.push(e); }
    }

    res.quranTotal = res.quran.length;
    if(emotional) res.note = 'بحث بموضوع وجداني (' + emo.join('، ') + ') — آيات مختارة للموضوع.';
    if(scope!=='quran' && !playOnly && !emotional) res.hadithPending = true;
    result = res; shownQ = 15; shownH = 12; paint();

    if(scope!=='quran' && !playOnly && words.length && !emotional){
      let done = false;
      const timeout = new Promise(r=>setTimeout(()=>r('timeout'), 25000));
      const work = (async ()=>{
        const found = await hadithMatches(words);
        if(my===token) res.hadith = found.filter(h=>h.complete!==false);
        done = true;
      })();
      await Promise.race([work, timeout]);
      if(my!==token) return;
      if(!done) res.note = 'بحث الأحاديث خد وقت أطول من المتوقع — جرّب تحديث المحتوى أو أعد المحاولة.';
      res.hadithPending = false;
      res.hadithTotal = res.hadith.length;
      paint();
    }

    if(!res.quran.length && !res.hadith.length && !res.surahs.length && !res.player){
      $('#sres').innerHTML = `<div class="empty">مفيش نتائج لـ«${esc(term)}».<br>جرّب كلمة واحدة أو اسم سورة.</div>`;
    }
    if(sameQuery && saved.scroll) setTimeout(()=>window.scrollTo({top:saved.scroll}), 120);
  };

  document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{
    scope = b.dataset.scope; run();
  });
  const box = $('#q');
  if(box){
    box.oninput = ()=>{ clearTimeout(window.__st); window.__st = setTimeout(run, 300); };
  }
  window.addEventListener('scroll', ()=>{
    if(location.hash.startsWith('#/search')) sessionStorage.setItem('searchState', JSON.stringify({q:($('#q')||{}).value||'', scope, scroll:window.scrollY}));
  }, {passive:true});
  run();
}

/* ---------- hadith browse ---------- */
async function viewHadith(){
  loading('جاري تحميل الأحاديث…');
  const [cats, man] = await Promise.all([client.hadithCategories(), ensureManifest()]);
  const top = cats.filter(c=>!c.parent_id).slice(0,12);
  main.innerHTML = `
    <div class="section-title"><h2>الأحاديث</h2><span class="muted">${man.counts.hadiths} حديث</span></div>
    <div class="searchbar" style="margin:0 0 10px;background:var(--card);border:1px solid var(--line)">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="hq" placeholder="ابحث في نص الأحاديث" autocomplete="off">
    </div>
    <div class="chips" id="hcats"><button class="chip on" data-cat="">الكل</button>${top.map(c=>`<button class="chip" data-cat="${esc(c.id)}">${esc(c.title)}</button>`).join('')}</div>
    <div class="list" id="hlist" style="margin-top:12px"><div class="loader"><span class="spin"></span>جاري التحميل…</div></div>
    <div style="text-align:center;margin-top:14px"><button class="btn ghost" id="more" style="display:none">المزيد</button></div>`;
  let pageIdx = 0, rows = [], cat = null, q = '', done = false;
  const render = ()=>{
    $('#hlist').innerHTML = rows.length ? rows.slice(0,40).map(hadithCard).join('') : '<div class="empty">لا نتائج</div>';
    $('#more').style.display = (!done && rows.length<=40) ? 'inline-block':'none';
  };
  const loadNext = async ()=>{
    if(done) return;
    await ensureHadithMap();
    const pages = state.hadithPages;
    while(pageIdx < pages.length){
      const data = await getJSON(pages[pageIdx]);
      pageIdx++;
      rows = rows.concat(data.hadiths.filter(h=>{
        if(h.complete===false) return false;
        if(cat && !(h.categories||[]).includes(String(cat))) return false;
        if(q && !(strictNorm(h.text).includes(q) || strictNorm(h.title||'').includes(q))) return false;
        return true;
      }));
      if(rows.length>=20 || pageIdx>=pages.length) break;
    }
    if(pageIdx>=pages.length) done = true;
    render();
  };
  $('#more').onclick = ()=>loadNext();
  $('#hq').oninput = e=>{ q = strictNorm(e.target.value); rows=[]; pageIdx=0; done=false; $('#hlist').innerHTML='<div class="loader"><span class="spin"></span>جاري البحث…</div>'; loadNext(); };
  document.querySelectorAll('#hcats .chip').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('#hcats .chip').forEach(x=>x.classList.toggle('on',x===b));
    cat = b.dataset.cat || null; rows=[]; pageIdx=0; done=false; $('#hlist').innerHTML='<div class="loader"><span class="spin"></span>جاري التحميل…</div>'; loadNext();
  });
  loadNext();
}

async function viewHadithDetail(id){
  loading('جاري تحميل الحديث…');
  await ensureHadithMap();
  const page = state.chunkMap[String(id)];
  if(!page){ main.innerHTML='<div class="empty">الحديث غير موجود</div>'; return; }
  const data = await getJSON(page);
  const h = data.hadiths.find(x=>String(x.provider_id)===String(id));
  if(!h){ main.innerHTML='<div class="empty">الحديث غير موجود</div>'; return; }
  window.__hadith = h;
  main.innerHTML = `
    <div class="crumb"><button onclick="location.hash='#/hadith'">‹ الأحاديث</button><span>حديث</span></div>
    <div class="card">
      <h2 class="hd-title">${esc(h.title||'')}</h2>
      <div class="tags">${h.grade?`<span class="tag g">${esc(h.grade)}</span>`:''}${h.attribution?`<span class="tag">${esc(h.attribution)}</span>`:''}</div>
      <div class="hd-body" style="margin-top:12px">${esc(h.text)}</div>
      ${h.explanation?`<div class="block"><h4>الشرح</h4><p style="white-space:pre-line">${esc(h.explanation)}</p></div>`:''}
      ${(h.hints&&h.hints.length)?`<div class="block"><h4>من الفوائد</h4><p style="white-space:pre-line">${h.hints.map(x=>'• '+esc(x)).join('\n')}</p></div>`:''}
      ${h.reference?`<div class="block"><h4>المرجع</h4><p style="white-space:pre-line">${esc(h.reference)}</p></div>`:''}
      ${h.source_url?`<div class="block"><h4>المصدر</h4><p><a href="${esc(h.source_url)}" target="_blank" rel="noopener" style="color:var(--primary)">${esc(h.source_url)}</a></p></div>`:''}
    </div>
    <div class="cont" style="margin-top:12px">
      <button class="btn ghost" onclick="copyHadith()">نسخ</button>
      <button class="btn ghost" onclick="shareHadith()">مشاركة</button>
      <button class="btn ghost" onclick="shareHadithImage()">كصورة</button>
    </div>`;
}
window.copyHadith = ()=>{ const h=window.__hadith; if(!h) return; navigator.clipboard?.writeText(`${h.text}\n\n[${h.grade||''}${h.attribution?' — '+h.attribution:''}]\n${h.reference||''}`); toast('تم النسخ'); };
window.shareHadith = ()=>{ const h=window.__hadith; if(!h) return; const txt=`${h.text}\n\n[${h.grade||''}${h.attribution?' — '+h.attribution:''}]\n${h.reference||''}`;
  if(navigator.share) navigator.share({text:txt}).catch(()=>{}); else { navigator.clipboard?.writeText(txt); toast('تم النسخ للمشاركة'); } };

/* ---------- lessons ---------- */
async function viewLessons(){
  loading('جاري تحميل الدروس…');
  const data = state.lessons || await client.lessons();
  state.lessons = data;
  main.innerHTML = `
    <div class="section-title"><h2>الدروس</h2><span class="muted">${data.lessons.length} درسًا</span></div>
    <div class="chips" id="lcats"><button class="chip on" data-c="">الكل</button>${(data.categories||[]).map(c=>`<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="list" id="llist" style="margin-top:12px"></div>
    <p class="note" style="margin-top:14px">الفيديوهات تُعرض من يوتيوب الرسمي فقط، بدون استضافة أو تحميل.</p>`;
  const render = (cat)=>{
    const rows = cat ? data.lessons.filter(l=>l.category===cat) : data.lessons;
    $('#llist').innerHTML = rows.map(l=>`<a class="card" href="#/lesson/${l.id}" style="display:block">
      <div style="font-weight:700;font-size:14.5px;line-height:1.6">${esc(l.title)}</div>
      <div class="muted" style="margin-top:6px">${esc(l.sheikh||'')}${l.category?' · '+esc(l.category):''}</div></a>`).join('');
  };
  document.querySelectorAll('#lcats .chip').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('#lcats .chip').forEach(x=>x.classList.toggle('on',x===b));
    render(b.dataset.c || null);
  });
  render(null);
}
async function viewLesson(id){
  loading('جاري تحميل الدرس…');
  const data = state.lessons || await client.lessons();
  state.lessons = data;
  const l = data.lessons.find(x=>String(x.id)===String(id));
  if(!l){ main.innerHTML='<div class="empty">الدرس غير موجود</div>'; return; }
  main.innerHTML = `
    <div class="crumb"><button onclick="location.hash='#/lessons'">‹ الدروس</button><span>درس</span></div>
    <div class="card">
      <h2 class="hd-title">${esc(l.title)}</h2>
      <div class="muted">${esc(l.sheikh||'')}${l.category?' · '+esc(l.category):''}</div>
      ${l.description?`<p class="note" style="margin-top:8px">${esc(l.description)}</p>`:''}
      <div style="position:relative;padding-top:56.25%;margin-top:12px;border-radius:14px;overflow:hidden;background:#0b1512">
        <div id="ytCover" style="position:absolute;inset:0;display:grid;place-items:center;background:#0b1512;color:#9fb3a8;font-size:13px">
          <div style="text-align:center"><div style="font-size:28px">▶</div>جاري تحميل الفيديو…</div>
        </div>
        <iframe id="ytFrame" src="${esc(l.embed_url + (l.embed_url.includes('?') ? '&' : '?') + 'rel=0&modestbranding=1')}" title="${esc(l.title)}" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0" onload="const c=document.getElementById('ytCover'); if(c) c.remove();"></iframe>
      </div>
    </div>`;
}

/* ---------- khawatir ---------- */
async function viewKhawatir(){
  loading('جاري التحميل…');
  const data = await client.khawatir();
  main.innerHTML = `<div class="section-title"><h2>خواطر</h2><span class="muted">${data.khawatir.length}</span></div>
    ${data.khawatir.map(k=>`<div class="card" style="margin-bottom:10px"><p style="margin:0;font-size:15.5px;line-height:2">${esc(k.text)}</p></div>`).join('')}
    ${data.note?`<p class="note" style="margin-top:12px">${esc(data.note)}</p>`:''}`;
}

/* ---------- adhkar ---------- */
async function viewAdhkar(){
  loading('جاري تحميل الأذكار…');
  const data = await getJSON('adhkar.json');
  const names = { morning:'الصباح', evening:'المساء', sleep:'النوم', wake:'الاستيقاظ' };
  const periods = Object.keys(data.periods);
  main.innerHTML = `
    <div class="section-title"><h2>أذكار</h2><span class="muted">قرآني فقط</span></div>
    <div class="chips" id="aperiods">${periods.map((p,i)=>`<button class="chip${i===0?' on':''}" data-p="${esc(p)}">${esc(names[p]||p)}</button>`).join('')}</div>
    <div id="alist" style="margin-top:12px"><div class="loader"><span class="spin"></span>جاري التحميل…</div></div>`;
  const render = async (period)=>{
    const box = $('#alist');
    box.innerHTML = '<div class="loader"><span class="spin"></span>جاري التحميل…</div>';
    const entry = data.periods[period];
    const rows = [];
    for(const it of entry.items){
      const texts = [];
      for(const ref of it.refs){ try{ const a = await client.getAyah(ref); if(a) texts.push(a.display_text||a.text); }catch(e){} }
      const key = 'adhkar:' + period + ':' + it.refs.join(',');
      const st = JSON.parse(localStorage.getItem(key)||'{"n":0,"done":false}');
      const target = it.repeat || 1;
      rows.push(`<div class="card" style="margin-bottom:10px" data-key="${esc(key)}" data-target="${target}">
        <div class="ayah-txt" style="font-size:19px">${esc(texts.join(' '))}</div>
        <div class="tags" style="margin-top:8px"><span class="tag">${target>1?'تُقال '+target+' مرات':'مرة واحدة'}</span><span class="tag">${esc(it.refs.join('، '))}</span><span class="tag c-count">${st.n}/${target}</span>${st.done?'<span class="tag g">تم ✓</span>':''}</div>
        <div class="cont" style="margin-top:8px"><button class="btn ghost c-btn">عدّ</button></div>
      </div>`);
    }
    box.innerHTML = rows.join('') + (entry.complete===false && entry.pending ? `<p class="note" style="margin-top:10px">ملاحظة: ${esc(entry.pending)}</p>` : '');
    box.querySelectorAll('.card[data-key]').forEach(card=>{
      const key = card.dataset.key, target = +card.dataset.target;
      const btn = card.querySelector('.c-btn');
      const label = card.querySelector('.c-count');
      btn.onclick = ()=>{
        const st = JSON.parse(localStorage.getItem(key)||'{"n":0,"done":false}');
        st.n = st.n + 1;
        if(st.n >= target) st.done = true;
        localStorage.setItem(key, JSON.stringify(st));
        label.textContent = st.n + '/' + target;
        if(st.done){ btn.textContent = 'تم ✓'; card.querySelector('.tags').insertAdjacentHTML('beforeend','<span class="tag g">تم ✓</span>'); }
      };
    });
  };
  document.querySelectorAll('#aperiods .chip').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('#aperiods .chip').forEach(x=>x.classList.toggle('on',x===b));
    render(b.dataset.p);
  });
  render(periods[0]);
}

/* ---------- tasbih ---------- */
function viewTasbih(){
  const saved = JSON.parse(localStorage.getItem('tasbih')||'{"count":0,"target":33}');
  const draw = (st)=>{
    main.innerHTML = `
      <div class="section-title"><h2>المسبحة</h2><span class="muted">تُحفظ على جهازك</span></div>
      <div class="card" style="text-align:center;padding:26px 16px">
        <div class="ayah-txt" style="font-size:22px;margin-bottom:10px" id="dhikrText">${esc(st.dhikr||'سُبْحَانَ اللَّهِ')}</div>
        <select id="dhikrSel" style="margin-bottom:12px;padding:8px;border-radius:10px;border:1px solid var(--line);background:transparent;font:inherit;font-size:13px">
          ${['سُبْحَانَ اللَّهِ','الْحَمْدُ لِلَّهِ','اللَّهُ أَكْبَرُ','لَا إِلَهَ إِلَّا اللَّهُ','أَسْتَغْفِرُ اللَّهَ'].map(d=>`<option value="${d}"${(st.dhikr||'سُبْحَانَ اللَّهِ')===d?' selected':''}>${d}</option>`).join('')}
        </select>
        <div style="font-size:52px;font-weight:700;color:var(--primary);line-height:1.2" id="cnt">${st.count}</div>
        <div class="muted">من ${st.target}</div>
        <div class="progress" style="margin:14px 0"><i id="bar" style="width:${Math.min(100, Math.round(st.count/st.target*100))}%"></i></div>
        <button class="btn" id="tick" style="width:100%;padding:18px;font-size:20px">سبّح</button>
        <div class="cont" style="margin-top:12px">
          <button class="btn ghost" id="reset">تصفير</button>
          <select id="tgt" style="padding:8px;border-radius:10px;border:1px solid var(--line);background:transparent;font:inherit;font-size:13px">
            ${[33,34,100,1000].map(t=>`<option value="${t}"${t===st.target?' selected':''}>${t}</option>`).join('')}
          </select>
        </div>
      </div>`;
    $('#tick').onclick = ()=>{
      st.count++;
      if(st.count===st.target && navigator.vibrate) navigator.vibrate(120);
      localStorage.setItem('tasbih', JSON.stringify(st));
      $('#cnt').textContent = st.count;
      $('#bar').style.width = Math.min(100, Math.round(st.count/st.target*100))+'%';
    };
    $('#reset').onclick = ()=>{ st.count = 0; localStorage.setItem('tasbih', JSON.stringify(st)); draw(st); };
    $('#tgt').onchange = e=>{ st.target = +e.target.value; st.count = 0; localStorage.setItem('tasbih', JSON.stringify(st)); draw(st); };
    $('#dhikrSel').onchange = e=>{ st.dhikr = e.target.value; st.count = 0; localStorage.setItem('tasbih', JSON.stringify(st)); draw(st); };
  };
  draw(saved);
}

/* ---------- share hadith as image ---------- */
async function shareHadithImage(h){
  const W = 1080, pad = 64;
  const c = document.createElement('canvas');
  c.width = W; c.height = 600;
  const ctx = c.getContext('2d');
  const font = (s)=>`${s}px "Noto Naskh Arabic","Traditional Arabic",serif`;
  const wrap = (text, maxW, size)=>{
    ctx.font = font(size);
    const words = String(text).split(/\s+/); const lines = []; let line = '';
    for(const w of words){
      const test = line ? line+' '+w : w;
      if(ctx.measureText(test).width > maxW && line){ lines.push(line); line = w; } else line = test;
    }
    if(line) lines.push(line);
    return lines;
  };
  const lines = wrap(h.text||'', W - pad*2, 40);
  const footer = wrap(`${h.grade||''}${h.attribution?' — '+h.attribution:''}`, W - pad*2, 28);
  const refLines = wrap(h.reference||'', W - pad*2, 24);
  const H = pad + 90 + lines.length*70 + 60 + footer.length*44 + refLines.length*36 + pad;
  c.height = H;
  ctx.fillStyle = '#f5f1e8'; ctx.fillRect(0,0,W,H);
  ctx.fillStyle = '#0e5a3e'; ctx.fillRect(0,0,W,80);
  ctx.direction = 'rtl'; ctx.textAlign = 'right';
  ctx.fillStyle = '#fff'; ctx.font = font(34); ctx.fillText('القرآن والأحاديث', W-pad, 54);
  ctx.fillStyle = '#16211c'; ctx.font = font(40);
  let y = pad + 90;
  for(const ln of lines){ ctx.fillText(ln, W-pad, y); y += 70; }
  y += 10;
  ctx.fillStyle = '#b1842b'; ctx.font = font(28);
  for(const ln of footer){ ctx.fillText(ln, W-pad, y); y += 44; }
  ctx.fillStyle = '#6b7a72'; ctx.font = font(24);
  for(const ln of refLines){ ctx.fillText(ln, W-pad, y); y += 36; }
  ctx.fillStyle = '#6b7a72'; ctx.font = font(22);
  ctx.fillText('hadeethenc.com', W-pad, H-24);
  const blob = await new Promise(r=>c.toBlob(r,'image/png'));
  if(!blob){ toast('تعذّر إنشاء الصورة'); return; }
  const file = new File([blob], 'hadith.png', {type:'image/png'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file], text:'حديث نبوي'}); return; }catch(e){}
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'hadith.png'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 4000);
  toast('تم حفظ الصورة');
}
window.shareHadithImage = ()=>{ if(window.__hadith) shareHadithImage(window.__hadith); };

/* ---------- more ---------- */
function viewMore(){
  main.innerHTML = `
    <div class="section-title"><h2>المزيد</h2></div>
    <div class="card" style="margin-top:10px">
      <div class="cont"><div><b>تحميل الأحاديث للأوفلاين</b><div class="muted" id="offlineNote">القرآن والترجمة والبحث متاحين أوفلاين تلقائيًا. الأحاديث تحتاج تنزيل مرة واحدة.</div></div>
      <button class="btn ghost" onclick="cacheHadithOffline()">تحميل</button></div>
    </div>
    <div class="card" id="installCard" style="margin-top:10px;display:${isStandalone()?'none':'block'}">
      <div class="cont"><div><b>ثبّت التطبيق</b><div class="muted">يفتح من الشاشة الرئيسية زي أي تطبيق</div></div>
      <button class="btn" onclick="installApp()">تثبيت</button></div>
    </div>
    <div class="grid2">
      <a class="card" href="#/lessons"><div style="font-weight:700">الدروس</div><div class="muted">فيديوهات من يوتيوب الرسمي</div></a>
      <a class="card" href="#/khawatir"><div style="font-weight:700">خواطر</div><div class="muted">كلمات قصيرة</div></a>
      <a class="card" href="#/adhkar"><div style="font-weight:700">أذكار</div><div class="muted">أذكار قرآنية</div></a>
      <a class="card" href="#/tasbih"><div style="font-weight:700">المسبحة</div><div class="muted">عدّاد تسبيح</div></a>
    </div>
    <div class="card" style="margin-top:10px">
      <div class="cont"><div><b>الوضع الليلي</b><div class="muted">تبديل بين الفاتح والداكن</div></div><button class="btn ghost" onclick="document.getElementById('themeBtn').click()">تبديل</button></div>
    </div>
    <div class="card" style="margin-top:10px">
      <h4 style="margin:0 0 8px;color:var(--gold)">المصادر والتراخيص</h4>
      <p class="note">• نص القرآن الكريم من <b>Tanzil.net</b> — رخصة CC BY 3.0، يُستخدم كما هو دون تعديل.<br>
      • الأحاديث وشرحها من <b>موسوعة الأحاديث النبوية المترجمة (HadeethEnc.com)</b> — مع الحكم والعزو والمرجع.<br>
      • التلاوات من <b>mp3quran.net</b> (روابط مباشرة).<br>
      • الدروس من قنوات أصحابها على يوتيوب (عرض رسمي فقط).</p>
    </div>
    <div class="card" style="margin-top:10px">
      <h4 style="margin:0 0 8px;color:var(--gold)">عن التطبيق</h4>
      <p class="note">تطبيق لقراءة القرآن والبحث فيه، والاطلاع على الأحاديث النبوية مع أحكامها وشروحها ومراجعها، والدروس. لا يعرض نصًا دينيًا مولّدًا أو معدّلًا، وكل نص يُعرض بمرجعه.</p>
    </div>
    <p class="note" style="text-align:center;margin-top:16px" id="verLine">…</p>`;
  ensureManifest().then(m=>{
    const v = (window.QuranApp && window.QuranApp.versionCode) ? ` · نسخة التطبيق ${window.QuranApp.versionCode()}` : '';
    $('#verLine').textContent = `البيانات: ${m.version||''} · ${m.counts.ayahs} آية · ${m.counts.hadiths} حديث${v}`;
    fetch('version.json?t=' + Date.now()).then(r=>r.json()).then(j=>{
      const line = $('#verLine'); if(line) line.textContent += ` · إصدار المنصة ${j.versionName||''} (${j.versionCode||''})`;
    }).catch(()=>{});
  }).catch(()=>{});
}

/* ---------- البحث بالصوت ---------- */
/* ---------- فهم الأمر الصوتي: "شغّل سورة البقرة بصوت الشيخ ياسر الدوسري" ---------- */
const VOICE_CMD = /(?:^|\s)(?:شغل|تشغيل|سمعني|ابدا|افتح|اقرا|play)(?:\s|$)/;
const VOICE_STOP = ['شغل','تشغيل','سمعني','ابدا','افتح','اقرا','ابحث','ابحثي','دور','لي','لو سمحت','من فضلك','بصوت','صوت','الشيخ','شيخ','القارئ','قارئ','سوره','تلاوه','القران','بحث','عن','علي','في','play','surah'];
function voiceQueryText(t){
  let s = ' ' + strictNorm(t) + ' ';
  for(const w of VOICE_STOP){ const nw = strictNorm(w); if(nw) s = s.split(' ' + nw + ' ').join(' '); }
  return s.replace(/\s+/g,' ').trim();
}
async function findSurahByName(nq){
  const list = await ensureSurahs();
  const padded = ' ' + nq + ' ';
  let best = null;
  for(const s of list){
    const nm = strictNorm(s.name_ar);
    if(!nm) continue;
    if(padded.includes(' ' + nm + ' ') && (!best || nm.length > best.len)) best = { s, len: nm.length };
  }
  if(best) return best.s;
  const m = nq.match(/(?:سوره|سورة)\s*(?:رقم\s*)?(\d{1,3})/);
  if(m){ const id = +m[1]; if(id>=1 && id<=114) return list.find(x=>x.id===id) || null; }
  return null;
}
window.handleVoiceText = async (raw)=>{
  const nq = strictNorm(raw);
  toast('سمعت: ' + raw);
  let surah = null;
  try{ surah = await findSurahByName(nq); }catch(e){}
  let rec = null;
  try{ await ensureReciters(); rec = detectReciter(nq); }catch(e){}
  const wantsPlay = VOICE_CMD.test(' ' + nq + ' ') || /بصوت|صوت الشيخ/.test(nq);
  if(surah){
    if(rec) localStorage.setItem('reciter', rec.id);
    location.hash = '#/surah/' + surah.id;
    toast((wantsPlay ? 'هشغّل ' : 'هفتح ') + 'سورة ' + surah.name_ar + (rec ? ' بصوت ' + rec.name : ''));
    if(wantsPlay){
      setTimeout(()=>{ window.startSurahAudio(surah.id, surah.name_ar, rec ? rec.id : null).catch(()=>{}); }, 800);
    }
    return;
  }
  if(rec && wantsPlay){
    localStorage.setItem('reciter', rec.id);
    const cur = (location.hash.match(/#\/surah\/(\d+)/)||[])[1];
    if(cur){
      const list = await ensureSurahs();
      const s = list.find(x=>x.id===+cur);
      location.hash = '#/surah/' + cur + '?a=1';
      setTimeout(()=>{ window.startSurahAudio(+cur, s?s.name_ar:'', rec.id).catch(()=>{}); }, 800);
      toast('هشغّل بصوت ' + rec.name);
      return;
    }
    toast('اخترت ' + rec.name + ' — افتح سورة وشغّلها');
    return;
  }
  const q = voiceQueryText(raw);
  if(!q){ toast('مقدرتش أفهم الطلب، جرّب تاني'); return; }
  const box = document.getElementById('q');
  if(box){ box.value = q; }
  location.hash = '#/search?q=' + encodeURIComponent(q);
};

window.startVoiceSearch = ()=>{
  // في التطبيق: الميك الأصلي أولًا (بيطلب الصلاحية ويرجّع النص للصفحة)
  if(window.QuranNative && window.QuranNative.listen){ try{ window.QuranNative.listen(); }catch(e){} return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ toast('البحث بالصوت مش متاح في المتصفح ده — استخدم كروم أو تطبيق الأندرويد'); return; }
  try{
    const r = new SR();
    r.lang = 'ar-EG'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e)=>{ window.handleVoiceText(e.results[0][0].transcript); };
    r.onerror = ()=>toast('مقدرتش أسمعك، جرّب تاني');
    r.onstart = ()=>toast('اتكلم الآن…');
    r.start();
  }catch(e){ toast('تعذّر تشغيل الميكروفون'); }
};
window.__onVoiceResult = (text)=>{ window.handleVoiceText(text); };
const micBtn = document.getElementById('micBtn');
if(micBtn) micBtn.onclick = ()=> window.startVoiceSearch();

/* ---------- تحميل التلاوة ---------- */
window.downloadSurah = async (sid, nameAr, recId)=>{
  const recs = await ensureReciters();
  const rec = recs.reciters.find(r=>r.id===(recId||localStorage.getItem('reciter'))) || recs.reciters.find(r=>r.id===recs.default);
  if(rec && !recHasSurah(rec, sid)){ toast(UNAVAIL_NOTE); return; }
  const url = audioUrl(rec, sid);
  const btn = document.getElementById('dlBtn');
  const setLabel = (t)=>{ if(btn) btn.textContent = t; };
  if(window.QuranNative && window.QuranNative.download){
    try{ window.QuranNative.download(url, 'quran-' + String(sid).padStart(3,'0') + '-' + (rec?rec.id:'') + '.mp3'); toast('بيتحمّل في مجلد التنزيلات'); }
    catch(e){ toast('تعذّر التحميل'); }
    return;
  }
  try{
    setLabel('تحميل… 0%');
    const res = await fetch(url);
    if(!res.ok) throw new Error('http ' + res.status);
    const total = +res.headers.get('content-length') || 0;
    const reader = res.body.getReader();
    const chunks = []; let got = 0;
    while(true){
      const { done, value } = await reader.read();
      if(done) break;
      chunks.push(value); got += value.length;
      if(total) setLabel('تحميل… ' + Math.round(got/total*100) + '%');
    }
    const blob = new Blob(chunks, { type:'audio/mpeg' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'surah-' + String(sid).padStart(3,'0') + '-' + (rec.name||'reciter') + '.mp3';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 8000);
    setLabel('تم التحميل ✓');
    if(window.QuranNative && window.QuranNative.download) window.QuranNative.download(url, a.download);
  }catch(e){
    setLabel('تحميل');
    toast('تعذّر التحميل — هيفتح في تاب جديد');
    window.open(url, '_blank');
  }
};

/* ---------- PWA: service worker + تثبيت ---------- */
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); });
}
let deferredPrompt = null;
const isStandalone = ()=> window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
window.addEventListener('beforeinstallprompt', (e)=>{
  e.preventDefault(); deferredPrompt = e;
  const c = document.getElementById('installCard'); if(c) c.style.display = 'block';
});
window.addEventListener('appinstalled', ()=>{
  deferredPrompt = null;
  const c = document.getElementById('installCard'); if(c) c.style.display = 'none';
  toast('تم تثبيت التطبيق');
});
window.installApp = async ()=>{
  if(deferredPrompt){
    deferredPrompt.prompt();
    try{ await deferredPrompt.userChoice; }catch(e){}
    deferredPrompt = null;
    return;
  }
  toast('من قائمة المتصفح: ⋮ ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»');
};

window.cacheHadithOffline = async ()=>{
  if(!('serviceWorker' in navigator)){ toast('المتصفح مش بيدعم الأوفلاين'); return; }
  const reg = await navigator.serviceWorker.ready;
  const note = document.getElementById('offlineNote');
  const ch = new MessageChannel();
  ch.port1.onmessage = (ev)=>{
    const d = ev.data||{};
    if(note) note.textContent = 'بنزّل الأحاديث… ' + d.done + '/' + d.total;
    if(d.finished){ toast('تم تحميل الأحاديث للأوفلاين'); if(note) note.textContent = 'الأحاديث متاحة أوفلاين ✓'; }
  };
  reg.active && reg.active.postMessage({type:'cache-hadith'}, [ch.port2]);
};

/* ---------- router ---------- */
async function render(){
  const hash = location.hash || '#/';
  state.route = hash;
  const [path, qs] = hash.replace(/^#/,'').split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs||'');
  const topBox = $('#q');
  if(topBox){
    topBox.value = (parts[0]==='search') ? (params.get('q')||'') : '';
    if(parts[0]==='search'){ topBox.oninput = null; }
    else {
      topBox.oninput = ()=>{
        clearTimeout(window.__hq);
        window.__hq = setTimeout(()=>{
          const v = topBox.value.trim();
          if(v.length < 2) return;
          location.hash = '#/search?q=' + encodeURIComponent(v);
        }, 300);
      };
    }
  }
  document.querySelectorAll('#tabbar button').forEach(b=>{
    const r = b.dataset.route;
    const on = (r==='#/'&&parts.length===0) || (r!=='#/'&&('#'+path).startsWith(r));
    b.classList.toggle('on', on);
  });
  window.scrollTo({top:0});
  try{
    if(parts.length===0) return await viewHome();
    if(parts[0]==='quran') return await viewQuran();
    if(parts[0]==='surah'){ const a = params.get('a'); return await viewSurah(+parts[1], a?+a:0); }
    if(parts[0]==='search') return await viewSearch(params.get('q')||'');
    if(parts[0]==='hadith' && parts[1]) return await viewHadithDetail(parts[1]);
    if(parts[0]==='hadith') return await viewHadith();
    if(parts[0]==='lessons') return await viewLessons();
    if(parts[0]==='lesson' && parts[1]) return await viewLesson(parts[1]);
    if(parts[0]==='khawatir') return await viewKhawatir();
    if(parts[0]==='adhkar') return await viewAdhkar();
    if(parts[0]==='tasbih') return viewTasbih();
    if(parts[0]==='more') return viewMore();
    return await viewHome();
  }catch(e){
    console.error(e);
    main.innerHTML = `<div class="empty">حدث خطأ في التحميل.<br><button class="btn ghost" onclick="location.reload()">إعادة المحاولة</button></div>`;
  }
}
document.querySelectorAll('#tabbar button').forEach(b=> b.onclick = ()=>{ const r=b.dataset.route; if(location.hash===r) render(); else location.hash=r; });
const topSearch = $('#topSearch');
if(topSearch) topSearch.onsubmit = e=>{ e.preventDefault(); const v=$('#q').value.trim(); if(v) location.hash = '#/search?q='+encodeURIComponent(v); };
window.addEventListener('hashchange', render);
render();

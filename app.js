'use strict';
/* الواجهة — تستخدم js/quran-static.js كعميل البيانات والبحث (quran-static v5) */
const $ = (s, r=document) => r.querySelector(s);
const el = (t, cls, html) => { const e=document.createElement(t); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e; };
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const main = $('#main');
const norm = (s) => QuranStatic.normalize(s);

const client = QuranStatic.createClient({ baseUrl: 'data/' });
const state = { manifest:null, surahs:null, config:null, lessons:null, route:'', chunkMap:null, catMap:null };


async function getJSON(rel){
  const r = await fetch('data/' + rel, { cache:'default' });
  if(!r.ok) throw new Error(rel + ' ' + r.status);
  return r.json();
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

/* ---------- last read ---------- */
const getLast = ()=>JSON.parse(localStorage.getItem('lastRead')||'null');
function setLast(s,a,name){ localStorage.setItem('lastRead', JSON.stringify({s,a,name})); }

function toast(msg){
  const t = el('div','', esc(msg));
  t.style.cssText='position:fixed;bottom:88px;left:50%;transform:translateX(-50%);background:var(--primary);color:#fff;padding:8px 16px;border-radius:12px;font-size:13px;z-index:99;box-shadow:var(--shadow)';
  document.body.appendChild(t); setTimeout(()=>t.remove(), 1700);
}
function loading(msg, pct){
  main.innerHTML = `<div class="loader"><span class="spin"></span>${esc(msg)}</div>` + (pct!=null?`<div class="progress"><i style="width:${pct}%"></i></div>`:'');
}

/* ---------- shared data ---------- */
async function ensureManifest(){
  if(!state.manifest) state.manifest = await getJSON('manifest.json');
  return state.manifest;
}
async function ensureSurahs(){
  if(!state.surahs) state.surahs = await client.getSurahs();
  return state.surahs;
}
async function ensureConfig(){
  if(!state.config) state.config = await getJSON('search-config.json');
  return state.config;
}
async function ensureHadithMap(){
  if(state.chunkMap && state.catMap) return;
  const m = await getJSON('search/parts/hd-map.json');
  state.chunkMap = m.chunks; state.catMap = m.cats; state.hadithPages = m.pages;
}

/* ---------- sharded index search ---------- */
const shardCache = new Map();
function loadShard(file){
  if(!shardCache.has(file)) shardCache.set(file, getJSON('search/parts/' + file));
  return shardCache.get(file);
}
async function scanParts(group, onEntries, onProgress, stopWhen){
  const meta = await getJSON('search/parts/parts.json');
  const files = meta[group].parts;
  const BATCH = 4;
  for(let i=0;i<files.length;i+=BATCH){
    const batch = files.slice(i, i+BATCH);
    const loaded = await Promise.all(batch.map(loadShard));
    for(const part of loaded) onEntries(part.entries);
    if(onProgress) onProgress(Math.min(i+BATCH, files.length), files.length);
    if(stopWhen && stopWhen()) return;
  }
}

/* ---------- cards ---------- */
function surahCard(s){
  return `<a class="surah" href="#/surah/${s.id}"><div class="num">${s.id}</div><div class="nm"><b>${esc(s.name_ar)}</b><span>${s.ayah_count} آية</span></div><div class="cnt">›</div></a>`;
}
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
        <div>
          <div style="font-size:13px;color:var(--muted)">أهلاً بك</div>
          <div style="font-size:19px;font-weight:700">اقرأ وابحث في القرآن والأحاديث</div>
        </div>
        <div style="font-size:30px;color:var(--gold)">۞</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b id="stAyahs">${c.ayahs||6236}</b><span>آية</span></div>
      <div class="stat"><b id="stHadith">${c.hadiths||3573}</b><span>حديث</span></div>
      <div class="stat"><b>${c.surahs||114}</b><span>سورة</span></div>
    </div>
    <div id="contCard"></div>
    <div class="section-title"><h2>السور</h2><a href="#/quran">الكل</a></div>
    <div class="list surahs">${surahs.slice(0,6).map(surahCard).join('')}</div>
    <div class="section-title"><h2>المزيد</h2></div>
    <div class="grid2">
      <a class="card" href="#/hadith"><div style="font-weight:700">الأحاديث</div><div class="muted">${c.hadiths||3573} حديث · ${c.hadith_categories||493} باب</div></a>
      <a class="card" href="#/lessons"><div style="font-weight:700">الدروس</div><div class="muted">${c.lessons||27} درسًا</div></a>
    </div>
    <p class="note" style="margin-top:18px">المصادر: نص القرآن من Tanzil.net (رخصة CC BY 3.0)، والأحاديث من موسوعة الأحاديث النبوية المترجمة HadeethEnc.com — بدون أي تعديل على النصوص.</p>`;
  const l = getLast();
  if(l){
    $('#contCard').innerHTML = `<div class="card" style="margin-top:10px"><div class="cont"><div><div class="muted">متابعة القراءة</div><div style="font-weight:700">سورة ${esc(l.name)} — الآية ${l.a}</div></div><button class="btn" onclick="location.hash='#/surah/${l.s}?a=${l.a}'">افتح</button></div></div>`;
  }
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
    const q = norm(e.target.value);
    const rows = surahs.filter(s=>!q || norm(s.name_ar).includes(q) || String(s.id)===q);
    $('#surahsAll').innerHTML = rows.length? rows.map(surahCard).join('') : '<div class="empty">لا توجد سورة بهذا الاسم</div>';
  };
}

/* ---------- surah view ---------- */
async function viewSurah(n, anchor){
  loading('جاري تحميل السورة…');
  const s = await client.getSurah(n);
  if(!s || !s.ayahs){ main.innerHTML='<div class="empty">السورة غير موجودة</div>'; return; }
  setLast(s.surah_id, anchor||1, s.name_ar);
  window.__surah = s;
  const showBasmala = s.surah_id!==1 && s.surah_id!==9 && s.basmala_heading;
  main.innerHTML = `
    <div class="crumb"><button onclick="location.hash='#/quran'">‹ السور</button><span>سورة ${esc(s.name_ar)}</span></div>
    <div class="card" style="text-align:center;margin-bottom:12px">
      <div style="font-size:22px;font-weight:700">سورة ${esc(s.name_ar)}</div>
      <div class="muted">${s.ayah_count} آية · ${esc(s.text_source||'tanzil')}</div>
    </div>
    ${showBasmala?`<div class="basmala">${esc(s.basmala_heading)}</div>`:''}
    <div class="card" id="ayahs">${s.ayahs.map(a=>`
      <div class="ayah" id="a${a.ayah}">
        <div class="ayah-top"><div class="ayah-no">${a.ayah}</div></div>
        <div class="ayah-txt">${esc(a.display_text||a.text)}</div>
        <div class="ayah-actions">
          <button class="mini" onclick="copyAyah(${s.surah_id},${a.ayah})">نسخ</button>
          <button class="mini" onclick="shareAyah(${s.surah_id},${a.ayah})">مشاركة</button>
        </div>
      </div>`).join('')}</div>
    <div class="cont" style="margin-top:14px">
      ${s.surah_id>1?`<button class="btn ghost" onclick="location.hash='#/surah/${s.surah_id-1}'">‹ السابقة</button>`:'<span></span>'}
      ${s.surah_id<114?`<button class="btn" onclick="location.hash='#/surah/${s.surah_id+1}'">التالية ›</button>`:'<span></span>'}
    </div>`;
  if(anchor) setTimeout(()=>{ const t=$('#a'+anchor); if(t) t.scrollIntoView({block:'center'}); },60);
}
function ayahText(sn, an){
  const s = window.__surah && window.__surah.surah_id===sn ? window.__surah : null;
  const a = s ? s.ayahs.find(x=>x.ayah===an) : null;
  if(!a) return null;
  return { txt: (a.display_text||a.text), label: `[سورة ${s.name_ar} — الآية ${an}]` };
}
window.copyAyah = (sn,an)=>{ const t=ayahText(sn,an); if(!t) return; navigator.clipboard?.writeText(`${t.txt}\n\n${t.label}`); toast('تم النسخ'); };
window.shareAyah = (sn,an)=>{ const t=ayahText(sn,an); if(!t) return; const txt=`${t.txt}\n\n${t.label}`;
  if(navigator.share) navigator.share({text:txt}).catch(()=>{}); else { navigator.clipboard?.writeText(txt); toast('تم النسخ للمشاركة'); } };

/* ---------- search ---------- */
function hl(text, words){
  if(!words || !words.length) return esc(text);
  const raw = String(text||'').split(/\s+/);
  return raw.map(w=>{
    const nw = norm(w);
    return words.some(t=> nw.includes(t)) ? `<mark>${esc(w)}</mark>` : esc(w);
  }).join(' ');
}

async function viewSearch(q){
  q = (q||'').trim();
  main.innerHTML = `<div class="section-title"><h2>البحث</h2></div>
    <div class="card"><div class="muted" style="margin-bottom:6px">اكتب كلمة أو جزء من آية أو حديث، أو جملة طبيعية زي «آية عن الصبر»</div>
    <input id="sq" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--line);background:transparent;font:inherit" value="${esc(q)}" placeholder="مثال: الصبر، إنما الأعمال، آية الكرسي، سورة الكهف">
    <div class="chips" style="margin-top:10px">
      <button class="chip on" data-scope="all">الكل</button>
      <button class="chip" data-scope="quran">القرآن</button>
      <button class="chip" data-scope="hadith">الأحاديث</button>
    </div></div>
    <div id="sres" style="margin-top:14px"></div>`;
  let scope = 'all', token = 0;

  const run = async ()=>{
    const my = ++token;
    const term = $('#sq').value.trim();
    if(term.length<2){ $('#sres').innerHTML='<div class="empty">اكتب حرفين على الأقل</div>'; return; }
    $('#sres').innerHTML = '<div class="loader"><span class="spin"></span>جاري البحث…</div>';
    const cfg = await ensureConfig();
    const p = QuranStatic.parseQuery(term, cfg);
    const words = p.normalized.split(' ').filter(w=>w.length>2);
    const quran = [], hadiths = [], surahsOut = [];
    const seen = new Set();
    let status = '';

    const paint = ()=> {
      if(my!==token) return;
      let out = '';
      if(p.intent==='hadith') out += `<div class="note" style="margin-bottom:8px">بحث في الأحاديث</div>`;
      if(surahsOut.length){
        out += `<div class="section-title"><h2>السور</h2></div>` + surahsOut.map(s=>`<a class="result" href="#/surah/${s.id}"><div class="src">سورة ${esc(s.name_ar)}</div><div class="tx">${s.ayah_count} آية</div></a>`).join('');
      }
      if(scope!=='hadith'){
        out += `<div class="section-title"><h2>القرآن</h2><span class="muted">${quran.length} نتيجة</span></div>`;
        out += quran.length ? quran.map(r=>`<a class="result" href="#/surah/${r.surah_id}?a=${r.ayah}"><div class="src">سورة ${esc(r.surah_name_ar)} — الآية ${r.ayah}</div><div class="tx">${hl(r.display_text||r.text, words)}</div></a>`).join('') : '<div class="empty">لا نتائج في القرآن</div>';
      }
      if(scope!=='quran'){
        out += `<div class="section-title"><h2>الأحاديث</h2><span class="muted">${hadiths.length} نتيجة</span></div>`;
        out += hadiths.length ? hadiths.map(h=>`<a class="result" href="#/hadith/${esc(h.provider_id)}"><div class="src">${esc(h.grade||'')}${h.attribution?' · '+esc(h.attribution):''}</div><div class="tx hadith-tx">${hl(h.text, words)}</div></a>`).join('') : '<div class="empty">لا نتائج في الأحاديث</div>';
      }
      out += status ? `<div class="note" style="text-align:center;margin-top:10px">${esc(status)}</div>` : '';
      $('#sres').innerHTML = out;
    };

    const addAyah = async (ref, sn) => {
      if(quran.length>=15 || seen.has(ref)) return;
      seen.add(ref);
      const a = await client.getAyah(ref);
      if(a && quran.length<15) quran.push(a);
    };

    // 1) intent: ayah reference / surah
    if(p.ayah_ref) await addAyah(p.ayah_ref, p.surah_id);
    else if(p.surah_id && scope!=='hadith'){
      const s = (await ensureSurahs()).find(x=>x.id===p.surah_id);
      if(s) surahsOut.push(s);
    }
    // 2) topics (الصبر، الرزق، الحزن، الطمأنينة…)
    for(const t of p.topics){
      for(const ref of (cfg.topics[t]||[])) await addAyah(ref);
    }
    paint();

    // 3) hadith text search (sharded)
    if(scope!=='quran'){
      const hw = p.normalized.replace(/^(حديث|احاديث) /,'').split(' ').filter(w=>w.length>2);
      if(hw.length){
        const scored = [];
        let strong = 0;
        await scanParts('hadith', (entries)=>{
          for(const e of entries){
            let hits=0; for(const w of hw) if(e.n.includes(w)) hits++;
            if(hits){ scored.push({hits, len:e.n.length, e}); if(hits===hw.length) strong++; }
          }
        }, (done,total)=>{ if(my===token){ status = `بنبحث في الأحاديث… ${done}/${total}`; paint(); } }, ()=> strong>=14);
        scored.sort((a,b)=> b.hits-a.hits || a.len-b.len);
        const top = scored.slice(0,12);
        await ensureHadithMap();
        const pages = [...new Set(top.map(t=>state.chunkMap[String(t.e.provider_id)]).filter(Boolean))];
        const byId = new Map();
        for(const pg of pages){
          const data = await getJSON('search/parts/' + pg);
          for(const h of data.hadiths) byId.set(String(h.provider_id), h);
        }
        for(const t of top){
          const h = byId.get(String(t.e.provider_id));
          if(h && h.complete!==false) hadiths.push(h);
        }
        status='';
        paint();
      }
    }

    // 4) quran text search (sharded) when nothing found by intent/topic
    if(scope!=='hadith' && quran.length===0 && words.length){
      const hits = [];
      await scanParts('quran', (entries)=>{
        for(const e of entries){
          if(hits.length>=15) continue;
          const phrase = p.normalized;
          if(e.n.includes(phrase) || words.every(w=>e.n.includes(w))) hits.push(e);
        }
      }, (done,total)=>{ if(my===token){ status = `بنبحث في القرآن… ${done}/${total}`; paint(); } });
      for(const e of hits.slice(0,15)) await addAyah(e.ref);
      status=''; paint();
    }

    if(my!==token) return;
    if(!quran.length && !hadiths.length && !surahsOut.length){
      $('#sres').innerHTML = `<div class="empty">مفيش نتائج لـ«${esc(term)}».<br>جرّب كلمة واحدة أو اسم سورة.</div>`;
    }
  };

  document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{
    scope = b.dataset.scope;
    document.querySelectorAll('[data-scope]').forEach(x=>x.classList.toggle('on', x===b));
    run();
  });
  $('#sq').oninput = ()=>{ clearTimeout(window.__st); window.__st = setTimeout(run, 350); };
  run();
}

/* ---------- hadith browse ---------- */
async function viewHadith(){
  loading('جاري تحميل الأحاديث…');
  const [cats, man] = await Promise.all([client.hadithCategories(), ensureManifest()]);
  const top = cats.filter(c=>!c.parent_id).slice(0,12);
  main.innerHTML = `
    <div class="section-title"><h2>الأحاديث</h2><span class="muted">${(man.counts||{}).hadiths||3573} حديث</span></div>
    <div class="searchbar" style="margin:0 0 10px;background:var(--card);border:1px solid var(--line)">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="hq" placeholder="ابحث في نص الأحاديث" autocomplete="off">
    </div>
    <div class="chips" id="hcats"><button class="chip on" data-cat="">الكل</button>${top.map(c=>`<button class="chip" data-cat="${esc(c.id)}">${esc(c.title)}</button>`).join('')}</div>
    <div class="list" id="hlist" style="margin-top:12px"><div class="loader"><span class="spin"></span>جاري التحميل…</div></div>
    <div style="text-align:center;margin-top:14px"><button class="btn ghost" id="more" style="display:none">المزيد</button></div>`;
  let pageIdx = 0, rows = [], cat = null, q = '', done = false;
  const render = ()=>{
    $('#hlist').innerHTML = rows.length ? rows.slice(0,100).map(hadithCard).join('') : '<div class="empty">لا نتائج</div>';
    $('#more').style.display = (!done && rows.length<=100) ? 'inline-block':'none';
  };
  const loadNext = async ()=>{
    if(done) return;
    await ensureHadithMap();
    const pages = state.hadithPages;
    while(pageIdx < pages.length){
      const data = await getJSON('search/parts/' + pages[pageIdx]);
      pageIdx++;
      const add = data.hadiths.filter(h=>{
        if(h.complete===false) return false;
        if(cat && !(h.categories||[]).includes(String(cat))) return false;
        if(q && !(norm(h.text).includes(q) || norm(h.title||'').includes(q))) return false;
        return true;
      });
      rows = rows.concat(add);
      if(rows.length>=20 || pageIdx>=pages.length) break;
    }
    if(pageIdx>=pages.length) done = true;
    render();
  };
  $('#more').onclick = ()=>loadNext();
  $('#hq').oninput = e=>{ q = norm(e.target.value); rows=[]; pageIdx=0; done=false; $('#hlist').innerHTML='<div class="loader"><span class="spin"></span>جاري البحث…</div>'; loadNext(); };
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
  const data = await getJSON('search/parts/' + page);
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
      <button class="btn ghost" onclick="copyHadith()">نسخ الحديث</button>
      <button class="btn ghost" onclick="shareHadith()">مشاركة</button>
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
  const cats = data.categories || [];
  main.innerHTML = `
    <div class="section-title"><h2>الدروس</h2><span class="muted">${data.lessons.length} درسًا</span></div>
    <div class="chips" id="lcats"><button class="chip on" data-c="">الكل</button>${cats.map(c=>`<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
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
      <div style="position:relative;padding-top:56.25%;margin-top:12px;border-radius:14px;overflow:hidden;background:#000">
        <iframe src="${esc(l.embed_url)}" title="${esc(l.title)}" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>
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

/* ---------- more ---------- */
function viewMore(){
  main.innerHTML = `
    <div class="section-title"><h2>المزيد</h2></div>
    <div class="grid2">
      <a class="card" href="#/lessons"><div style="font-weight:700">الدروس</div><div class="muted">فيديوهات من يوتيوب الرسمي</div></a>
      <a class="card" href="#/khawatir"><div style="font-weight:700">خواطر</div><div class="muted">كلمات قصيرة</div></a>
    </div>
    <div class="card" style="margin-top:10px">
      <div class="cont"><div><b>الوضع الليلي</b><div class="muted">تبديل بين الفاتح والداكن</div></div><button class="btn ghost" onclick="document.getElementById('themeBtn').click()">تبديل</button></div>
    </div>
    <div class="card" style="margin-top:10px">
      <h4 style="margin:0 0 8px;color:var(--gold)">المصادر والتراخيص</h4>
      <p class="note">• نص القرآن الكريم من <b>Tanzil.net</b> — رخصة CC BY 3.0، يُستخدم كما هو دون تعديل.<br>
      • الأحاديث وشرحها من <b>موسوعة الأحاديث النبوية المترجمة (HadeethEnc.com)</b> — مع الحكم والعزو والمرجع.<br>
      • الدروس من قنوات أصحابها على يوتيوب (عرض رسمي فقط).<br>
      • البيانات كلها ملفات ثابتة؛ البحث يعمل محليًا بدون إنترنت بعد فتح الموقع مرة.</p>
    </div>
    <div class="card" style="margin-top:10px">
      <h4 style="margin:0 0 8px;color:var(--gold)">عن التطبيق</h4>
      <p class="note">تطبيق لقراءة القرآن والبحث فيه، والاطلاع على الأحاديث النبوية مع أحكامها وشروحها ومراجعها، والدروس. لا يعرض نصًا دينيًا مولّدًا أو معدّلًا، وكل نص يُعرض بمرجعه.</p>
    </div>
    <p class="note" style="text-align:center;margin-top:16px" id="verLine">…</p>`;
  ensureManifest().then(m=>{
    const v = (window.QuranApp && window.QuranApp.versionCode) ? ` · نسخة التطبيق ${window.QuranApp.versionCode()}` : '';
    $('#verLine').textContent = `بيانات: ${m.version||''} · ${(m.counts||{}).ayahs||6236} آية · ${(m.counts||{}).hadiths||3573} حديث${v}`;
  }).catch(()=>{});
}

/* ---------- router ---------- */
async function render(){
  const hash = location.hash || '#/';
  state.route = hash;
  const [path, qs] = hash.replace(/^#/,'').split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs||'');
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

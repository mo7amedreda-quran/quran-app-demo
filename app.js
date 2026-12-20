"use strict";
const CFG = window.QURAN_SITE_CONFIG || { apiBaseUrl: "", endpoints: {} };
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem("qsite:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("qsite:" + k, JSON.stringify(v)); } catch {} }
};

/* ---------- التنقل ---------- */
function goto(view) {
  $$(".view").forEach((v) => v.classList.toggle("on", v.id === "view-" + view));
  $$(".bottombar button").forEach((b) => b.classList.toggle("on", b.dataset.goto === view));
  window.scrollTo({ top: 0 });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-goto]");
  if (b) goto(b.dataset.goto);
});
$("#nightBtn").addEventListener("click", () => {
  document.body.classList.toggle("night");
  store.set("night", document.body.classList.contains("night"));
});
if (store.get("night", false)) document.body.classList.add("night");

/* ---------- حالة الـAPI ---------- */
$("#apiState").textContent = CFG.apiBaseUrl
  ? "متصل بالـAPI: " + CFG.apiBaseUrl
  : "وضع معاينة محلي: الواجهة شغالة ببيانات تجريبية، والربط الحقيقي على عقد Teto. مفيش أي نص ديني معروض من عندنا.";

/* ---------- البحث ---------- */
const suggestions = ["آية عن الصبر", "حديث عن النية", "تفسير سورة الكهف", "أذكار الصباح"];
$("#suggestChips").innerHTML = suggestions.map((s) => `<button type="button" class="chip">${esc(s)}</button>`).join("");
$("#suggestChips").addEventListener("click", (e) => {
  if (e.target.classList.contains("chip")) { $("#searchInput").value = e.target.textContent; $("#searchForm").requestSubmit(); }
});
let searchTab = "quran";
$$("#resultsCard .tab").forEach((t) => t.addEventListener("click", () => {
  $$("#resultsCard .tab").forEach((x) => x.classList.toggle("on", x === t));
  searchTab = t.dataset.tab;
  runSearch($("#searchInput").value.trim());
}));
$("#searchForm").addEventListener("submit", (e) => { e.preventDefault(); runSearch($("#searchInput").value.trim()); });

async function runSearch(q) {
  const card = $("#resultsCard"), box = $("#results");
  card.hidden = false;
  if (!q) { box.innerHTML = `<p class="muted">اكتب كلمة البحث الأول.</p>`; return; }
  if (!CFG.apiBaseUrl) {
    box.innerHTML = `<div class="placeholder">لا نتيجة موثقة معروضة في وضع المعاينة — البحث الحقيقي هيشتغل أول ما يتربط API ‏Teto، وكل نتيجة هتظهر بمرجعها ومصدرها. مفيش إجابة متولّدة.</div>`;
    return;
  }
  box.innerHTML = `<p class="muted">جاري البحث…</p>`;
  try {
    const url = `${CFG.apiBaseUrl}${CFG.endpoints.search}?q=${encodeURIComponent(q)}&type=${searchTab}`;
    const res = await fetch(url);
    const data = await res.json();
    const items = data.results || [];
    if (!items.length) { box.innerHTML = `<div class="placeholder">لا نتيجة موثقة لبحثك في المصادر المعتمدة.</div>`; return; }
    box.innerHTML = items.map((r) => {
      // بوابة الحديث: من غير حكم + مصدر + رابط لا يُعرض
      if (searchTab === "hadith" && !(r.grade && r.source && r.url)) return "";
      return `<div class="item"><div>${esc(r.text)}</div>
        ${r.translation_en ? `<div class="muted" dir="ltr" style="text-align:left">${esc(r.translation_en)}</div>` : ""}
        <div class="src">${esc(r.reference || "")} — المصدر: ${esc(r.source || "")}${r.grade ? " — الحكم: " + esc(r.grade) : ""}${r.url ? ` — <a href="${esc(r.url)}" target="_blank" rel="noopener">الرابط</a>` : ""}</div></div>`;
    }).join("") || `<div class="placeholder">لا نتيجة موثقة مكتملة البيانات.</div>`;
  } catch {
    box.innerHTML = `<div class="placeholder">تعذر الوصول للـAPI دلوقتي. جرّب تاني بعد شوية.</div>`;
  }
}

/* البحث بالصوت */
$("#voiceBtn").addEventListener("click", () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $("#apiState").textContent = "البحث بالصوت مش مدعوم في المتصفح ده — اكتب البحث بدل كده."; return; }
  const rec = new SR();
  rec.lang = "ar-EG";
  rec.onresult = (ev) => { $("#searchInput").value = ev.results[0][0].transcript; $("#voiceHint").hidden = false; $("#searchInput").focus(); };
  rec.onerror = () => { $("#apiState").textContent = "مقدرناش نسمع الصوت، جرّب تاني أو اكتب البحث."; };
  rec.start();
});

/* ---------- المصحف / استكمال القراءة ---------- */
const surahNames = ["الفاتحة","البقرة","آل عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس","هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه","الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم","لقمان","السجدة","الأحزاب","سبأ","فاطر","يس","الصافات","ص","الزمر","غافر","فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق","الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة","الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج","نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبأ","النازعات","عبس","التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد","الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات","القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر","المسد","الإخلاص","الفلق","الناس"];
$("#surahSelect").innerHTML = surahNames.map((n, i) => `<option value="${i + 1}">${i + 1} — ${n}</option>`).join("");
function renderResume() {
  const pos = store.get("readingPos", null);
  $("#resumeText").textContent = pos
    ? `آخر موضع: سورة ${surahNames[pos.surah - 1]} — اتحفظ على الجهاز ده.`
    : "لسه مفيش موضع قراءة محفوظ.";
  if (pos) $("#surahSelect").value = String(pos.surah);
  const rm = $("#resumeTextMushaf");
  if (rm) rm.textContent = pos ? `آخر موضع: سورة ${surahNames[pos.surah - 1]} — من بيانات الجهاز ده.` : "لسه مفيش موضع قراءة محفوظ.";
}
$("#savePosBtn").addEventListener("click", () => {
  store.set("readingPos", { surah: Number($("#surahSelect").value), at: Date.now() });
  renderResume();
});
renderResume();
$("#audioBtn").addEventListener("click", () => { $("#readerBox").textContent = "الصوت هيشتغل من المزوّد المعتمد عبر الـAPI أول ما يتربط، مع إمكانية تشغيل الورد كامل ورا بعض والتحميل للاستماع أوفلاين بطلب المستخدم."; });
$("#downloadBtn").addEventListener("click", () => { $("#readerBox").textContent = "التحميل أوفلاين بطلب المستخدم بس، ومن المزوّد المعتمد، وهيتفعّل مع ربط الـAPI."; });
$("#playWirdBtn").addEventListener("click", () => { $("#wirdText").textContent = "تشغيل الورد كامل ورا بعض هيتفعّل مع صوت المزوّد المعتمد عبر الـAPI."; });

/* ---------- الدروس والخواطر (بيانات تجريبية للواجهة فقط) ---------- */
let categories = store.get("categories", ["الصبر", "التوبة", "الرقائق"]);
let lessons = store.get("lessons", [
  { id: 1, title: "درس تجريبي ١ — عنوان الدرس كما هو من القناة", category: "الصبر", sheikh: "اسم الشيخ", channel: "اسم القناة", youtube: "", description: "وصف تجريبي للواجهة فقط، لحد ما الدروس الحقيقية تتضاف من لوحة الأدمن.", hidden: false },
  { id: 2, title: "درس تجريبي ٢ — عنوان الدرس كما هو من القناة", category: "الرقائق", sheikh: "اسم شيخ آخر", channel: "اسم القناة", youtube: "", description: "وصف تجريبي للواجهة فقط.", hidden: false }
]);
let khawatir = store.get("khawatir", [
  { id: 1, text: "خاطرة تجريبية قصيرة للمعاينة فقط — النصوص الحقيقية هتدخل من لوحة الأدمن وبوابة المراجعة.", hidden: false }
]);
const saveAll = () => { store.set("categories", categories); store.set("lessons", lessons); store.set("khawatir", khawatir); };

function youtubeEmbed(url) {
  const m = String(url || "").match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : "";
}
function renderFilters() {
  const cf = $("#catFilter"), sf = $("#sheikhFilter");
  const cv = cf.value, sv = sf.value;
  cf.innerHTML = `<option value="">كل الأقسام</option>` + categories.map((c) => `<option>${esc(c)}</option>`).join("");
  sf.innerHTML = `<option value="">كل الشيوخ</option>` + [...new Set(lessons.map((l) => l.sheikh))].map((s) => `<option>${esc(s)}</option>`).join("");
  cf.value = cv; sf.value = sv;
  $("#lessonCat").innerHTML = categories.map((c) => `<option>${esc(c)}</option>`).join("");
}
function renderLessons() {
  renderFilters();
  const cat = $("#catFilter").value, sh = $("#sheikhFilter").value;
  const list = lessons.filter((l) => !l.hidden && (!cat || l.category === cat) && (!sh || l.sheikh === sh));
  $("#lessonsList").innerHTML = list.length ? list.map((l) => {
    const embed = youtubeEmbed(l.youtube);
    return `<div class="card"><h3>${esc(l.title)}</h3>
      <p class="muted small">القسم: ${esc(l.category)} — الشيخ: ${esc(l.sheikh)}${l.channel ? " — القناة: " + esc(l.channel) : ""}</p>
      ${embed ? `<div class="player"><iframe src="${embed}" title="${esc(l.title)}" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
              : `<div class="placeholder">مشغّل يوتيوب الرسمي المضمّن هيظهر هنا لما يتحط رابط فيديو مفعّل التضمين من لوحة الأدمن.</div>`}
      <p class="muted">${esc(l.description || "")}</p></div>`;
  }).join("") : `<div class="card muted">مفيش دروس مطابقة للتصفية دي.</div>`;
  $("#khawatirList").innerHTML = khawatir.filter((k) => !k.hidden).map((k) =>
    `<div class="card"><p>${esc(k.text)}</p></div>`).join("") || `<div class="card muted">لسه مفيش خواطر منشورة.</div>`;
}
$("#catFilter").addEventListener("change", renderLessons);
$("#sheikhFilter").addEventListener("change", renderLessons);
$$("[data-ltab]").forEach((t) => t.addEventListener("click", () => {
  $$("[data-ltab]").forEach((x) => x.classList.toggle("on", x === t));
  $("#lessonsPane").hidden = t.dataset.ltab !== "lessons";
  $("#khawatirPane").hidden = t.dataset.ltab !== "khawatir";
}));
renderLessons();

/* ---------- المزيد: المسبحة والصيام ---------- */
let tasbih = store.get("tasbih", 0);
const renderTasbih = () => { $("#tasbihCount").textContent = tasbih; };
$("#tasbihBtn").addEventListener("click", () => {
  tasbih++;
  const goal = Number($("#tasbihGoal").value); if (goal > 0 && tasbih >= goal) { tasbih = 0; }
  store.set("tasbih", tasbih); renderTasbih();
});
$("#tasbihReset").addEventListener("click", () => { tasbih = 0; store.set("tasbih", 0); renderTasbih(); });
renderTasbih();

function hijriDay(date) {
  try {
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic", { day: "numeric" }).formatToParts(date);
    return Number(parts.find((p) => p.type === "day").value);
  } catch { return null; }
}
function renderFast() {
  const monThu = $("#fastMonThu").checked, white = $("#fastWhite").checked;
  const dayBefore = $("#fastDayBefore").checked;
  store.set("fast", { monThu, white, dayBefore });
  if (!monThu && !white) { $("#fastNext").textContent = "فعّل التذكير عشان يظهر أقرب يوم صيام."; return; }
  const fmt = new Intl.DateTimeFormat("ar-EG", { weekday: "long", day: "numeric", month: "long" });
  for (let i = 1; i <= 40; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    const isMonThu = [1, 4].includes(d.getDay());
    const isWhite = [13, 14, 15].includes(hijriDay(d));
    if ((monThu && isMonThu) || (white && isWhite)) {
      $("#fastNext").textContent = `أقرب يوم صيام: ${fmt.format(d)}${white && isWhite ? " (من الأيام البيض)" : ""}${dayBefore ? " — التنبيه قبلها بيوم مفعّل" : ""}. التذكير الفعلي هيتربط بإشعارات الموقع/التطبيق.`;
      return;
    }
  }
}
const fastSaved = store.get("fast", { monThu: false, white: false });
$("#fastMonThu").checked = !!fastSaved.monThu;
$("#fastWhite").checked = !!fastSaved.white;
$("#fastDayBefore").checked = !!fastSaved.dayBefore;
$("#fastMonThu").addEventListener("change", renderFast);
$("#fastWhite").addEventListener("change", renderFast);
$("#fastDayBefore").addEventListener("change", renderFast);
renderFast();

$$("[data-atab]").forEach((t) => t.addEventListener("click", () => {
  $$("[data-atab]").forEach((x) => x.classList.toggle("on", x === t));
  const names = { morning: "الصباح", evening: "المساء", sleep: "النوم", wake: "الاستيقاظ" };
  $("#adhkarBox").textContent = `أذكار ${names[t.dataset.atab]} هتيجي من المصدر المعتمد عبر الـAPI بعدّاد تكرار — مفيش نص مكتوب هنا من عندنا.`;
}));

/* ---------- لوحة الأدمن ---------- */
let audit = store.get("audit", []);
function logAudit(action) {
  audit.unshift({ action, at: new Date().toLocaleString("ar-EG") });
  store.set("audit", audit);
  $("#auditList").innerHTML = audit.map((a) => `<div>${esc(a.at)} — ${esc(a.action)}</div>`).join("");
}
let editingLessonId = null, editingKhId = null, editingCat = null;
function renderAdmin() {
  $("#catList").innerHTML = categories.map((c) =>
    `<div class="item row"><span style="flex:1">${esc(c)}</span><button type="button" class="ghost" data-editcat="${esc(c)}">تعديل قسم</button></div>`).join("");
  const acf = $("#adminCatFilter"), asf = $("#adminSheikhFilter");
  const acv = acf.value, asv = asf.value;
  acf.innerHTML = `<option value="">كل الأقسام</option>` + categories.map((c) => `<option>${esc(c)}</option>`).join("");
  asf.innerHTML = `<option value="">كل الشيوخ</option>` + [...new Set(lessons.map((l) => l.sheikh))].map((s) => `<option>${esc(s)}</option>`).join("");
  acf.value = acv; asf.value = asv;
  const q = ($("#adminLessonSearch").value || "").trim();
  const vis = $("#adminVisFilter").value;
  const adminList = lessons.filter((l) =>
    (!q || l.title.includes(q) || l.sheikh.includes(q)) &&
    (!acf.value || l.category === acf.value) &&
    (!asf.value || l.sheikh === asf.value) &&
    (!vis || (vis === "hidden") === !!l.hidden));
  $("#adminLessons").innerHTML = adminList.map((l) =>
    `<div class="item row"><span style="flex:1"><b>${esc(l.title)}</b> <span class="src">${esc(l.category)} — ${esc(l.sheikh)} — الحالة: ${l.hidden ? "مخفي" : "ظاهر"}</span></span>
     <button type="button" class="ghost" data-edit-lesson="${l.id}">تعديل</button>
     <button type="button" class="ghost" data-hide-lesson="${l.id}">${l.hidden ? "إظهار" : "إخفاء"}</button>
     <button type="button" class="ghost" data-del-lesson="${l.id}">حذف</button></div>`).join("") || `<p class="muted">مفيش دروس مطابقة للبحث/التصفية.</p>`;
  $("#adminKhawatir").innerHTML = khawatir.map((k) =>
    `<div class="item row"><span style="flex:1">${esc(k.text)} <span class="src">— الحالة: ${k.hidden ? "مخفية" : "ظاهرة"}</span></span>
     <button type="button" class="ghost" data-edit-kh="${k.id}">تعديل</button>
     <button type="button" class="ghost" data-hide-kh="${k.id}">${k.hidden ? "إظهار" : "إخفاء"}</button>
     <button type="button" class="ghost" data-del-kh="${k.id}">حذف</button></div>`).join("") || `<p class="muted">مفيش خواطر.</p>`;
  if (audit.length) logAuditRenderOnly();
}
function logAuditRenderOnly() {
  $("#auditList").innerHTML = audit.map((a) => `<div>${esc(a.at)} — ${esc(a.action)}</div>`).join("");
}
$("#demoAdminBtn").addEventListener("click", () => {
  $("#adminPanel").hidden = false;
  $("#loginMsg").textContent = "دي معاينة محلية ببيانات تجريبية — الدخول الحقيقي والصلاحيات من API ‏Teto.";
  renderAdmin();
});
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!CFG.apiBaseUrl) { $("#loginMsg").textContent = "الدخول الحقيقي هيشتغل أول ما يتربط API ‏Teto. استخدم المعاينة المحلية دلوقتي."; return; }
  const fd = new FormData(e.target);
  try {
    const res = await fetch(CFG.apiBaseUrl + CFG.endpoints.adminLogin, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: fd.get("username"), password: fd.get("password") })
    });
    $("#loginMsg").textContent = res.ok ? "تم الدخول." : "بيانات الدخول غير صحيحة.";
    if (res.ok) { $("#adminPanel").hidden = false; renderAdmin(); }
  } catch { $("#loginMsg").textContent = "تعذر الوصول للـAPI."; }
});
function resetLessonForm() {
  editingLessonId = null;
  $("#lessonForm").reset();
  $("#lessonFormTitle").textContent = "إضافة درس";
  $("#lessonCancel").hidden = true;
}
$("#lessonCancel").addEventListener("click", resetLessonForm);
$("#lessonForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const yt = String(fd.get("youtube") || "");
  if (!youtubeEmbed(yt)) { $("#lessonMsg").textContent = "رابط يوتيوب غير صالح أو التضمين مش مفعّل — الدرس اترفض وماتحفظش."; return; }
  const data = { title: fd.get("title"), category: fd.get("category"), sheikh: fd.get("sheikh"), youtube: yt, description: fd.get("description"), hidden: !fd.get("visible") };
  if (editingLessonId) {
    const l = lessons.find((x) => x.id === editingLessonId);
    if (l) Object.assign(l, data);
    logAudit("تعديل درس: " + data.title);
  } else {
    lessons.unshift({ id: Date.now(), channel: "", ...data });
    logAudit("إضافة درس: " + data.title);
  }
  saveAll(); renderLessons(); renderAdmin(); resetLessonForm();
  $("#lessonMsg").textContent = "اتحفظ الدرس (محليًا في المعاينة، وعلى السيرفر بعد ربط الـAPI والتحقق من التضمين هناك).";
});
["adminLessonSearch", "adminCatFilter", "adminSheikhFilter", "adminVisFilter"].forEach((id) => {
  $("#" + id).addEventListener("input", renderAdmin);
  $("#" + id).addEventListener("change", renderAdmin);
});
function resetKhForm() {
  editingKhId = null;
  $("#khawatirForm").reset();
  $("#khFormTitle").textContent = "إضافة خاطرة";
  $("#khSubmit").textContent = "إضافة للمراجعة";
  $("#khCancel").hidden = true;
}
$("#khCancel").addEventListener("click", resetKhForm);
$("#khawatirForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  if (editingKhId) {
    const k = khawatir.find((x) => x.id === editingKhId);
    if (k) { k.text = fd.get("text"); k.hidden = true; }
    logAudit("تعديل خاطرة (رجعت مخفية لبوابة المراجعة)");
  } else {
    khawatir.unshift({ id: Date.now(), text: fd.get("text"), hidden: true });
    logAudit("إضافة خاطرة للمراجعة (مخفية لحد الاعتماد)");
  }
  saveAll(); renderLessons(); renderAdmin(); resetKhForm();
});
function resetCatForm() {
  editingCat = null;
  $("#catForm").reset();
  $("#catFormLabel").textContent = "قسم جديد";
  $("#catSubmit").textContent = "إضافة قسم";
  $("#catCancel").hidden = true;
}
$("#catCancel").addEventListener("click", resetCatForm);
$("#catForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = String(new FormData(e.target).get("name") || "").trim();
  if (!name) return;
  if (editingCat) {
    if (name !== editingCat && categories.includes(name)) return;
    categories = categories.map((c) => (c === editingCat ? name : c));
    lessons.forEach((l) => { if (l.category === editingCat) l.category = name; });
    logAudit(`تعديل قسم: ${editingCat} ← ${name}`);
  } else if (!categories.includes(name)) {
    categories.push(name);
    logAudit("إضافة قسم: " + name);
  }
  saveAll(); renderLessons(); renderAdmin(); resetCatForm();
});
document.addEventListener("click", (e) => {
  const t = e.target;
  const num = (v) => Number(v);
  if (t.dataset.editcat) {
    editingCat = t.dataset.editcat;
    $("#catForm").elements.name.value = editingCat;
    $("#catFormLabel").textContent = "تعديل قسم";
    $("#catSubmit").textContent = "حفظ التعديل";
    $("#catCancel").hidden = false;
    return;
  }
  else if (t.dataset.editLesson) {
    const l = lessons.find((x) => x.id === num(t.dataset.editLesson));
    if (!l) return;
    editingLessonId = l.id;
    const f = $("#lessonForm").elements;
    f.title.value = l.title; f.category.value = l.category; f.sheikh.value = l.sheikh;
    f.youtube.value = l.youtube || ""; f.description.value = l.description || "";
    f.visible.checked = !l.hidden;
    $("#lessonFormTitle").textContent = "تعديل درس";
    $("#lessonCancel").hidden = false;
    $("#lessonForm").scrollIntoView({ behavior: "smooth" });
    return;
  }
  else if (t.dataset.editKh) {
    const k = khawatir.find((x) => x.id === num(t.dataset.editKh));
    if (!k) return;
    editingKhId = k.id;
    $("#khawatirForm").elements.text.value = k.text;
    $("#khFormTitle").textContent = "تعديل خاطرة";
    $("#khSubmit").textContent = "حفظ وإعادة للمراجعة";
    $("#khCancel").hidden = false;
    $("#khawatirForm").scrollIntoView({ behavior: "smooth" });
    return;
  }
  else if (t.dataset.hideLesson) { const l = lessons.find((x) => x.id === num(t.dataset.hideLesson)); if (l) { l.hidden = !l.hidden; logAudit((l.hidden ? "إخفاء" : "إظهار") + " درس: " + l.title); } }
  else if (t.dataset.delLesson) { const l = lessons.find((x) => x.id === num(t.dataset.delLesson)); if (!confirm(`حذف الدرس «${l ? l.title : ""}» نهائيًا؟`)) return; lessons = lessons.filter((x) => x.id !== num(t.dataset.delLesson)); logAudit("حذف درس: " + (l ? l.title : "")); }
  else if (t.dataset.hideKh) { const k = khawatir.find((x) => x.id === num(t.dataset.hideKh)); if (k) { k.hidden = !k.hidden; logAudit((k.hidden ? "إخفاء" : "إظهار") + " خاطرة"); } }
  else if (t.dataset.delKh) { if (!confirm("حذف الخاطرة دي نهائيًا؟")) return; khawatir = khawatir.filter((x) => x.id !== num(t.dataset.delKh)); logAudit("حذف خاطرة"); }
  else return;
  saveAll(); renderLessons(); renderAdmin();
});

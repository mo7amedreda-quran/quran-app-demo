/* Quran/Hadith data client v6 (app assets / static) — no server, no API keys.
 * Works in the browser (GitHub Pages, fetch of same-origin JSON) and in
 * the Android app (bundle the data/ folder as assets and pass loadJson,
 * or serve the same files inside a WebView/Capacitor and keep fetch).
 * All religious text comes verbatim from the static data files
 * (Tanzil Quran, HadeethEnc hadith). Nothing is generated here.
 */
(function (global, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else global.QuranStatic = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- Arabic normalization (same rules as API v4.1) ----
  function normalize(s) {
    return String(s || "")
      .normalize("NFC")
      .replace(/[ً-ْٰـ]/g, "")
      .replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "")
      .replace(/[^\p{L}\p{N}\s:]/gu, " ")
      .replace(/\s+/g, " ").trim();
  }

  function parseQuery(q, config) {
    const n = normalize(q);
    let intent = "read";
    for (const [name, words] of Object.entries(config.intents)) {
      if (words.some((w) => n.includes(normalize(w)))) {
        intent = name;
        if (["hadith", "tafsir", "download"].includes(name)) break;
      }
    }
    let surahId = null, ayahRef = null;
    const aliases = Object.entries(config.surah_aliases)
      .sort((a, b) => b[0].length - a[0].length);
    for (const [alias, sid] of aliases) {
      if (` ${n} `.includes(` ${alias} `)) {
        if (typeof sid === "string") { ayahRef = sid; surahId = Number(sid.split(":")[0]); }
        else surahId = sid;
        break;
      }
    }
    const reciter = config.reciters.find((r) =>
      r.aliases.some((a) => n.includes(normalize(a)))) || null;
    if (reciter && intent === "read") intent = "play";
    const topics = Object.keys(config.topics).filter((t) => n.includes(normalize(t)));
    return { raw: q, normalized: n, intent, surah_id: surahId,
             ayah_ref: ayahRef, reciter, topics };
  }

  // ---- Qibla / prayer times / fasting: local deterministic calc (v4 port) ----
  const KAABA = { lat: 21.4225, lng: 39.8262 };
  const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
  function qibla(lat, lng) {
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180))
      throw new Error("invalid_coordinates");
    const dl = rad(KAABA.lng - lng);
    const y = Math.sin(dl) * Math.cos(rad(KAABA.lat));
    const x = Math.cos(rad(lat)) * Math.sin(rad(KAABA.lat)) -
              Math.sin(rad(lat)) * Math.cos(rad(KAABA.lat)) * Math.cos(dl);
    const bearing = (deg(Math.atan2(y, x)) + 360) % 360;
    const dp = rad(KAABA.lat - lat);
    const a = Math.sin(dp / 2) ** 2 +
              Math.cos(rad(lat)) * Math.cos(rad(KAABA.lat)) * Math.sin(dl / 2) ** 2;
    return { type: "qibla", lat, lng,
             bearing_degrees_from_north: Math.round(bearing * 100) / 100,
             distance_km: Math.round(2 * 6371 * Math.asin(Math.sqrt(a)) * 10) / 10,
             method: "initial great-circle bearing to Kaaba (21.4225, 39.8262)" };
  }
  const METHODS = {
    egyptian:    { name_ar: "الهيئة المصرية العامة للمساحة", fajr_angle: 19.5, isha_angle: 17.5 },
    mwl:         { name_ar: "رابطة العالم الإسلامي", fajr_angle: 18.0, isha_angle: 17.0 },
    karachi:     { name_ar: "جامعة العلوم الإسلامية كراتشي", fajr_angle: 18.0, isha_angle: 18.0 },
    umm_al_qura: { name_ar: "أم القرى مكة", fajr_angle: 18.5, isha_minutes: 90 },
    isna:        { name_ar: "الجمعية الإسلامية لأمريكا الشمالية", fajr_angle: 15.0, isha_angle: 15.0 },
    kuwait:      { name_ar: "الكويت", fajr_angle: 18.0, isha_angle: 17.5 },
    qatar:       { name_ar: "قطر", fajr_angle: 18.0, isha_minutes: 90 },
    dubai:       { name_ar: "دبي", fajr_angle: 18.2, isha_angle: 18.2 },
  };
  function sunPosition(jd) {
    const d = jd - 2451545.0;
    const g = rad((357.529 + 0.98560028 * d) % 360);
    const q = (280.459 + 0.98564736 * d) % 360;
    const L = rad((q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) % 360);
    const e = rad(23.439 - 0.00000036 * d);
    const ra = deg(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))) / 15.0;
    const decl = deg(Math.asin(Math.sin(e) * Math.sin(L)));
    let eqt = q / 15.0 - ((ra % 24) + 24) % 24;
    if (eqt > 12) eqt -= 24;
    return { decl, eqt };
  }
  function hourAngle(lat, decl, altitude) {
    const cosH = (Math.sin(rad(altitude)) - Math.sin(rad(lat)) * Math.sin(rad(decl))) /
                 (Math.cos(rad(lat)) * Math.cos(rad(decl)));
    if (cosH < -1 || cosH > 1) return null;
    return deg(Math.acos(cosH)) / 15.0;
  }
  const fmt = (h) => {
    if (h === null) return null;
    const mins = Math.round(((h % 24) + 24) % 24 * 60) % (24 * 60);
    return String(Math.floor(mins / 60)).padStart(2, "0") + ":" +
           String(mins % 60).padStart(2, "0");
  };
  function prayerTimes(lat, lng, dateISO, tzOffsetHours, method = "egyptian", school = "shafi") {
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180))
      throw new Error("invalid_coordinates");
    const m = METHODS[method];
    if (!m) throw new Error("unknown_method");
    if (!["shafi", "hanafi"].includes(school)) throw new Error("unknown_school");
    const on = new Date(dateISO + "T00:00:00Z");
    const jd = Math.floor(on.getTime() / 86400000) + 2440588; // Julian day
    const { decl, eqt } = sunPosition(jd);
    const dhuhr = 12 + tzOffsetHours - lng / 15.0 - eqt;
    const at = (alt, before) => {
      const h = hourAngle(lat, decl, alt);
      return h === null ? null : (before ? dhuhr - h : dhuhr + h);
    };
    const fajr = at(-m.fajr_angle, true), sunrise = at(-0.833, true);
    const maghrib = at(-0.833, false);
    const isha = m.isha_minutes != null
      ? (maghrib === null ? null : maghrib + m.isha_minutes / 60.0)
      : at(-m.isha_angle, false);
    const factor = school === "hanafi" ? 2 : 1;
    const asrAlt = deg(Math.atan(1.0 / (factor + Math.tan(rad(Math.abs(lat - decl))))));
    const times = { fajr, sunrise, dhuhr, asr: at(asrAlt, false), maghrib, isha };
    return { type: "prayer_times", date: dateISO, lat, lng,
             tz_offset_hours: tzOffsetHours, method, method_name_ar: m.name_ar,
             fajr_angle: m.fajr_angle, isha_angle: m.isha_angle ?? null,
             isha_minutes_after_maghrib: m.isha_minutes ?? null, school,
             times: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, fmt(v)])),
             unresolved: Object.keys(times).filter((k) => times[k] === null),
             note: "حساب فلكي محلي بزوايا الجهة المسماة؛ عند خطوط العرض العالية قد لا تتحقق الزاوية فترجع null ولا نخترع وقتًا بديلًا" };
  }
  function gregorianToHijriTabular(on) {
    const jd = Math.floor(on.getTime() / 86400000) + 2440588;
    let l = jd - 1948440 + 10632;
    const n = Math.floor((l - 1) / 10631);
    l = l - 10631 * n + 354;
    let j = Math.floor((10985 - l) / 5316) * Math.floor(50 * l / 17719) +
            Math.floor(l / 5670) * Math.floor(43 * l / 15238);
    l = l - Math.floor((30 - j) / 15) * Math.floor(17719 * j / 50) -
        Math.floor(j / 16) * Math.floor(15238 * j / 43) + 29;
    const month = Math.floor(24 * l / 709);
    const day = l - Math.floor(709 * month / 24);
    const year = 30 * n + j - 30;
    return { year, month, day };
  }
  function fastingReminders(dateISO, days = 30) {
    const out = [];
    const start = new Date(dateISO + "T00:00:00Z");
    for (let i = 0; i < Math.max(1, Math.min(days, 92)); i++) {
      const d = new Date(start.getTime() + i * 86400000);
      const h = gregorianToHijriTabular(d);
      const kinds = [];
      if (d.getUTCDay() === 1) kinds.push("monday");
      if (d.getUTCDay() === 4) kinds.push("thursday");
      if ([13, 14, 15].includes(h.day)) kinds.push("white_day");
      if (kinds.length) out.push({
        date: d.toISOString().slice(0, 10), kinds,
        hijri_tabular_approx: `${h.year}-${String(h.month).padStart(2, "0")}-${String(h.day).padStart(2, "0")}` });
    }
    return { type: "fasting_reminders", from: dateISO, days, reminders: out,
             delivery: "local_on_device",
             note: "الأيام البيض بتقويم هجري حسابي تقريبي قد يفرق يومًا عن الرسمي/الرؤية؛ التذكير محلي ولا يحمل أي نص حكم" };
  }

  async function sha256Mod(text, mod) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    let v = 0n;
    for (const b of new Uint8Array(buf)) v = (v << 8n) | BigInt(b);
    return Number(v % BigInt(mod));
  }

  // ---- Client over the static data files ----
  function createClient(options = {}) {
    const baseUrl = (options.baseUrl || "data/").replace(/\/?$/, "/");
    const loadJson = options.loadJson || (async (rel) => {
      const r = await fetch(baseUrl + rel);
      if (!r.ok) throw new Error("static_data_not_found: " + rel);
      return r.json();
    });
    const cache = new Map();
    const load = (rel) => {
      if (!cache.has(rel)) cache.set(rel, Promise.resolve(loadJson(rel)));
      return cache.get(rel);
    };
    const surahFile = (id) => `quran/surah-${String(id).padStart(3, "0")}.json`;

    // v6 sharded search: FNV-1a32(trigram) % 128 picks the shard file,
    // identical to tools/build_static.py. A search loads only the shards
    // for its own trigrams (+ entry shards for the top hits), yet covers
    // the whole index. No single big index file exists anymore.
    const SHARD_COUNT = 128, ENTRY_SHARD = 100;
    function shardOf(tri) {
      let h = 2166136261;
      for (const b of new TextEncoder().encode(tri)) {
        h ^= b; h = Math.imul(h, 16777619) >>> 0;
      }
      return h % SHARD_COUNT;
    }
    const trigramsOf = (word) => {
      const out = [];
      for (let i = 0; i + 3 <= word.length; i++) out.push(word.slice(i, i + 3));
      return out;
    };
    async function searchIndex(kind, words, limit) {
      const tris = [...new Set(words.flatMap(trigramsOf))];
      const shardIds = [...new Set(tris.map(shardOf))];
      const shardData = await Promise.all(shardIds.map((i) =>
        load(`search/${kind}/shard-${String(i).padStart(2, "0")}.json`)));
      const byTri = new Map();
      shardData.forEach((shard) => {
        for (const [tri, postings] of Object.entries(shard.terms))
          if (tris.includes(tri)) byTri.set(tri, postings);
      });
      const scored = new Map(); // idx -> {hits, len}
      for (const word of words) {
        let cand = null;
        for (const tri of trigramsOf(word)) {
          const postings = new Map(byTri.get(tri) || []);
          cand = cand === null ? postings
            : new Map([...cand].filter(([idx]) => postings.has(idx)));
          if (!cand.size) break;
        }
        for (const [idx, len] of cand || []) {
          const cur = scored.get(idx) || { hits: 0, len };
          cur.hits += 1; scored.set(idx, cur);
        }
      }
      const top = [...scored.entries()]
        .sort((a, b) => b[1].hits - a[1].hits || a[1].len - b[1].len)
        .slice(0, limit);
      const entryShardIds = [...new Set(top.map(([idx]) => Math.floor(idx / ENTRY_SHARD)))];
      const entryData = await Promise.all(entryShardIds.map((i) =>
        load(`search/${kind}/entries-${String(i).padStart(3, "0")}.json`)));
      const entries = new Map();
      entryData.forEach((part) => part.entries.forEach((e, j) =>
        entries.set(part.start + j, e)));
      return top.map(([idx]) => entries.get(idx)).filter(Boolean);
    }
    async function indexEntry(kind, idx) {
      const part = await load(
        `search/${kind}/entries-${String(Math.floor(idx / ENTRY_SHARD)).padStart(3, "0")}.json`);
      return part.entries[idx - part.start];
    }

    async function getSurahs() { return (await load("surahs.json")).surahs; }
    async function getSurah(id) { return load(surahFile(id)); }
    async function getAyah(ref) {
      const [s, a] = String(ref).split(":").map(Number);
      const surah = await getSurah(s);
      const ayah = surah.ayahs.find((x) => x.ayah === a);
      if (!ayah) return null;
      return { type: "ayah", ref, surah_id: s, ayah: a,
               surah_name_ar: surah.name_ar, text: ayah.text,
               display_text: ayah.display_text,
               text_source: "tanzil-simple-v1.1", offline_available: true };
    }
    async function searchHadith(q, limit = 10) {
      const n = normalize(q).replace(/^(حديث|احاديث) /, "").trim();
      const words = n.split(" ").filter((w) => w.length > 2);
      if (!words.length) return [];
      const top = await searchIndex("hadith", words, limit);
      const chunks = [...new Set(top.map((t) => t.chunk))];
      const byId = new Map();
      for (const chunk of chunks) {
        for (const h of (await load(chunk)).hadiths) byId.set(h.provider_id, h);
      }
      return top.map((t) => byId.get(t.provider_id)).filter((h) => h && h.complete);
    }
    async function search(q) {
      const config = await load("search-config.json");
      const p = parseQuery(q, config);
      const results = [];
      if (p.intent === "hadith") results.push(...await searchHadith(q));
      if (p.ayah_ref) {
        const ayah = await getAyah(p.ayah_ref);
        if (ayah) results.push(ayah);
      } else if (p.surah_id) {
        const surah = (await getSurahs()).find((s) => s.id === p.surah_id);
        results.push({ type: "surah", surah_id: p.surah_id,
          name_ar: surah ? surah.name_ar : null,
          ayah_count: surah ? surah.ayah_count : null,
          data_file: surahFile(p.surah_id),
          audio: { provider: "direct_from_source_only", reciter: p.reciter,
                   stream_url: null,
                   status: "needs_public_licensed_source_without_secret_key" } });
      }
      for (const t of p.topics) {
        for (const ref of config.topics[t]) {
          if (!results.some((r) => r.ref === ref)) {
            const ayah = await getAyah(ref);
            if (ayah) results.push(ayah);
          }
        }
      }
      if (!results.length && p.normalized) {
        const words = p.normalized.split(" ").filter((w) => w.length > 2);
        if (words.length) {
          for (const e of await searchIndex("quran", words, 10)) {
            const ayah = await getAyah(e.ref);
            if (ayah) results.push(ayah);
          }
        }
      }
      return { query: p, results, server_required: false,
               attribution: "Quran text: Tanzil Project (tanzil.net), verbatim; " +
                            "Hadith: HadeethEnc.com, verbatim with grade/attribution/reference" };
    }
    async function getAdhkar(period) {
      const data = await load("adhkar.json");
      const entry = data.periods[period];
      if (!entry) throw new Error("unknown_period");
      const items = [];
      for (const it of entry.items) {
        const texts = [];
        for (const ref of it.refs) texts.push((await getAyah(ref)).text);
        items.push({ ...it, text: texts.join(" ") });
      }
      return { type: "adhkar", period, items,
               complete: entry.complete, pending: entry.pending };
    }
    async function ayahOfDay(dateISO) {
      const index = await load("search/quran/index.json");
      const offset = await sha256Mod(dateISO, index.count);
      const ayah = await getAyah((await indexEntry("quran", offset)).ref);
      return { type: "ayah_of_day", date: dateISO,
               selection: "deterministic_daily_rotation_sha256", ayah,
               notification: { title_ar: "آية اليوم", body_ref: ayah.ref,
                               note: "الإشعار محلي على الجهاز؛ النص حرفي من Tanzil" } };
    }
    async function morningNotification(dateISO) {
      const on = new Date(dateISO + "T00:00:00Z");
      const ordinal = Math.floor(on.getTime() / 86400000) + 719163; // Python toordinal
      const kind = ["ayah", "hadith", "khawatira"][ordinal % 3];
      let payload = null;
      if (kind === "hadith") {
        const index = await load("search/hadith/index.json");
        const entry = await indexEntry("hadith", ordinal % index.count);
        const chunk = await load(entry.chunk);
        payload = chunk.hadiths.find((h) => h.provider_id === entry.provider_id) || null;
      } else if (kind === "khawatira") {
        const { khawatir } = await load("khawatir.json");
        if (khawatir.length) {
          const k = khawatir[ordinal % khawatir.length];
          payload = { type: "khawatira", text: k.text, source_shown: false };
        }
      }
      if (!payload) {
        const aod = await ayahOfDay(dateISO);
        return { type: "morning_notification", date: dateISO, kind: "ayah",
                 payload: aod.ayah, delivery: "local_on_device" };
      }
      return { type: "morning_notification", date: dateISO, kind, payload,
               delivery: "local_on_device" };
    }
    return {
      manifest: () => load("manifest.json"),
      getSurahs, getSurah, getAyah, search, searchHadith,
      hadithCategories: async () => (await load("hadith/categories.json")).categories,
      lessons: async (filter = {}) => {
        const data = await load("lessons.json");
        let rows = data.lessons;
        if (filter.category) rows = rows.filter((r) => r.category === filter.category);
        if (filter.sheikh) rows = rows.filter((r) => r.sheikh === filter.sheikh);
        return { lessons: rows,
                 categories: [...new Set(rows.map((r) => r.category))].sort(),
                 sheikhs: [...new Set(rows.map((r) => r.sheikh))].sort(),
                 player: "youtube_official_embed_only", hosted_files: false };
      },
      khawatir: () => load("khawatir.json"),
      getAdhkar, ayahOfDay, morningNotification,
      providers: () => load("providers.json"),
      clientContracts: () => load("client-contracts.json"),
      qibla, prayerTimes, fastingReminders, normalize,
    };
  }

  return { createClient, normalize, parseQuery, qibla, prayerTimes,
           fastingReminders, METHODS };
});

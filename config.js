// إعدادات ربط الـAPI — تتظبط على عقد Teto النهائي أول ما يتسلم.
// مفيش مفاتيح هنا أبدًا: المفاتيح على السيرفر بس.
window.QURAN_SITE_CONFIG = {
  // سيبها فاضية = وضع المعاينة المحلي (بيانات تجريبية للواجهة فقط، من غير أي نص ديني).
  apiBaseUrl: "",
  endpoints: {
    search: "/search",            // ?q=...&type=quran|hadith|tafsir
    surah: "/quran/surah",        // /{id} — النص من المصدر كما هو + الترجمة من نفس المزوّد
    hadith: "/hadith",            // لازم يرجع الحكم + المصدر + الرابط، وإلا incomplete
    lessons: "/lessons",          // ?category=&sheikh=
    khawatir: "/khawatir",
    categories: "/categories",
    adminLogin: "/admin/login",
    adminLessons: "/admin/lessons",
    adminKhawatir: "/admin/khawatir",
    adminCategories: "/admin/categories",
    auditLog: "/admin/audit-log"
    // ملحوظة: مفيش endpoint لتعديل آية/حديث/تفسير أصلًا، وأي محاولة لازم تترفض من السيرفر.
  }
};

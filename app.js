/* منصتي — الواجهة (Stitch design) فوق API بايثون */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => `${Number(n || 0).toLocaleString("ar-EG")} ج.م`;
const DEMO_NUMS = ["01012345678", "instapay@01012345678"];
const GOVS = ["القاهرة","الجيزة","الإسكندرية","الدقهلية","الشرقية","المنوفية","القليوبية","البحيرة","الغربية","كفر الشيخ","دمياط","بورسعيد","الإسماعيلية","السويس","شمال سيناء","جنوب سيناء","البحر الأحمر","الفيوم","بني سويف","المنيا","أسيوط","سوهاج","قنا","الأقصر","أسوان","الوادي الجديد","مطروح"];
const NUM_JUNK = /فودافون|فودا|فون|كاش|إنستاباي|انستاباي|انستا|نسخ|باي|فوري|رقم|حساب|instapay/gi;
const collectingOpen = () => {
  let raw = String((H && H.numbers) || "");
  DEMO_NUMS.forEach((d) => { raw = raw.split(d).join(" "); });
  return /[A-Za-z0-9][A-Za-z0-9@._-]{3,}/.test(raw.replace(NUM_JUNK, " "));
};
const dOnly = (s) => (s ? new Date(s).toLocaleDateString("ar-EG", { day: "numeric", month: "long" }) : "—");
let H = null;      // home payload
let PUB = null;    // public landing payload
let TAB = "payments";
const S = { name: "منصتي", teacher: "المدرس", numbers: "" };
function arPlural(n, one, two, many) { return n === 1 ? one : n === 2 ? two : (n >= 3 && n <= 10 ? many : one); }

function filePick(id, accept) {
  return `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
    <input type="file" id="${id}" accept="${accept}" class="hidden-file" onchange="pickedFile(this)">
    <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('${id}').click()">اختار صورة</button>
    <span class="muted small" id="${id}_txt">مفيش صورة مختارة</span></div>`;
}
window.pickedImgs = (el) => {
  const t = document.getElementById(el.id + "_txt");
  const n = (el.files || []).length;
  if (t) t.textContent = n ? (n === 1 ? "صورة واحدة مختارة" : n + " صور مختارة") : "مفيش صور مختارة";
};
window.pickedFile = (el) => {
  const t = document.getElementById(el.id + "_txt");
  if (t) t.textContent = (el.files && el.files[0]) ? el.files[0].name : "مفيش صورة مختارة";
};
function toast(m, ms = 2600) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), ms); }
function theme() {
  const dark = !document.documentElement.classList.contains("dark");
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem("mns_theme", dark ? "dark" : "light");
  if (H) { call("theme", { dark: dark ? 1 : 0 }).catch(() => {}); render(); }
}
if (localStorage.getItem("mns_theme") === "dark") document.documentElement.classList.add("dark");

async function call(a, d = {}) {
  const r = await fetch("/api/" + a, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
  let j = {};
  try { j = await r.json(); } catch { j = {}; }
  if (!r.ok) throw new Error(j.error || "خطأ في الاتصال");
  return j;
}

/* ---------- shells ---------- */
function brand() {
  const mark = (H && H.logo) ? `<img class="logo-img" src="${esc(H.logo)}" alt="شعار المنصة">` : `<span class="logo">م</span>`;
  return `<a class="brand" href="#/">${mark}<span>${esc(S.name)}</span></a>`;
}
function bell() {
  if (!H) return "";
  const n = H.role === "student" ? (H.unread || 0) : (H.chat_unread || 0);
  if (!n) return "";
  const href = H.role === "student" ? "#/ask" : "#/admin/questions";
  return `<a class="bell" href="${href}" title="عندك ${n} جديد">🔔<span class="badge warn">${n}</span></a>`;
}
function topbar(right = "") {
  return `<header class="top"><div class="container">${brand()}<div class="spacer"></div>
    ${bell()}<button class="btn btn-ghost btn-sm" onclick="theme()" title="الوضع الليلي">${icon(document.documentElement.classList.contains("dark") ? "sun" : "moon", 18)}</button>${right}</div></header>`;
}
const STUDENT_NAV = [["#/", "الرئيسية", "⌂"], ["#/lessons", "كورساتي", "▤"], ["#/results", "نتائجي", "◈"], ["#/board", "الأوائل", "★"], ["#/booklets", "المذكرات", "▣"], ["#/contact", "تواصل", "☎"], ["#/account", "حسابي", "☺"]];
function studentShell(inner, active) {
  return `${topbar(`<a class="row" href="#/account" style="gap:8px"><span class="avatar">${esc((H?.name || "؟")[0])}</span><span class="small" style="font-weight:700">${esc(H?.name || "")}</span></a>`)}
  <main><div class="container">${inner}</div></main>
  <div class="bottom-nav">${STUDENT_NAV.map(([h, l, i]) => `<a href="${h}" class="${active === h ? "active" : ""}"><span class="ico">${i}</span>${l}</a>`).join("")}</div>${supportBtn()}`;
}
const TAB_PERM = { stats: "", content: "content", exams: "content", grading: "content", payments: "payments",
  codes: "content", students: "students", parents: "content", notes: "content", board: "", assistants: "students",
  contacts: "admin", items: "content", questions: "content", ai: "", settings: "admin" };
function allowedTabs() {
  const isAdmin = !!(H && H.role === "admin");
  const perms = (H && H.perms) || [];
  return ADMIN_TABS.filter(([k]) => { const need = TAB_PERM[k]; if (!need) return true; if (need === "admin") return isAdmin; return isAdmin || perms.includes(need); });
}
const ADMIN_TABS = [["stats", "الإحصائيات"], ["content", "الكورسات والحصص"], ["exams", "الامتحانات والواجبات"], ["grading", "التصحيح اليدوي"], ["payments", "طلبات الدفع"], ["codes", "أكواد التفعيل"], ["students", "الطلاب"], ["parents", "متابعة ولي الأمر"], ["notes", "المذكرات والطلبات"], ["board", "لوحة الشرف"], ["assistants", "المساعدين"], ["contacts", "تواصل معي"], ["items", "أجزاء المحاضرات"], ["questions", "أسئلة الطلاب"], ["ai", "المساعد الذكي"], ["settings", "الإعدادات"]];
function adminShell(inner, active) {
  const isAdmin = !!(H && H.role === "admin");
  return `${topbar(`<span class="badge">${isAdmin ? "لوحة الأدمن" : "لوحة المدرس"}</span><button class="btn btn-outline btn-sm" onclick="logout()">خروج</button>`)}
  <main><div class="container"><div class="side">
    <aside class="sidebar">${allowedTabs().map(([k, l]) => `<a href="#/admin/${k}" class="${active === k ? "active" : ""}">${l}</a>`).join("")}</aside>
    <section class="grow" style="min-width:0">${inner}</section></div></div></main>`;
}
function render() {
  const hash = location.hash || "#/";
  if (!H) return paint(publicView());
  if (H.role === "student") return paint(studentView(hash));
  return paint(adminView(hash));
}
function paint(html) { $("#app").innerHTML = html; window.scrollTo(0, 0); const ob = document.getElementById("openBox"); if (ob) openLesson(Number(ob.dataset.lesson)); if (document.getElementById("resultsBox")) loadResults(); if (document.getElementById("mistakesBox")) loadMistakes(); if (document.getElementById("chatBox")) loadChat(); if (document.getElementById("itemBox")) loadItem(); if (document.getElementById("examBuilder")) loadExam(); if (document.getElementById("reviewBox")) loadReview(); }
function chatBubble(m, me) {
  const mine = (me === "student" ? m.role === "student" : m.role === "teacher");
  const who = m.role === "teacher" ? "المدرس" : "الطالب";
  return `<div class="bubble ${mine ? "me" : "other"}">
    <div class="bubble-who">${mine ? "أنا" : who}</div>
    <div style="white-space:pre-wrap">${esc(m.body || "")}</div>
    ${(m.imgs || []).length ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${m.imgs.map((id, i) => `<a class="btn btn-outline btn-sm" href="/qfile/${id}" target="_blank">صورة ${i + 1}</a>`).join("")}</div>` : ""}
    <div class="bubble-time">${dOnly(m.created_at * 1000)}</div>
  </div>`;
}
async function loadChat() {
  const box = document.getElementById("chatBox");
  if (!box) return;
  try {
    const r = await call("chat_get", {});
    const msgs = r.messages || [];
    box.innerHTML = msgs.length ? msgs.map((m) => chatBubble(m, "student")).join("") : '<div class="empty">ابعت أول رسالة والمدرس هيرد عليك</div>';
    box.scrollTop = box.scrollHeight;
  } catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
}
window.sendSupport = async () => {
  const box = $("#chmsg");
  const body = $("#ch_body").value.trim();
  const files = [...(($("#ch_imgs") || {}).files || [])];
  if (!body && !files.length) { box.innerHTML = '<div class="err">اكتب رسالة أو ضيف صورة</div>'; return; }
  if (files.length > 5) { box.innerHTML = '<div class="err">أقصى ٥ صور في الرسالة</div>'; return; }
  const imgs = [];
  for (const f of files) {
    if (!["image/png", "image/jpeg"].includes(f.type)) { box.innerHTML = '<div class="err">الصور لازم PNG أو JPG</div>'; return; }
    if (f.size > 2_000_000) { box.innerHTML = '<div class="err">صورة أكبر من ٢ ميجا</div>'; return; }
    imgs.push(await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error("مش قادر أقرا الصورة")); r.readAsDataURL(f); }));
  }
  try {
    await call("chat_send", { body, imgs });
    $("#ch_body").value = ""; $("#ch_imgs").value = ""; $("#ch_imgs_txt").textContent = "مفيش صور مختارة";
    await loadChat();
  } catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
const ITEM_LABEL = { video: "جزء شرح", quiz: "اختبار على الجزء", homework: "واجب", solution: "حل الواجب", cumulative: "امتحان تراكمي", final: "امتحان نهائي" };
function itemIcon(kind) {
  return kind === "video" ? "▶" : kind === "homework" ? "✎" : kind === "solution" ? "🎬" : "؟";
}
async function loadItem() {
  const box = document.getElementById("itemBox");
  if (!box) return;
  const id = Number((location.hash || "").split("/")[2] || 0);
  try {
    const it = await call("item_get", { item: id });
    let inner = "";
    if (it.kind === "video") {
      inner = `${it.video ? videoEmbed(it.video) : '<div class="empty">الفيديو لسه مش متحدد</div>'}
        <div class="row" style="gap:8px"><button class="btn btn-primary" onclick="markDone(${it.id}, ${nextItemId(it.id)})">${it.done ? "شوفته ✓" : "خلصت الجزء ده"}</button>
        <a class="btn btn-outline" href="#/lessons">رجوع للحصة</a></div>`;
    } else if (it.kind === "homework" || it.kind === "solution") {
      inner = `<div class="col" style="gap:10px">${(it.hw || []).map((h, i) => `<div class="card col" style="gap:6px">
        <div class="row between"><strong>${esc(h.title)}</strong>${it.kind === "solution" ? "" : `<button class="btn btn-outline btn-sm" onclick="showSolution(${h.id})">شوف الحل</button>`}</div>
        <div id="hwv_${h.id}">${it.kind === "solution" ? (h.video ? videoEmbed(h.video) : '<span class="muted small">مفيش فيديو حل</span>') : ""}</div>
      </div>`).join("") || '<div class="empty">مفيش أسئلة في الواجب</div>'}
      <div class="row" style="gap:8px"><button class="btn btn-primary" onclick="markDone(${it.id})">${it.done ? "خلصت ✓" : "خلصت الواجب"}</button>
      <a class="btn btn-outline" href="#/lessons">رجوع للحصة</a></div></div>`;
    } else if (it.blocked_by) {
      inner = `<div class="col" style="gap:10px"><div class="empty">لازم تجاوب على «${esc(it.blocked_by)}» صح الأول.</div>
        <a class="btn btn-outline" href="#/lessons">رجوع للحصة</a></div>`;
    } else if (it.reveal) {
      inner = `<div class="col" style="gap:10px">
        <div class="muted small">${it.questions.length} سؤال${it.score != null ? " • نتيجتك السابقة: " + it.score + "%" : ""}</div>
        ${it.questions.map((q, qi) => `<div class="card col" style="gap:6px">
          <div style="font-weight:600;white-space:pre-wrap">${qi + 1}. ${esc(q.t)}</div>
          <div class="col" style="gap:4px">${(q.o || []).map((o, oi) => `<div class="small">${oi === q.c ? '<span class="badge ok">صح</span> ' : ""}${esc(o)}</div>`).join("")}</div>
          ${q.e ? `<div class="small muted" style="white-space:pre-wrap">${esc(q.e)}</div>` : ""}
        </div>`).join("")}
        <div class="err">خلصت محاولاتك — شوف جزء الشرح تاني عشان السؤال يرجع لك من جديد</div>
        <div class="row" style="gap:8px">${prevVideoId(it.id) ? `<a class="btn btn-primary btn-sm" href="#/item/${prevVideoId(it.id)}">ارجع للجزء اللي فات</a>` : ""}<a class="btn btn-outline" href="#/lessons">رجوع للحصة</a></div></div>`;
    } else {
      inner = `<div class="col" style="gap:10px">
        <div class="muted small" id="quizHead">${it.questions.length} سؤال${it.score != null ? " • نتيجتك السابقة: " + it.score + "%" : ""}${it.left != null ? " • فاضل لك " + it.left + " محاولة" : ""}</div>
        <div id="quizBox" class="col" style="gap:10px">${it.questions.map((q, qi) => `<div class="card col" style="gap:6px">
          <div style="font-weight:600;white-space:pre-wrap">${qi + 1}. ${esc(q.t)}</div>
          <div class="col" style="gap:4px">${(q.o || []).map((o, oi) => `<label class="row small" style="gap:6px"><input type="radio" name="q${qi}" value="${oi}"> ${esc(o)}</label>`).join("")}</div>
        </div>`).join("")}</div>
        <div class="row" style="gap:8px"><button class="btn btn-primary" onclick="submitQuiz(${it.id}, ${it.questions.length})">سلّم الاختبار</button>
        <a class="btn btn-outline" href="#/lessons">رجوع للحصة</a></div>
        <div id="quizOut"></div></div>`;
    }
    box.innerHTML = `<div class="row between wrap"><h1>${esc(it.title)}</h1><span class="badge">${esc(ITEM_LABEL[it.kind] || "")}</span></div>
      ${it.minutes ? `<div class="muted small">المدة التقريبية: ${it.minutes} دقيقة</div>` : ""}${inner}`;
  } catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
}
window.showSolution = (id) => {
  const box = document.getElementById("hwv_" + id);
  const it = (H.lesson_items || []).find((x) => x.id === Number((location.hash || "").split("/")[2] || 0));
  if (!box) return;
  box.innerHTML = '<div class="muted small">جارٍ التحميل…</div>';
  call("item_get", { item: it ? it.id : 0 }).then((r) => {
    const h = (r.hw || []).find((x) => x.id === id);
    box.innerHTML = h && h.video ? videoEmbed(h.video) : '<span class="muted small">مفيش فيديو حل للسؤال ده</span>';
  }).catch(() => { box.innerHTML = ""; });
};
window.markDone = async (id, next) => {
  try { await call("item_done", { item: id }); toast("تم"); await reload(); location.hash = next ? "#/item/" + next : "#/lessons"; }
  catch (e) { toast(e.message); }
};
window.submitQuiz = async (id, n) => {
  const answers = [];
  for (let i = 0; i < n; i++) {
    const sel = document.querySelector(`input[name="q${i}"]:checked`);
    if (!sel) return toast("جاوب كل الأسئلة الأول");
    answers.push(sel.value);
  }
  try {
    const r = await call("item_submit", { item: id, answers });
    document.getElementById("quizOut").innerHTML = `<div class="card col" style="gap:8px">
      <h3>نتيجتك: ${r.pct}%</h3>
      ${(r.details || []).map((d, i) => `<div class="small" style="white-space:pre-wrap">${i + 1}. ${d.ok ? '<span class="badge ok">صح</span>' : '<span class="badge err">غلط</span>'} ${esc(d.q)}${d.ok || !d.right ? "" : `<br><span class="muted">الصح: ${esc(d.right)}</span>`}${d.e ? `<br><span class="muted">${esc(d.e)}</span>` : ""}</div>`).join("")}
      ${r.passed ? "" : r.left > 0 ? `<div class="muted small">فاضل لك ${r.left} محاولة</div>` : `<div class="err">خلصت محاولاتك — شوف جزء الشرح تاني عشان السؤال يرجع لك من جديد</div>`}
      <div class="row" style="gap:8px">${r.passed && nextItemId(id) ? `<a class="btn btn-primary btn-sm" href="#/item/${nextItemId(id)}">الجزء اللي بعده</a>` : ""}<a class="btn btn-outline btn-sm" href="#/lessons">رجوع للحصة</a></div></div>`;
    const qh = document.getElementById("quizHead");
    if (qh && r.left != null) qh.textContent = qh.textContent.replace(/ • فاضل لك \d+ محاولة/, "") + (r.left > 0 ? " • فاضل لك " + r.left + " محاولة" : "");
    try { H = await call("home"); } catch (e) {}
  } catch (e) { toast(e.message); }
};
async function loadReview() {
  const box = document.getElementById("reviewBox");
  if (!box) return;
  try {
    const r = await call("attempt_review", { attempt: window.REV_ID });
    const a = r.attempt || {};
    const qs = r.questions || [];
    const essayMax = Math.round(qs.filter((q) => q.type === "essay").reduce((s2, q) => s2 + Number(q.p || 0), 0) * 100) / 100;
    const essayGot = Math.round(Number(a.essay_total || 0) * 100) / 100;
    const got = Math.round((Number(a.mcq || 0) + essayGot) * 100) / 100;
    // حالة السؤال: green = الدرجة كاملة / أحمر = غلط أو صفر / amber = نص درجة
    const stateOf = (q) => {
      if (q.type === "mcq") return q.ok ? "ok" : "bad";
      if (q.got === null || q.got === undefined) return "wait";
      const g2 = Number(q.got), full = Number(q.p || 0);
      if (g2 >= full) return "ok";
      if (g2 <= 0) return "bad";
      return "part";
    };
    const skin = {
      ok: { bg: "rgba(34,197,94,.07)", bd: "rgba(34,197,94,.35)", badge: "ok" },
      part: { bg: "rgba(245,158,11,.09)", bd: "rgba(245,158,11,.4)", badge: "warn" },
      bad: { bg: "rgba(186,26,26,.06)", bd: "rgba(186,26,26,.3)", badge: "err" },
      wait: { bg: "rgba(127,90,240,.06)", bd: "rgba(127,90,240,.25)", badge: "warn" },
    };
    box.innerHTML = `<div class="col" style="gap:12px">
      <div class="card col" style="gap:6px">
        <div class="row between wrap"><h3 style="margin:0">${esc(a.title || "الامتحان")}</h3>
          <span class="badge ${a.pct >= 60 ? "ok" : "err"} mono">${got} من ${a.total_marks} — ${a.pct}%</span></div>
        <div class="muted small">اختياري ${a.mcq} + مقالي ${essayGot} من ${essayMax}</div>
      </div>
      ${qs.map((q, i) => {
        const st = stateOf(q), sk = skin[st];
        const label = q.type === "mcq"
          ? (q.ok ? "صح +" + q.p : "غلط — 0 من " + q.p)
          : (q.got === null || q.got === undefined ? "بيتصحح" : q.got + " من " + q.p);
        return `<div class="card col" style="gap:10px;background:${sk.bg};border:1px solid ${sk.bd}">
          <div class="row between wrap"><strong>سؤال ${i + 1}</strong>
            <span class="badge ${sk.badge}">${label}</span></div>
          <div style="white-space:pre-wrap;font-weight:600">${esc(q.t)}</div>
          ${q.type === "essay"
            ? `${q.text ? `<div class="answer-box" style="white-space:pre-wrap">${esc(q.text)}</div>` : ""}
               ${(q.imgs || []).length ? `<div class="col" style="gap:6px">${q.imgs.map((id, k) => `<a href="/qfile/${id}" target="_blank" rel="noopener"><img class="essay-img" src="/qfile/${id}" alt="صورة إجابة الطالب ${k + 1}"></a>`).join("")}</div>` : ""}
               ${!q.text && !(q.imgs || []).length ? '<div class="muted small">مفيش إجابة مرفوعة للسؤال ده.</div>' : ""}
               ${q.note ? `<div class="small muted">ملاحظة المدرس: ${esc(q.note)}</div>` : ""}`
            : `<div class="col" style="gap:6px">${(q.options || []).map((o, k) => {
                const isRight = k === q.correct_index, isMine = k === q.mine_index;
                const bg = isRight ? "rgba(34,197,94,.16)" : isMine ? "rgba(186,26,26,.14)" : "rgba(127,90,240,.05)";
                const bd = isRight ? "1px solid rgba(34,197,94,.45)" : isMine ? "1px solid rgba(186,26,26,.4)" : "1px solid transparent";
                return `<div class="small" style="display:flex;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:${bg};border:${bd}">
                  <span>${esc(o)}</span><span style="font-weight:700;color:${isRight ? "var(--success)" : isMine ? "var(--error)" : "inherit"}">${isRight ? "✓ الصح" : isMine ? "✗ اختيارك" : ""}</span></div>`;
              }).join("")}</div>
               ${q.explain ? `<div class="small" style="white-space:pre-wrap;background:rgba(127,90,240,.08);border-radius:10px;padding:8px 10px">${esc(q.explain)}</div>` : ""}`}
        </div>`;
      }).join("")}
      <div class="row"><a class="btn btn-outline btn-sm" href="#/results">→ رجوع للنتائج</a></div>
    </div>`;
  } catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
}
async function loadMistakes() {
  const box = document.getElementById("mistakesBox");
  if (!box) return;
  try {
    const r = await call("mistakes", {});
    const list = r.mistakes || [];
    if (!list.length) { box.innerHTML = '<div class="empty">مفيش أخطاء مسجلة — يا إما لسه ماحلّتش امتحانات، يا إما كل إجاباتك صح.</div>'; return; }
    const byLesson = {};
    list.forEach((m) => { (byLesson[m.title] = byLesson[m.title] || []).push(m); });
    box.innerHTML = Object.keys(byLesson).map((title) => `<section class="card col"><h2>${esc(title)}</h2>
      <div class="col" style="gap:10px">${byLesson[title].map((m) => `<div class="card flat col" style="gap:6px">
        <div style="white-space:pre-wrap;font-weight:600">${esc(m.question)}</div>
        ${m.type === "mcq"
          ? `<div class="small">إجابتك: <span style="color:var(--error)">${esc(m.mine || "مفيش")}</span></div>
             <div class="small">الصح: <span style="color:var(--success)">${esc(m.right)}</span></div>
             ${m.explain ? `<div class="small muted" style="white-space:pre-wrap">${esc(m.explain)}</div>` : ""}`
          : `<div class="small">إجابتك المقالية: <span class="muted">${esc((m.chosen || "").slice(0, 300))}</span></div>
             ${m.got !== undefined && m.got !== null ? `<div class="small">الدرجة: <span class="mono">${m.got}</span></div>` : ""}
             ${m.note ? `<div class="small muted">ملاحظة المدرس: ${esc(m.note)}</div>` : ""}`}
      </div>`).join("")}</div></section>`).join("");
  } catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
}

/* ---------- public ---------- */
function videoEmbed(u) {
  const url = String(u || "");
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (yt) return `<div class="player"><iframe src="https://www.youtube.com/embed/${yt[1]}" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
  return `<video class="player-video" src="${esc(url)}" controls playsinline></video>`;
}
window.closeIntro = () => { const m = document.getElementById("intro"); if (m) m.remove(); };
const ICON_PATHS = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.4M12 19v2.4M2.6 12h2.4M19 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7"/>',
  moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  facebook: '<path d="M14.5 8.5H17V5h-2.5C12 5 10.5 6.6 10.5 9v2H8v3.5h2.5V22H14v-7.5h2.6l.4-3.5H14V9c0-.4.1-.5.5-.5z"/>',
  youtube: '<rect x="2.5" y="6" width="19" height="12" rx="4"/><path d="M11 9.8l4.4 2.4-4.4 2.4z" fill="currentColor" stroke="none"/>',
  tiktok: '<path d="M15 4c.4 2.2 1.9 3.6 4 3.9v2.6c-1.5 0-2.9-.5-4-1.3v6.1a5.2 5.2 0 1 1-5.2-5.2c.3 0 .6 0 .9.1v2.7a2.6 2.6 0 1 0 1.8 2.4V4z"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1.2" fill="currentColor" stroke="none"/>',
  whatsapp: '<path d="M4 20l1.3-3.9A8 8 0 1 1 12 20a8 8 0 0 1-3.9-1z"/><path d="M9.2 9.5c.4-.6.8-.5 1.1 0l.6 1.1c.2.4 0 .7-.3 1 .4 1 1.2 1.8 2.2 2.2.3-.3.6-.5 1-.3l1.1.6c.5.3.6.7 0 1.1-1.3 1-3.4.2-4.7-1.1s-2.1-3.4-1-4.6z" stroke="none" fill="currentColor"/>',
  telegram: '<path d="M21 4L3 11l5 1.6L18 6.5 10.5 14l.4 5 3-3.6 4 2.6z"/>',
  support: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="2.6" y="13" width="4" height="6" rx="2"/><rect x="17.4" y="13" width="4" height="6" rx="2"/><path d="M19.4 19v.6a2.4 2.4 0 0 1-2.4 2.4H13"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
  chat: '<path d="M4 5.5h16v10H9l-5 4z"/>',
  link: '<path d="M9.5 14.5l5-5"/><path d="M8 11.5L6.2 13.3a3.6 3.6 0 0 0 5 5L13 16.5"/><path d="M16 12.5l1.8-1.8a3.6 3.6 0 0 0-5-5L11 7.5"/>'
};
function icon(name, size) {
  const d = ICON_PATHS[name] || ICON_PATHS.link;
  const s = size || 20;
  return `<svg class="ico-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
function contactIcon(c) {
  const k = String(c.icon || "").trim();
  if (ICON_PATHS[k]) return k;
  const s = ((c.title || "") + " " + (c.url || "")).toLowerCase();
  if (/facebook|فيسبوك|جروب/.test(s)) return "facebook";
  if (/youtube|يوتيوب/.test(s)) return "youtube";
  if (/tiktok|تيك/.test(s)) return "tiktok";
  if (/instagram|إنستجرام|انستجرام/.test(s)) return "instagram";
  if (/whatsapp|واتساب/.test(s)) return "whatsapp";
  if (/telegram|تليجرام/.test(s)) return "telegram";
  if (/دعم|support/.test(s)) return "support";
  return "link";
}
function contactGroups(list) {
  const groups = {};
  (list || []).forEach((c) => { (groups[c.grp] = groups[c.grp] || []).push(c); });
  return Object.keys(groups).map((g) => `<section class="card col"><h2>${esc(g)}</h2>
    <div class="grid g2">${groups[g].map((c) => `<a class="contact-card" href="${esc(c.url)}" target="_blank" rel="noopener">
      <span class="c-icon">${icon(contactIcon(c), 22)}</span>
      <span class="c-body"><strong>${esc(c.title)}</strong><span class="muted small">${esc(c.dsc || "")}</span></span>
    </a>`).join("")}</div></section>`).join("");
}
function supportBtn() {
  const list = (H && H.contacts) || (PUB && PUB.contacts) || [];
  const first = list.find((c) => /دعم/.test(c.title)) || list[0];
  if (!first) return "";
  return `<a class="support-fab" href="${esc(first.url)}" target="_blank" rel="noopener" title="دعم فني">${icon("chat", 20)}<span>دعم</span></a>`;
}
const GRADE_LABEL = { 1: "أولى ثانوي", 2: "تانية ثانوي", 3: "تالتة ثانوي" };
function pkgCard(x, student) {
  const price = Number(x.price) || 0, was = Number(x.was) || 0;
  const state = x.state;
  return `<div class="card col" style="gap:8px">
    <div class="row between"><strong>${esc(x.title)}</strong><span class="badge">${esc(GRADE_LABEL[x.grade] || ("صف " + x.grade))}</span></div>
    <div class="muted small">${KIND_LABEL[x.kind] || "كورس"} • ${Number(x.count) || 0} حصة${x.days ? " • " + x.days + " يوم" : ""}</div>
    <div class="row" style="gap:8px;align-items:baseline">
      <strong class="mono" style="font-size:20px">${price > 0 ? money(price) : "السعر مش محدد"}</strong>
      ${was > price ? `<span class="muted small" style="text-decoration:line-through">${money(was)}</span><span class="badge ok">عرض</span>` : ""}
    </div>
    ${student
      ? (state === "approved" ? '<span class="badge ok">مشترك</span>'
        : state ? '<span class="badge warn">تحت المراجعة</span>'
        : price > 0 ? `<button class="btn btn-amber btn-sm" onclick="payCourse(${x.id}, ${price})">اشترك</button>` : '<span class="badge">السعر مش محدد</span>')
      : `<button class="btn btn-outline btn-sm" onclick="document.getElementById('login').scrollIntoView({behavior:'smooth'})">اشترك</button>`}
  </div>`;
}
function publicView() {
  const P = PUB || {};
  const name = P.name || S.name, teacher = P.teacher || "المدرس";
  const why = P.why || [];
  const mark = P.logo ? `<img class="logo-img" src="${esc(P.logo)}" alt="">` : `<span class="logo">م</span>`;
  return `<header class="top"><div class="container"><a class="brand" href="#/">${mark}<span>${esc(name)}</span></a><div class="spacer"></div><button class="btn btn-ghost btn-sm" onclick="theme()" title="الوضع الليلي">${icon(document.documentElement.classList.contains("dark") ? "sun" : "moon", 18)}</button></div></header>
  <main><div class="container col" style="max-width:980px;gap:18px">
    <section class="hero-land${P.photo ? "" : " no-photo"}">
      <div class="hero-copy">
        <div class="muted small">${esc(P.subject || "الفيزياء")} — الثانوية العامة</div>
        <h1>${esc(teacher)}</h1>
        <p class="hero-tag">${esc(P.tagline || "")}</p>
        <p class="muted">${esc(P.sub || "")}</p>
        <button class="btn btn-primary" style="align-self:flex-start;padding-inline:26px" onclick="startSignup()">سجل وخد أول خطوة</button>
      </div>
      ${P.photo
        ? `<div class="hero-photo"><img src="${esc(P.photo)}" alt="${esc(teacher)}"></div>`
        : `<div class="hero-photo ph"><div class="ph-avatar">${esc((String(teacher).replace(/^[^\s]+\s/, "") || "م")[0] || "م")}</div><div class="ph-name">${esc(teacher)}</div></div>`}
    </section>
    ${P.about ? `<section class="card col"><h2>عن ${esc(name)}</h2><p class="muted" style="white-space:pre-wrap;line-height:1.9">${esc(P.about)}</p></section>` : ""}
    ${(P.packages || []).length ? `<section class="card col" id="packages"><h2>الباقات والأسعار</h2>
      <p class="muted small">اختار الباقة اللي تناسبك — الدفع بإنستاباي أو فودافون كاش، وبعد التحويل ارفع صورة الإيصال من حسابك.</p>
      <div class="grid g2">${(P.packages || []).map((x) => pkgCard(x, false)).join("")}</div>
      ${(P.numbers || P.vf_cash || P.instapay) ? `<div class="card col" style="gap:6px"><h3>بيانات التحويل</h3>${P.instapay ? `<div class="row between"><span class="muted small">إنستاباي</span><span class="mono">${esc(P.instapay)}</span></div>` : ""}${P.vf_cash ? `<div class="row between"><span class="muted small">فودافون كاش</span><span class="mono">${esc(P.vf_cash)}</span></div>` : ""}${P.numbers ? `<div class="muted small" style="white-space:pre-wrap">${esc(P.numbers)}</div>` : ""}</div>` : `<p class="muted small">بيانات التحويل بتظهر هنا بعد ما المدرس يضيفها من الإعدادات.</p>`}
      <button class="btn btn-primary" style="align-self:flex-start" onclick="document.getElementById('login').scrollIntoView({behavior:'smooth'})">سجل واشترك</button>
    </section>` : ""}
    ${why.length ? `<section class="card col"><h2>ليه منصتنا؟</h2><div class="why-grid">${why.map((c, i) => `<div class="why-card"><div class="why-num">${i + 1}</div><div><strong>${esc(c.t || "")}</strong><p class="muted small">${esc(c.x || "")}</p></div></div>`).join("")}</div></section>` : ""}
    ${(P.video_on && P.video) ? `<div class="modal" id="intro"><div class="card col" style="max-width:820px;width:100%">
      <div class="row between"><h3>فيديو تعريفي</h3><button class="btn btn-ghost btn-sm" onclick="closeIntro()">✕</button></div>
      ${videoEmbed(P.video)}
    </div></div>` : ""}
    ${(P.contacts || []).length ? `<h2 style="margin-top:6px">تواصل معي</h2>${contactGroups(P.contacts)}` : ""}
    ${(P.video && P.video_on)
      ? `<section class="card col"><h2>فيديو تعريفي</h2>${videoEmbed(P.video)}</section>`
      : `<section class="card col"><h2>فيديو تعريفي</h2><div class="video-ph"><span class="play-ico">▶</span><span class="muted small">الفيديو التعريفي</span></div></section>`}
    <div class="card col" id="login">
      <h2>تسجيل الدخول</h2>
      <div id="msg"></div>
      <label class="field"><span>رقم الموبايل</span><input class="input mono" id="phone" inputmode="tel" placeholder="01xxxxxxxxx"></label>
      <label class="field"><span>كلمة المرور</span><input class="input" id="password" type="password"></label>
      <button class="btn btn-primary btn-block" onclick="doLogin()">دخول</button>
      <button class="btn btn-ghost btn-sm" onclick="showSignup()">حساب طالب جديد</button>
    </div>
    <div id="signup"></div>
  </div></main>${supportBtn()}`;
}
window.showSignup = () => {
  $("#signup").innerHTML = `<div class="card col"><h2>إنشاء حساب طالب</h2>
    <div id="smsg"></div>
    <label class="field"><span>الاسم ثلاثي</span><input class="input" id="r_name"></label>
    <div class="grid g2">
      <label class="field"><span>موبايل الطالب</span><input class="input mono" id="r_phone" inputmode="tel"></label>
      <label class="field"><span>موبايل ولي الأمر</span><input class="input mono" id="r_parent" inputmode="tel"></label>
      <label class="field"><span>المحافظة</span><select id="r_gov"><option value="">اختار المحافظة</option>${GOVS.map((g) => `<option value="${g}">${g}</option>`).join("")}</select></label>
      <label class="field"><span>الصف</span><select id="r_grade" onchange="gradePick()"><option value="3">الثالث الثانوي</option><option value="2">الثاني الثانوي</option><option value="1">الأول الثانوي</option></select></label>
    </div>
    <div id="nid_box"><label class="field"><span>الرقم القومي (١٤ رقم — للثالث الثانوي فقط)</span><input class="input mono" id="r_nid" inputmode="numeric" maxlength="14"></label></div>
    <label class="field"><span>كلمة المرور</span><input class="input" id="r_password" type="password"></label>
    <button class="btn btn-primary btn-block" onclick="doRegister()">إنشاء الحساب</button></div>`;
  gradePick();
};
window.startSignup = () => {
  showSignup();
  const s = document.getElementById("signup");
  if (s) s.scrollIntoView({ behavior: "smooth", block: "start" });
};
window.gradePick = () => {
  const g = Number(($("#r_grade") || {}).value || 0);
  const box = $("#nid_box");
  if (!box) return;
  box.style.display = g === 3 ? "" : "none";
  if (g !== 3 && $("#r_nid")) $("#r_nid").value = "";
};
window.doLogin = async () => {
  try {
    await call("login", { phone: $("#phone").value, password: $("#password").value, ua: navigator.userAgent });
    await loadHome(); toast("أهلاً بك"); render();
  } catch (e) { $("#msg").innerHTML = `<div class="err">${esc(e.message)}</div>`; }
};
window.doRegister = async () => {
  try {
    const gr = Number($("#r_grade").value);
    await call("register", { name: $("#r_name").value, phone: $("#r_phone").value, parent: $("#r_parent").value,
      gov: $("#r_gov").value, grade: gr, nid: gr === 3 ? ($("#r_nid") || {}).value || "" : "", password: $("#r_password").value });
    await call("login", { phone: $("#r_phone").value, password: $("#r_password").value, ua: navigator.userAgent });
    await loadHome(); toast("تم إنشاء الحساب"); render();
  } catch (e) { $("#smsg").innerHTML = `<div class="err">${esc(e.message)}</div>`; }
};
window.logout = async () => { try { await call("logout"); } catch {} H = null; try { PUB = await call("pub"); } catch {} location.hash = "#/"; render(); };

/* ---------- student ---------- */
function itemsFor(lid) {
  return (H.lesson_items || []).filter((x) => Number(x.lesson) === Number(lid)).sort((a, b) => (a.sort || 0) - (b.sort || 0));
}
function nextItemId(id) {
  const it = (H.lesson_items || []).find((x) => Number(x.id) === Number(id));
  if (!it) return 0;
  const sib = (H.lesson_items || []).filter((x) => Number(x.lesson) === Number(it.lesson)).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const i = sib.findIndex((x) => Number(x.id) === Number(it.id));
  return i >= 0 && sib[i + 1] ? Number(sib[i + 1].id) : 0;
}
function prevVideoId(id) {
  const it = (H.lesson_items || []).find((x) => Number(x.id) === Number(id));
  if (!it) return 0;
  const sib = (H.lesson_items || []).filter((x) => Number(x.lesson) === Number(it.lesson)).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const i = sib.findIndex((x) => Number(x.id) === Number(it.id));
  for (let k = i - 1; k >= 0; k--) if (sib[k].kind === "video") return Number(sib[k].id);
  return 0;
}
function itemsListHtml(lid) {
  const its = itemsFor(lid);
  if (!its.length) return "";
  let locked = false;
  const rows = its.map((it, i) => {
    const isQuiz = ["quiz", "cumulative", "final"].includes(it.kind);
    let badge = "";
    if (locked) badge = '<span class="badge warn">مقفول</span>';
    else if (it.done) badge = '<span class="badge ok">خلصته</span>';
    else if (it.score != null) badge = `<span class="badge warn">${it.score}%</span>`;
    if (!locked && isQuiz && it.lock && !it.done) locked = true;
    return `<a class="item" href="#/item/${it.id}" style="text-decoration:none;color:inherit">
      <span class="badge">${i + 1}</span><span class="grow"><strong>${esc(it.title)}</strong><div class="muted small">${esc(ITEM_LABEL[it.kind] || "")}${it.minutes ? " • " + it.minutes + " دقيقة" : ""}</div></span>
      ${badge}</a>`;
  }).join("");
  return `<div class="card col" style="gap:8px"><h3>محتوى المحاضرة</h3><div class="col" style="gap:6px">${rows}</div></div>`;
}
function player(l) {
  const src = (l.video || "").replace("watch?v=", "embed/");
  return `<div class="player"><iframe src="${esc(src)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe>
    <div class="watermark">${esc(H.name)} • ${esc(H.phone || "")}</div></div>`;
}
function lessonCard(l) {
  const exam = l.exam ? (l.exam.passed ? `<span class="badge ok">نجحت ${l.exam.best}%</span>`
    : l.exam.q.length ? `<button class="btn btn-primary btn-sm" onclick="takeExam(${l.id})">حل الامتحان (${l.exam.left} محاولات)</button>`
    : `<span class="badge warn">خلصت المحاولات</span>`) : "";
  const hw = l.hw ? (l.hw.done ? `<span class="badge ${l.hw.done.mark == null ? "warn" : "ok"}">${l.hw.done.mark == null ? "واجب مستني التصحيح" : "واجب: " + l.hw.done.mark + "/100"}</span>`
    : `<button class="btn btn-outline btn-sm" onclick="doHomework(${l.id})">حل الواجب</button>`) : "";
  return `<div class="card col" style="gap:10px">
    <div class="row between"><h3><a href="#/course/${l.grade}">${esc(l.title)}</a></h3>${l.free ? '<span class="badge ok">مجاني</span>' : ""}</div>
    ${l.open ? player(l) : `<div class="empty">${l.wait ? "🔒 انجح في امتحان الحصة اللي قبلها" : l.pending ? "⏳ طلب الدفع تحت المراجعة" : "🔒 محتاجة كود أو دفع"}</div>`}
    <div class="row wrap" style="gap:8px">
      ${l.pdf ? `<button class="btn btn-outline btn-sm" onclick="getPdf(${l.id})">تحميل الملزمة</button>` : ""}
      ${exam}${hw}
      ${!l.open && !l.wait && !l.pending && l.price ? `<button class="btn btn-amber btn-sm" onclick="location.hash='#/buy/${l.id}'">ادفع ${money(l.price)}</button>` : ""}
    </div>
    ${l.hw && l.hw.done && l.hw.done.note ? `<div class="muted small">ملاحظة المدرس: ${esc(l.hw.done.note)}</div>` : ""}
  </div>`;
}
function studentView(hash) {
  if (hash.startsWith("#/board")) {
    return studentShell(`<h1>لوحة الشرف</h1><div class="card col"><table><thead><tr><th>#</th><th>الطالب</th><th>المحافظة</th><th>النقاط</th></tr></thead><tbody>
      ${(H.top || []).map((r, i) => `<tr><td class="mono">${i + 1}</td><td>${esc(r.name)}</td><td class="small">${esc(r.gov || "—")}</td><td class="mono">${r.points}</td></tr>`).join("") || '<tr><td colspan="4" class="muted center">لا توجد نتائج</td></tr>'}
    </tbody></table>${H.rank ? `<div class="okbox">ترتيبك: <span dir="ltr">#${H.rank}</span></div>` : ""}</div>
    <h2>أوائل الجمهورية</h2>
    <div class="card col"><p class="muted small">أعلى ١٠ طلاب على كل الصفوف، بنفس طريقة حساب النقاط.</p>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>الطالب</th><th>الصف</th><th>المحافظة</th><th>النقاط</th></tr></thead><tbody>
      ${(H.top_all || []).map((r, i) => `<tr><td class="mono">${i + 1}</td><td>${esc(r.name)}</td><td class="small">${esc(GRADE_LABEL[r.grade] || "")}</td><td class="small">${esc(r.gov || "—")}</td><td class="mono">${r.points}</td></tr>`).join("") || '<tr><td colspan="5" class="muted center">لا توجد نتائج لسه</td></tr>'}
    </tbody></table></div></div>`, "#/board");
  }
  if (hash.startsWith("#/booklets")) {
    const pdfs = (H.lessons || []).filter((l) => l.pdf);
    return studentShell(`<h1>الملازم والمذكرات</h1>
      <div class="card col"><h3>ملازم الحصص (PDF)</h3>
        <p class="muted small">ملزمة كل حصة بتتحمل من هنا على طول بعد ما الحصة تتفتح لك — مش محتاجة توصيل.</p>
        <div class="list">${pdfs.map((l) => `<div class="item"><span class="grow">${esc(l.title)}</span><button class="btn btn-outline btn-sm" onclick="getPdf(${l.id})">تحميل PDF</button></div>`).join("") || '<p class="muted small">مفيش ملازم PDF مرفوعة على حصصك لسه.</p>'}</div></div>
      <h2>المذكرات المطبوعة (بتوصيل)</h2>
      <p class="muted small">دي مذكرات ورقية بتتطبع وبتتوصلك، سعرها منفصل عن الاشتراك.</p>
      <div class="grid g2">${(H.booklets || []).map((b) => `<div class="card col"><h3>${esc(b.title)}</h3>
      <strong class="mono">${money(b.price)}</strong><button class="btn btn-primary btn-sm" onclick="orderBooklet(${b.id})">اطلب المذكرة</button></div>`).join("") || '<div class="empty">لا توجد مذكرات مطبوعة</div>'}</div>
      <h2>طلباتي</h2><div class="list">${(H.orders || []).map((o) => `<div class="item"><span class="grow">${esc(o.title)}</span><span class="badge">${({ new: "تم الطلب", shipped: "في الطريق", delivered: "وصلت" })[o.status] || o.status}</span></div>`).join("") || '<p class="muted small">لا توجد طلبات</p>'}</div>`, "#/booklets");
  }
  if (hash.startsWith("#/course/")) {
    const g = Number(hash.split("/")[2]) || (H.grade || 3);
    const ls = (H.lessons || []).filter((l) => Number(l.grade) === g);
    const openCount = ls.filter((l) => l.open).length;
    const doneCount = ls.filter((l) => l.exam && l.exam.passed).length;
    return studentShell(`<div class="col">
      <div class="row between wrap"><div><h1>كورس الصف ${g === 1 ? "الأول" : g === 2 ? "الثاني" : "الثالث"} الثانوي</h1>
        <div class="muted small">${ls.length} ${arPlural(ls.length, "حصة", "حصتين", "حصص")} • ${openCount} مفتوحة • ${doneCount} خلصتها</div></div>
        <a class="btn btn-outline btn-sm" href="#/lessons">رجوع</a></div>
      <div class="list">${ls.map((l) => `<div class="item">
        <div class="grow"><div class="t">${esc(l.title)}</div>
          <div class="muted small">${l.free ? "مجاني • " : ""}${l.exam && l.exam.passed ? "نجحت في امتحانها " + l.exam.best + "%" : l.open ? "مفتوحة — لسه محلتش امتحانها" : l.wait ? "مقفولة — انجح في امتحان الحصة السابقة" : l.pending ? "طلب الدفع تحت المراجعة" : "محتاجة دفع أو كود"}</div></div>
        ${l.open ? `<a class="btn btn-primary btn-sm" href="#/lesson/${l.id}">مشاهدة</a>` : l.wait ? '<span class="badge warn">مقفولة</span>' : l.pending ? '<span class="badge warn">قيد المراجعة</span>' : `${Number(l.price) > 0 ? `<a class="btn btn-amber btn-sm" href="#/buy/${l.id}">ادفع ${money(l.price)}</a>` : '<span class="badge warn">السعر مش محدد</span>'}`}</div>`).join("") || '<div class="empty">مفيش كورسات في الصف ده لسه</div>'}</div>
    </div>`, "#/lessons");
  }
  if (hash.startsWith("#/lesson/")) {
    const id = Number(hash.split("/")[2]);
    const l = (H.lessons || []).find((x) => x.id === id);
    if (!l) return studentShell(`<div class="empty">الحصة غير موجودة</div>`, "#/lessons");
    if (!l.open) return studentShell(`<div class="col"><h1>${esc(l.title)}</h1><div class="empty">الحصة مقفولة — محتاجة دفع أو كود، أو انجح في امتحان الحصة اللي قبلها</div>
      ${Number(l.price) > 0 ? `<a class="btn btn-amber" href="#/buy/${l.id}">ادفع ${money(l.price)}</a>` : '<div class="muted small">السعر لسه مش محدد من المدرس</div>'}<a class="btn btn-outline" href="#/lessons">رجوع للحصص</a></div>`, "#/lessons");
    const ex = l.exam || {};
    const cta = ex.passed ? `<div class="okbox">نجحت في امتحان الحصة بنسبة ${ex.best}%</div>`
      : ex.q && ex.q.length ? `<button class="btn btn-primary btn-block" onclick="takeExam(${l.id})">الانتقال إلى امتحان الحصة${ex.left != null ? " (" + ex.left + " محاولات)" : ""}${ex.minutes ? " • ⏱ " + ex.minutes + " دقيقة" : ""}</button>`
      : `<div class="muted small">مفيش امتحان على الحصة دي.</div>`;
    const hw = l.hw ? (l.hw.done
      ? `<div class="item"><span class="grow">واجب الحصة</span><span class="badge ${l.hw.done.mark == null ? "warn" : "ok"}">${l.hw.done.mark == null ? "مستني التصحيح" : l.hw.done.mark + "/100"}</span></div>`
      : `<div class="item"><span class="grow">واجب الحصة</span><button class="btn btn-outline btn-sm" onclick="doHomework(${l.id})">حل الواجب</button></div>`) : "";
    return studentShell(`<div class="col">
      <div class="row between wrap"><h1>${esc(l.title)}</h1><a class="btn btn-outline btn-sm" href="#/lessons">→ رجوع</a></div>
      <div id="openBox" data-lesson="${l.id}"></div>
      ${itemsFor(l.id).length ? itemsListHtml(l.id) : player(l)}
      <div class="card col"><h3>مرفقات الحصة</h3>
        ${l.pdf ? `<div class="item"><span class="grow">ملزمة الحصة (PDF)</span><button class="btn btn-outline btn-sm" onclick="getPdf(${l.id})">تحميل</button></div>` : `<p class="muted small">مفيش مرفقات على الحصة دي.</p>`}
        ${hw}
      </div>
      ${cta}
    </div>`, "#/lessons");
  }
  const rev = hash.match(/^#\/review\/(\d+)/);
  if (rev) {
    window.REV_ID = Number(rev[1]);
    return studentShell(`<div class="col" style="gap:14px"><h1>مراجعة الامتحان</h1>
      <div id="reviewBox"><div class="empty">جارٍ التحميل…</div></div></div>`, "#/results");
  }
  if (hash.startsWith("#/mistakes")) {
    return studentShell(`<div class="col" style="gap:14px"><h1>أخطائي</h1>
      <p class="muted small">كل سؤال غلطت فيه في أي امتحان، بالإجابة الصح. بيتجمع تلقائي من امتحاناتك.</p>
      <div id="mistakesBox"><div class="empty">جارٍ التحميل…</div></div></div>`, "#/");
  }
  if (hash.startsWith("#/ask")) {
    return studentShell(`<div class="col" style="gap:12px"><h1>دعم علمي</h1>
      <p class="muted small">اكتب سؤالك في المحادثة والمدرس هيرد عليك هنا. تقدر تكمّل وتضيف صور في أي وقت.</p>
      <div class="card col" style="gap:10px">
        <div id="chatBox" class="chat-list"><div class="muted small">جارٍ التحميل…</div></div>
        <div class="chat-composer">
          <textarea class="input" id="ch_body" rows="2" placeholder="اكتب رسالتك..."></textarea>
          <input type="file" id="ch_imgs" accept="image/png,image/jpeg" multiple class="hidden-file" onchange="pickedImgs(this)">
          <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('ch_imgs').click()">${icon("image", 16)} صور</button>
            <span class="muted small" id="ch_imgs_txt">مفيش صور مختارة</span>
            <div class="spacer"></div>
            <button class="btn btn-primary btn-sm" onclick="sendSupport()">إرسال</button>
          </div>
          <div id="chmsg"></div>
        </div>
      </div></div>`, "#/");
  }
  if (hash.startsWith("#/contact")) {
    const list = H.contacts || [];
    return studentShell(`<div class="col" style="gap:14px"><h1>تواصل معي</h1>
      ${list.length ? contactGroups(list) : '<div class="empty">المدرس لسه مضافش لينكات التواصل</div>'}</div>`, "#/contact");
  }
  if (hash.startsWith("#/item/")) {
    return studentShell(`<div class="col" id="itemBox"><div class="muted small">جارٍ التحميل…</div></div>`, "#/lessons");
  }
  if (hash.startsWith("#/buy/")) {
    const id = Number(hash.split("/")[2]);
    const l = (H.lessons || []).find((x) => x.id === id) || {};
    const plans = (H.courses || []).filter((p) => p.state !== "approved" && p.kind !== "lesson" && (p.lessons || []).includes(l.id));
    const pays = H.my_pays || [];
    const statusMap = { pending: ["قيد المراجعة", "warn"], approved: ["مقبول", "ok"], rejected: ["مرفوض", "err"] };
    return studentShell(`<div class="col"><h1>الشراء والدفع</h1>
      <div class="card col"><h3>نوع الاشتراك</h3>
        <div class="grid g3">
          <label class="opt"><input type="radio" name="buykind" value="lesson" checked onchange="buyKind()"> <span>حصة</span><strong class="mono">${Number(l.price) > 0 ? money(l.price) : "غير محدد"}</strong></label>
          ${plans.map((p) => `<label class="opt"><input type="radio" name="buykind" value="course:${p.id}" onchange="buyKind()"> <span>${esc(p.title)} (${KIND_LABEL[p.kind] || "كورس"})</span><strong class="mono">${money(p.price)}</strong></label>`).join("")}
        </div>
        <div class="muted small" id="buywhat">${esc(l.title || "الحصة")}</div>
      </div>
      ${collectingOpen() ? `<div class="card col"><h3>وسيلة الدفع</h3>
        <div class="grid g3">
          ${payMethods().map((m, i) => `<label class="opt"><input type="radio" name="pay_method" value="${esc(m.value)}" ${i === 0 ? "checked" : ""}> <span>${esc(m.label)}</span></label>`).join("")}
          <label class="opt"><input type="radio" name="pay_method" value="Fawry"> <span>فوري</span></label>
        </div>
        <div class="card flat col" style="gap:4px"><div class="muted small">حوّل على الأرقام دي وبعدين ارفع صورة الإيصال:</div>
          <div class="mono small" style="white-space:pre-line">${esc(H.numbers)}</div></div>
        <label class="field"><span>الرقم أو الحساب اللي حوّلت منه</span><input class="input mono" id="pay_sender" inputmode="tel"></label>
        <label class="field"><span>صورة إيصال التحويل (PNG أو JPG، أقل من 2 ميجا)</span>${filePick("pay_img", "image/png,image/jpeg")}</label>
        <button class="btn btn-primary" onclick="submitBuy(${id})">إرسال طلب الدفع</button>
        <div id="paymsg"></div>
      </div>` : `<div class="card col"><h3>وسيلة الدفع</h3><div class="empty">التحصيل مش متاح دلوقتي، تواصل مع المدرس</div></div>`}
      <div class="card col"><h3>عندك كود تفعيل؟</h3>
        <div class="row wrap" style="gap:8px"><input class="input mono grow" id="code_in" placeholder="MN-XXXXXXXXXX"><button class="btn btn-outline" onclick="doRedeem(${id})">تفعيل الكود</button></div>
      </div>
      <div class="card col"><h3>حالة الطلبات</h3>
        <div class="list">${pays.map((p) => `<div class="item"><div class="grow"><div class="t">${esc(p.title || "طلب")}</div>
          <div class="muted small">${money(p.price)} • ${esc(p.method)} • ${dOnly(p.created_at * 1000)}</div></div>
          <span class="badge ${(statusMap[p.status] || ["", ""])[1]}">${(statusMap[p.status] || [p.status, ""])[0]}</span></div>`).join("") || '<p class="muted small">مفيش طلبات دفع لسه.</p>'}</div>
      </div></div>`, "#/lessons");
  }
  if (hash.startsWith("#/results")) {
    return studentShell(`<div class="col" id="resultsBox"><h1>النتائج والدرجات</h1><div class="muted">جارٍ التحميل…</div></div>`, "#/results");
  }
  if (hash.startsWith("#/account")) {
    return studentShell(`<div class="col"><h1>حسابي</h1>
      <div class="card col">
        <div class="row between"><div><span class="muted small">الاسم</span><div><strong>${esc(H.name || "")}</strong></div></div>
          <span class="badge">${H.grade === 1 ? "الصف الأول" : H.grade === 2 ? "الصف الثاني" : "الصف الثالث"} الثانوي</span></div>
        <div class="row between"><div><span class="muted small">الموبايل</span><div class="mono">${esc(H.phone || "")}</div></div>
          <div><span class="muted small">المحافظة</span><div>${esc(H.gov || "—")}</div></div></div>
      </div>
      <div class="card col"><h3>المحافظة</h3>
        <label class="field"><span>اختار محافظتك</span><select class="input" id="acc_gov">
          <option value="">— اختار —</option>
          ${GOVS.map((g) => `<option value="${g}"${H.gov === g ? " selected" : ""}>${g}</option>`).join("")}
        </select></label>
        <button class="btn btn-primary" onclick="saveGov()">حفظ المحافظة</button>
        <div id="govmsg"></div>
      </div>
      <div class="card col"><h3>تغيير كلمة المرور</h3>
        <label class="field"><span>كلمة المرور الحالية</span><input class="input" type="password" id="acc_old"></label>
        <label class="field"><span>كلمة المرور الجديدة</span><input class="input" type="password" id="acc_new"></label>
        <button class="btn btn-primary" onclick="changePass()">حفظ</button>
        <div id="accmsg"></div>
      </div>
      <button class="btn btn-outline" onclick="logout()">تسجيل الخروج</button></div>`, "#/account");
  }
  if (hash.startsWith("#/course/")) {
    const g = Number(hash.split("/")[2]) || (H.grade || 3);
    const ls = (H.lessons || []).filter((l) => Number(l.grade) === g);
    const openCount = ls.filter((l) => l.open).length;
    const doneCount = ls.filter((l) => l.exam && l.exam.passed).length;
    return studentShell(`<div class="col">
      <div class="row between wrap"><div><h1>كورس الصف ${g === 1 ? "الأول" : g === 2 ? "الثاني" : "الثالث"} الثانوي</h1>
        <div class="muted small">${ls.length} ${arPlural(ls.length, "حصة", "حصتين", "حصص")} • ${openCount} مفتوحة • ${doneCount} خلصتها</div></div>
        <a class="btn btn-outline btn-sm" href="#/lessons">رجوع</a></div>
      <div class="list">${ls.map((l) => `<div class="item">
        <div class="grow"><div class="t">${esc(l.title)}</div>
          <div class="muted small">${l.free ? "مجاني • " : ""}${l.exam && l.exam.passed ? "نجحت في امتحانها " + l.exam.best + "%" : l.open ? "مفتوحة — لسه محلتش امتحانها" : l.wait ? "مقفولة — انجح في امتحان الحصة السابقة" : l.pending ? "طلب الدفع تحت المراجعة" : "محتاجة دفع أو كود"}</div></div>
        ${l.open ? `<a class="btn btn-primary btn-sm" href="#/lesson/${l.id}">مشاهدة</a>` : l.wait ? '<span class="badge warn">مقفولة</span>' : l.pending ? '<span class="badge warn">قيد المراجعة</span>' : `${Number(l.price) > 0 ? `<a class="btn btn-amber btn-sm" href="#/buy/${l.id}">ادفع ${money(l.price)}</a>` : '<span class="badge warn">السعر مش محدد</span>'}`}</div>`).join("") || '<div class="empty">مفيش كورسات في الصف ده لسه</div>'}</div>
    </div>`, "#/lessons");
  }
  if (hash.startsWith("#/lesson/")) {
    const id = Number(hash.split("/")[2]);
    const l = (H.lessons || []).find((x) => x.id === id);
    if (!l) return studentShell(`<div class="empty">الحصة غير موجودة</div>`, "#/lessons");
    if (!l.open) return studentShell(`<div class="col"><h1>${esc(l.title)}</h1><div class="empty">الحصة مقفولة — محتاجة دفع أو كود، أو انجح في امتحان الحصة اللي قبلها</div>
      ${Number(l.price) > 0 ? `<a class="btn btn-amber" href="#/buy/${l.id}">ادفع ${money(l.price)}</a>` : '<div class="muted small">السعر لسه مش محدد من المدرس</div>'}<a class="btn btn-outline" href="#/lessons">رجوع للحصص</a></div>`, "#/lessons");
    const ex = l.exam || {};
    const cta = ex.passed ? `<div class="okbox">نجحت في امتحان الحصة بنسبة ${ex.best}%</div>`
      : ex.q && ex.q.length ? `<button class="btn btn-primary btn-block" onclick="takeExam(${l.id})">الانتقال إلى امتحان الحصة${ex.left != null ? " (" + ex.left + " محاولات)" : ""}${ex.minutes ? " • ⏱ " + ex.minutes + " دقيقة" : ""}</button>`
      : `<div class="muted small">مفيش امتحان على الحصة دي.</div>`;
    const hw = l.hw ? (l.hw.done
      ? `<div class="item"><span class="grow">واجب الحصة</span><span class="badge ${l.hw.done.mark == null ? "warn" : "ok"}">${l.hw.done.mark == null ? "مستني التصحيح" : l.hw.done.mark + "/100"}</span></div>`
      : `<div class="item"><span class="grow">واجب الحصة</span><button class="btn btn-outline btn-sm" onclick="doHomework(${l.id})">حل الواجب</button></div>`) : "";
    return studentShell(`<div class="col">
      <div class="row between wrap"><h1>${esc(l.title)}</h1><a class="btn btn-outline btn-sm" href="#/lessons">→ رجوع</a></div>
      <div id="openBox" data-lesson="${l.id}"></div>
      ${itemsFor(l.id).length ? itemsListHtml(l.id) : player(l)}
      <div class="card col"><h3>مرفقات الحصة</h3>
        ${l.pdf ? `<div class="item"><span class="grow">ملزمة الحصة (PDF)</span><button class="btn btn-outline btn-sm" onclick="getPdf(${l.id})">تحميل</button></div>` : `<p class="muted small">مفيش مرفقات على الحصة دي.</p>`}
        ${hw}
      </div>
      ${cta}
    </div>`, "#/lessons");
  }
  if (hash.startsWith("#/buy/")) {
    const id = Number(hash.split("/")[2]);
    const l = (H.lessons || []).find((x) => x.id === id) || {};
    const plans = (H.courses || []).filter((p) => p.state !== "approved" && p.kind !== "lesson" && (p.lessons || []).includes(l.id));
    const pays = H.my_pays || [];
    const statusMap = { pending: ["قيد المراجعة", "warn"], approved: ["مقبول", "ok"], rejected: ["مرفوض", "err"] };
    return studentShell(`<div class="col"><h1>الشراء والدفع</h1>
      <div class="card col"><h3>نوع الاشتراك</h3>
        <div class="grid g3">
          <label class="opt"><input type="radio" name="buykind" value="lesson" checked onchange="buyKind()"> <span>حصة</span><strong class="mono">${Number(l.price) > 0 ? money(l.price) : "غير محدد"}</strong></label>
          ${plans.map((p) => `<label class="opt"><input type="radio" name="buykind" value="course:${p.id}" onchange="buyKind()"> <span>${esc(p.title)} (${KIND_LABEL[p.kind] || "كورس"})</span><strong class="mono">${money(p.price)}</strong></label>`).join("")}
        </div>
        <div class="muted small" id="buywhat">${esc(l.title || "الحصة")}</div>
      </div>
      ${collectingOpen() ? `<div class="card col"><h3>وسيلة الدفع</h3>
        <div class="grid g3">
          ${payMethods().map((m, i) => `<label class="opt"><input type="radio" name="pay_method" value="${esc(m.value)}" ${i === 0 ? "checked" : ""}> <span>${esc(m.label)}</span></label>`).join("")}
          <label class="opt"><input type="radio" name="pay_method" value="Fawry"> <span>فوري</span></label>
        </div>
        <div class="card flat col" style="gap:4px"><div class="muted small">حوّل على الأرقام دي وبعدين ارفع صورة الإيصال:</div>
          <div class="mono small" style="white-space:pre-line">${esc(H.numbers)}</div></div>
        <label class="field"><span>الرقم أو الحساب اللي حوّلت منه</span><input class="input mono" id="pay_sender" inputmode="tel"></label>
        <label class="field"><span>صورة إيصال التحويل (PNG أو JPG، أقل من 2 ميجا)</span>${filePick("pay_img", "image/png,image/jpeg")}</label>
        <button class="btn btn-primary" onclick="submitBuy(${id})">إرسال طلب الدفع</button>
        <div id="paymsg"></div>
      </div>` : `<div class="card col"><h3>وسيلة الدفع</h3><div class="empty">التحصيل مش متاح دلوقتي، تواصل مع المدرس</div></div>`}
      <div class="card col"><h3>عندك كود تفعيل؟</h3>
        <div class="row wrap" style="gap:8px"><input class="input mono grow" id="code_in" placeholder="MN-XXXXXXXXXX"><button class="btn btn-outline" onclick="doRedeem(${id})">تفعيل الكود</button></div>
      </div>
      <div class="card col"><h3>حالة الطلبات</h3>
        <div class="list">${pays.map((p) => `<div class="item"><div class="grow"><div class="t">${esc(p.title || "طلب")}</div>
          <div class="muted small">${money(p.price)} • ${esc(p.method)} • ${dOnly(p.created_at * 1000)}</div></div>
          <span class="badge ${(statusMap[p.status] || ["", ""])[1]}">${(statusMap[p.status] || [p.status, ""])[0]}</span></div>`).join("") || '<p class="muted small">مفيش طلبات دفع لسه.</p>'}</div>
      </div></div>`, "#/lessons");
  }
  if (hash.startsWith("#/results")) {
    return studentShell(`<div class="col" id="resultsBox"><h1>النتائج والدرجات</h1><div class="muted">جارٍ التحميل…</div></div>`, "#/results");
  }
  if (hash.startsWith("#/packages")) {
    const pk = (H.courses || []).filter((c) => c.kind !== "lesson");
    return studentShell(`<h1>الباقات والأسعار</h1>
      <p class="muted">اختار الباقة، حوّل على إنستاباي أو فودافون كاش، وبعدها ارفع صورة الإيصال — المدرس بيراجعها ويفتحلك الحصص.</p>
      <div class="grid g2">${pk.map((x) => pkgCard(x, true)).join("") || '<div class="empty">مفيش باقات لصفك لسه</div>'}</div>`, "#/packages");
  }
  if (hash.startsWith("#/account")) {
    return studentShell(`<h1>حسابي</h1><div class="card col">
      <div class="grid g2"><div><span class="muted small">الاسم</span><div>${esc(H.name)}</div></div>
      <div><span class="muted small">الموبايل</span><div class="mono">${esc(H.phone || "")}</div></div></div>
      <button class="btn btn-outline btn-sm" onclick="logout()">تسجيل الخروج</button></div>`, "#/account");
  }
  const open = (H.lessons || []).filter((l) => l.open).length;
  const lessons = hash.startsWith("#/lessons") ? (H.lessons || []) : (H.lessons || []).slice(0, 3);
  return studentShell(`<div class="col" style="gap:18px">
    <div><h1>أهلاً ${esc((H.name || "").split(" ")[0])}</h1><p class="muted">الصف ${H.grade === 3 ? "الثالث" : H.grade === 2 ? "الثاني" : "الأول"} الثانوي</p></div>
    <div class="grid g3"><div class="stat"><div class="k">${open}</div><div class="l">حصص متاحة</div></div>
      <div class="stat"><div class="k">${H.rank ? `<span dir="ltr">#${H.rank}</span>` : "—"}</div><div class="l">ترتيبك</div></div>
      <div class="stat"><div class="k">${(H.courses || []).filter((c) => c.kind !== "lesson").length}</div><div class="l">كورسات</div></div></div>
    <div class="card col"><div class="row between"><h3>أخطائي</h3><a class="btn btn-outline btn-sm" href="#/mistakes">راجع أخطائك</a></div>
      <p class="muted small">كل سؤال غلطت فيه في أي امتحان، بالإجابة الصح.</p></div>
    <div class="card col"><div class="row between"><h3>دعم علمي</h3><a class="btn btn-outline btn-sm" href="#/ask">ابعت سؤالك</a></div>
      <p class="muted small">سؤال في أي حاجة مش فاهمها — اكتبه (وصورة لو تحب) والمدرس بيرد عليك هنا.</p></div>
    <div class="card col"><div class="row between"><h3>تفعيل كود</h3></div>
      <div class="row" style="gap:8px"><input class="input mono" id="codeVal" placeholder="MN-XXXXXXXXXX"><button class="btn btn-primary" onclick="redeem()">تفعيل</button></div></div>
    <h2>الحصص</h2><div class="col">${lessons.map(lessonCard).join("") || '<div class="empty">لا توجد حصص لصفك بعد</div>'}</div>
    ${(H.courses || []).filter((c) => c.kind !== "lesson").length ? `<div class="row between"><h2>الكورسات والاشتراكات</h2><a class="btn btn-outline btn-sm" href="#/packages">كل الباقات</a></div><div class="grid g2">${(H.courses || []).filter((c) => c.kind !== "lesson").map((p) => `<div class="card col"><h3>${esc(p.title)}</h3>
      <p class="muted small">${KIND_LABEL[p.kind] || "كورس"} — ${p.count} حصة — ${Number(p.price) > 0 ? money(p.price) : "السعر مش محدد"}</p>
      ${p.state === "approved" ? '<span class="badge ok">مشترك</span>' : p.state ? '<span class="badge warn">تحت المراجعة</span>' : (Number(p.price) > 0 ? `<button class="btn btn-amber btn-sm" onclick="payCourse(${p.id}, ${p.price})">اشترك</button>` : '<span class="badge">السعر مش محدد</span>')}</div>`).join("")}</div>` : ""}
  </div>`, hash.startsWith("#/lessons") ? "#/lessons" : "#/");
}

/* ---------- admin ---------- */
function adminView(hash) {
  let tab = (hash.split("/")[2] || "stats");
  if (!allowedTabs().some(([k]) => k === tab)) tab = "stats";
  const T = { stats: statsTab, content: contentTab, exams: examsTab, grading: gradingTab, payments: paymentsTab,
    codes: codesTab, students: studentsTab, parents: parentsTab, notes: notesTab, board: boardTab, contacts: contactsTab, items: itemsTab, questions: questionsTab,
    assistants: assistantsTab, ai: aiTab, settings: settingsTab };
  const body = (T[tab] || statsTab)();
  return adminShell(body, tab);
}
function paymentsTab() {
  return `<h1>طلبات الدفع</h1><div class="col">${(H.pays || []).map((p) => `<div class="card col" style="gap:8px">
    <div class="row between"><strong>${esc(p.name)}</strong><span class="mono">${money(p.price)}</span></div>
    <div class="muted small">${esc(p.title || "")} • ${esc(p.method)} • <span class="mono">${esc(p.sender || "")}</span></div>
    ${p.img_path ? `<a class="btn btn-outline btn-sm" href="/file/${p.id}" target="_blank">عرض الإيصال</a>` : ""}
    <div class="row" style="gap:8px"><button class="btn btn-primary btn-sm" onclick="decide(${p.id},'approved')">قبول</button>
      <button class="btn btn-danger btn-sm" onclick="decide(${p.id},'rejected')">رفض</button></div></div>`).join("") || '<div class="empty">لا توجد طلبات معلقة</div>'}</div>`;
}
function studentsTab() {
  return `<h1>الطلاب</h1><div class="table-wrap"><table><thead><tr><th>الطالب</th><th>الصف</th><th>الموبايل</th><th>ولي الأمر</th><th>إجراءات</th></tr></thead><tbody>
    ${(H.students || []).map((s) => `<tr><td>${esc(s.name)}${s.online ? ' <span class="badge ok">متصل</span>' : ""}</td><td>${s.grade}</td>
      <td class="mono small">${esc(s.phone)}</td><td class="mono small">${esc(s.parent || "")}</td>
      <td><div class="row" style="gap:6px;flex-wrap:wrap">
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/2${esc(s.parent)}?text=${encodeURIComponent(s.report || "")}">تقرير واتساب</a>
        ${s.online ? `<button class="btn btn-outline btn-sm" onclick="kick(${s.id})">خروج إجباري</button>` : ""}
        <button class="btn btn-outline btn-sm" onclick="setPass(${s.id})">باسورد جديد</button>
        <button class="btn btn-outline btn-sm" onclick="setDiscount(${s.id})">خصم${(H.discounts || {})[s.id] ? " (" + H.discounts[s.id] + "%)" : ""}</button>
        <button class="btn btn-outline btn-sm" onclick="grantItem(${s.id})">منح وصول</button>
        <button class="btn btn-outline btn-sm" onclick="reopenLesson(${s.id})">فتح حصة مقفولة</button>
        ${(s.stuck || []).map((x) => `<button class="btn btn-outline btn-sm" onclick="reopen(${s.id},${x.id})">فتح ${esc(x.title)}</button>`).join("")}
      </div></td></tr>`).join("") || '<tr><td colspan="5" class="center muted">لا يوجد طلاب</td></tr>'}
  </tbody></table></div>`;
}
window.hideLesson = async (lesson, hidden) => {
  try { await call("lesson_hide", { lesson, hidden }); toast(hidden ? "الحصة اتخفت من الطلبة" : "الحصة ظهرت للطلبة"); await reload(); }
  catch (e) { toast(e.message); }
};
window.reopenLesson = async (id) => {
  const items = H.items || [];
  if (!items.length) return toast("مفيش حصص");
  const pick = prompt("اكتب رقم الحصة اللي عايز تفتحها للطالب:\n" + items.map((x, i) => `${i + 1}) ${x.t}`).join("\n"));
  if (pick === null) return;
  const it = items[Number(pick) - 1];
  if (!it) return toast("اختيار غير صحيح");
  try { await call("reopen_lesson", { user: id, lesson: it.v }); toast("الحصة اتفتحت للطالب تاني"); await reload(); } catch (e) { toast(e.message); }
};
window.setDiscount = async (id) => {
  const v = prompt("نسبة الخصم للطالب (0 إلى 90)");
  if (v === null) return;
  try { await call("discount", { id, pct: Number(v) }); toast("تم حفظ الخصم"); await reload(); } catch (e) { toast(e.message); }
};
window.grantItem = async (id) => {
  const items = H.items || [];
  if (!items.length) return toast("مفيش حصص");
  const list = items.map((x, i) => `${i + 1}) ${x.t}`).join("\n");
  const pick = prompt("اكتب رقم الحصة اللي عايز تمنحها للطالب:\n" + list);
  if (pick === null) return;
  const it = items[Number(pick) - 1];
  if (!it) return toast("اختيار غير صحيح");
  if (!confirm("منح وصول مجاني لـ " + it.t + "؟")) return;
  try { await call("grant", { id, item: it.v }); toast("تم المنح"); await reload(); } catch (e) { toast(e.message); }
};

/* ---------- boot ---------- */
async function loadHome() { H = await call("home"); }
window.addEventListener("hashchange", render);
(async () => {
  try { H = await call("home"); } catch { H = null; }
  if (!H) { try { PUB = await call("pub"); } catch { PUB = null; } }
  if (H && H.theme) document.documentElement.classList.toggle("dark", H.theme === "dark");
  document.documentElement.dataset.accent = (H && H.settings && H.settings.accent) || (PUB && PUB.accent) || "teal";
  render();
})();

/* ---------- results ---------- */
async function loadResults() {
  try {
    const r = await call("results");
    const box = document.getElementById("resultsBox");
    if (!box) return;
    box.innerHTML = `<h1>النتائج والدرجات</h1>
      <div class="grid g3"><div class="stat"><div class="k">${r.average}%</div><div class="l">المعدل التراكمي</div></div>
        <div class="stat"><div class="k">${r.rank ? `<span dir="ltr">#${r.rank}</span>` : "—"}</div><div class="l">ترتيبك</div></div>
        <div class="stat"><div class="k">${Math.round(r.points || 0)}</div><div class="l">النقاط</div></div></div>
      <div class="table-wrap"><table><thead><tr><th>الاختبار</th><th>التاريخ</th><th>الدرجة</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${(r.attempts || []).map((a) => {
        const essayGot = Number(a.essay_total || 0);
        const total = Number(a.total_marks || 0);
        const got = Math.round((Number(a.mcq || 0) + essayGot) * 100) / 100;
        return `<tr><td>${esc(a.title)}</td><td class="small">${dOnly(a.created_at * 1000)}</td>
        <td class="mono">${a.pending
          ? `اختياري ${a.mcq} من ${total}`
          : `${got} من ${total} (${a.pct}%)`}</td>
        <td>${a.pending ? '<span class="badge warn">المقالي بيتصحح — الاختياري محسوب</span>' : a.pct >= 60 ? '<span class="badge ok">ناجح</span>' : '<span class="badge err">لم تنجح</span>'}</td>
        <td>${a.pending ? "" : `<a class="btn btn-outline btn-sm" href="#/review/${a.id}">راجع الامتحان</a>`}</td></tr>`;
      }).join("") || '<tr><td colspan="5" class="center muted">لا توجد نتائج بعد</td></tr>'}
      </tbody></table></div>`;
  } catch (e) { const b = document.getElementById("resultsBox"); if (b) b.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}

/* ---------- admin: stats, exams, grading, codes, parents, notes, board, assistants ---------- */
function codesTab() {
  const codes = H.codes || [];
  return `<h1>أكواد التفعيل</h1>
    <div class="card col"><h3>توليد أكواد</h3>
      <div class="grid g2">
        <label class="field"><span>المحتوى</span><select id="c_lesson">${(H.lessons || []).map((l) => `<option value="${l.id}">${esc(l.title)}</option>`).join("")}</select></label>
        <label class="field"><span>العدد (حتى 200)</span><input class="input mono" id="c_count" type="number" value="10"></label>
      </div>
      <button class="btn btn-primary" onclick="genCodes()">توليد</button><div id="codesOut"></div></div>
    <h2>الأكواد (${codes.length})</h2>
    <div class="table-wrap"><table><thead><tr><th>الكود</th><th>المحتوى المرتبط</th><th>الحالة</th><th>استُخدم بواسطة</th></tr></thead><tbody>
      ${codes.map((c) => `<tr><td class="mono small">${esc(c.code)}</td><td>${esc(c.title || "—")}</td>
        <td>${c.used_by_name || c.used_name ? '<span class="badge warn">مُستخدم</span>' : '<span class="badge ok">متاح</span>'}</td>
        <td class="small">${c.used_name ? esc(c.used_name) + ' <span class="mono muted">' + esc(c.used_phone || "") + '</span>' : "—"}</td></tr>`).join("") || '<tr><td colspan="4" class="center muted">مفيش أكواد لسه</td></tr>'}
    </tbody></table></div>`;
}
const KIND_LABEL = { lesson: "حصة منفردة", month: "شهر", course: "كورس" };
function courseLessonsBox(kind, grade, sel) {
  if (kind === "lesson") return '<p class="muted small">الحصة المنفردة حصة واحدة — الفيديو والامتحان بتتظبط من تبويب «الامتحانات والواجبات».</p>';
  const ls = (H.lessons || []).filter((l) => Number(l.grade) === Number(grade));
  const picked = new Set(sel || []);
  return `<div class="muted small">حصص ${KIND_LABEL[kind] || "الكورس"}</div>
    <div class="col" style="gap:6px;max-height:240px;overflow:auto">${ls.map((l) => `<label class="row small" style="gap:6px"><input type="checkbox" class="cr_l" value="${l.id}" ${picked.has(l.id) ? "checked" : ""}> ${esc(l.title)}</label>`).join("") || '<span class="muted small">مفيش حصص للصف ده</span>'}</div>`;
}
window.courseKind = () => {
  const box = $("#cr_lessons_box"); if (!box) return;
  box.innerHTML = courseLessonsBox($("#cr_kind").value, Number($("#cr_grade").value), []);
};
window.editCourse = (id) => {
  const c = (H.courses || []).find((x) => x.id === id);
  if (!c) return;
  window.EDIT_COURSE = { id: c.id, kind: c.kind, grade: c.grade, title: c.title, price: c.price, days: c.days, free: c.free, lessons: c.lessons || [] };
  render();
};
window.cancelCourse = () => { window.EDIT_COURSE = null; render(); };
window.saveCourse = async () => {
  const ed = window.EDIT_COURSE || {};
  const body = { kind: $("#cr_kind").value, grade: Number($("#cr_grade").value), title: $("#cr_title").value,
    price: Number($("#cr_price").value || 0), days: Number($("#cr_days").value || 30), free: $("#cr_free").checked,
    lessons: $$(".cr_l").filter((x) => x.checked).map((x) => Number(x.value)) };
  if (ed.id) body.id = ed.id;
  try { await call("course_save", body); window.EDIT_COURSE = null; toast("تم الحفظ"); await reload(); }
  catch (e) { $("#crmsg").innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
function contentTab() {
  const all = H.courses || [];
  const list = CURGRADE ? all.filter((c) => Number(c.grade) === CURGRADE) : all;
  const ed = window.EDIT_COURSE || {};
  const kind = ed.kind || "lesson";
  const grade = ed.grade || 3;
  return `<h1>الكورسات والحصص</h1>
    <div class="row wrap" style="gap:8px;margin-bottom:14px">
      ${[[0, "الكل"], [3, "الصف الثالث"], [2, "الصف الثاني"], [1, "الصف الأول"]].map(([g, l]) => `<button class="btn ${CURGRADE === g ? "btn-primary" : "btn-outline"} btn-sm" onclick="setGrade(${g})">${l}</button>`).join("")}
    </div>
    <div class="table-wrap"><table><thead><tr><th>العنوان</th><th>الصف</th><th>النوع</th><th>الحالة السعرية</th><th>السعر</th><th>مدة الإتاحة</th><th>حصص</th><th>إجراء</th></tr></thead><tbody>
      ${list.map((c) => `<tr><td>${esc(c.title)}</td><td class="mono">${c.grade}</td>
        <td>${KIND_LABEL[c.kind] || "كورس"}</td>
        <td>${c.free ? '<span class="badge ok">مجاني</span>' : '<span class="badge">مدفوع</span>'}</td>
        <td class="mono">${c.free ? "—" : (Number(c.price) > 0 ? money(c.price) : '<span class="muted">غير محدد</span>')}</td>
        <td class="small">${c.kind === "lesson" && c.free ? "مفتوح طوال العام" : (c.days || 30) + " يوماً من التفعيل"}</td>
        <td class="mono">${c.count || 0}</td>
        <td><div class="row" style="gap:6px;flex-wrap:wrap">
          <button class="btn btn-outline btn-sm" onclick="editCourse(${c.id})">تعديل</button>
          ${c.legacy_lesson ? `<button class="btn btn-outline btn-sm" onclick="editExam(${c.legacy_lesson})">امتحان</button>` : ""}
          ${c.legacy_lesson ? `<button class="btn btn-outline btn-sm" onclick="hideLesson(${c.legacy_lesson}, ${c.hidden ? 0 : 1})">${c.hidden ? "إظهار" : "إخفاء"}</button>` : ""}
          ${c.legacy_lesson ? `<button class="btn btn-danger btn-sm" onclick="delLesson(${c.legacy_lesson})">حذف</button>` : ""}
        </div></td></tr>`).join("") || '<tr><td colspan="8" class="center muted">مفيش كورسات لسه</td></tr>'}
    </tbody></table></div>
    <h2>${ed.id ? "تعديل: " + esc(ed.title || "") : "إضافة كورس / حصة"}</h2>
    <div class="card col" style="max-width:680px;gap:12px">
      <label class="field"><span>النوع</span><select id="cr_kind" onchange="courseKind()">
        ${[["lesson", "حصة منفردة"], ["month", "شهر"], ["course", "كورس"]].map(([k, l]) => `<option value="${k}" ${kind === k ? "selected" : ""}>${l}</option>`).join("")}
      </select></label>
      <label class="field"><span>الصف</span><select id="cr_grade" onchange="courseKind()">
        ${[[3, "الثالث الثانوي"], [2, "الثاني الثانوي"], [1, "الأول الثانوي"]].map(([g, l]) => `<option value="${g}" ${Number(grade) === g ? "selected" : ""}>${l}</option>`).join("")}
      </select></label>
      <label class="field"><span>اسم الكورس / الحصة</span><input class="input" id="cr_title" value="${esc(ed.title || "")}"></label>
      <label class="field"><span>السعر (0 = غير محدد)</span><input class="input mono" id="cr_price" type="number" value="${ed.price ?? 0}"></label>
      <label class="field"><span>مدة الإتاحة بالأيام</span><input class="input mono" id="cr_days" type="number" value="${ed.days ?? 30}"></label>
      <label class="row small" style="gap:6px"><input type="checkbox" id="cr_free" ${ed.free ? "checked" : ""}> مجاني</label>
      <div id="cr_lessons_box" class="col" style="gap:6px">${courseLessonsBox(kind, grade, ed.lessons)}</div>
      <div class="row" style="gap:8px">
        <button class="btn btn-primary" onclick="saveCourse()">${ed.id ? "حفظ التعديل" : "حفظ"}</button>
        ${ed.id ? '<button class="btn btn-outline" onclick="cancelCourse()">إلغاء</button>' : ""}
      </div>
      <div id="crmsg"></div>
    </div>`;
}
window.EDIT_CONTACT = null;
function contactsTab() {
  const all = H.contacts || [];
  const ed = window.EDIT_CONTACT || {};
  const groups = [...new Set(all.map((c) => c.grp).concat(["فيسبوك", "فيديو وسوشيال", "الدعم والتواصل"]))];
  return `<h1>تواصل معي</h1>
    <p class="muted small">الكروت دي بتظهر في صفحة «تواصل معي» للطلاب وفي الرئيسية. أي كارت من غير لينك أو مخفي مش بيظهر للطلاب.</p>
    <div class="table-wrap"><table><thead><tr><th>المجموعة</th><th>الكارت</th><th>الوصف</th><th>اللينك</th><th>الترتيب</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${all.map((c) => `<tr><td class="small">${esc(c.grp)}</td><td>${esc(c.icon || "")} ${esc(c.title)}</td>
        <td class="small muted">${esc(c.dsc || "")}</td>
        <td class="small mono" style="max-width:220px;overflow:hidden;text-overflow:ellipsis">${c.url ? esc(c.url) : '<span class="badge warn">مفيش لينك</span>'}</td>
        <td class="mono">${c.sort || 0}</td><td>${c.hidden ? "مخفي" : "ظاهر"}</td>
        <td><div class="row" style="gap:6px"><button class="btn btn-outline btn-sm" onclick="editContact(${c.id})">تعديل</button>
          <button class="btn btn-danger btn-sm" onclick="delContact(${c.id})">حذف</button></div></td></tr>`).join("") || '<tr><td colspan="7" class="center muted">مفيش كروت</td></tr>'}
    </tbody></table></div>
    <h2>${ed.id ? "تعديل كارت" : "إضافة كارت"}</h2>
    <div class="card col" style="max-width:620px;gap:10px">
      <label class="field"><span>المجموعة</span><select id="ct_grp">${groups.map((g) => `<option value="${esc(g)}" ${ed.grp === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
      <label class="field"><span>اسم الكارت</span><input class="input" id="ct_title" value="${esc(ed.title || "")}"></label>
      <label class="field"><span>سطر الوصف</span><input class="input" id="ct_dsc" value="${esc(ed.dsc || "")}"></label>
      <label class="field"><span>الأيقونة</span><select id="ct_icon">${[["facebook", "فيسبوك"], ["youtube", "يوتيوب"], ["tiktok", "تيك توك"], ["instagram", "إنستجرام"], ["whatsapp", "واتساب"], ["telegram", "تليجرام"], ["support", "دعم"], ["chat", "محادثة"], ["link", "لينك"]].map(([k, l]) => `<option value="${k}" ${contactIcon(ed) === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="field"><span>اللينك (https://...)</span><input class="input mono" id="ct_url" value="${esc(ed.url || "")}"></label>
      <div class="grid g2"><label class="field"><span>الترتيب</span><input class="input mono" id="ct_sort" type="number" value="${ed.sort || 0}"></label>
      <label class="row small" style="gap:6px;align-self:end"><input type="checkbox" id="ct_hidden" ${ed.hidden ? "checked" : ""}> مخفي</label></div>
      <div class="row" style="gap:8px"><button class="btn btn-primary" onclick="saveContact()">${ed.id ? "حفظ التعديل" : "إضافة"}</button>
        ${ed.id ? '<button class="btn btn-outline" onclick="cancelContact()">إلغاء</button>' : ""}</div>
      <div id="ctmsg"></div>
    </div>`;
}
window.editContact = (id) => { const c = (H.contacts || []).find((x) => x.id === id); if (c) { window.EDIT_CONTACT = c; render(); } };
window.cancelContact = () => { window.EDIT_CONTACT = null; render(); };
window.saveContact = async () => {
  const ed = window.EDIT_CONTACT || {};
  const body = { grp: $("#ct_grp").value, title: $("#ct_title").value, dsc: $("#ct_dsc").value,
    icon: $("#ct_icon").value, url: $("#ct_url").value, sort: Number($("#ct_sort").value || 0), hidden: $("#ct_hidden").checked };
  if (ed.id) body.id = ed.id;
  try { await call("contact_save", body); window.EDIT_CONTACT = null; toast("تم الحفظ"); await reload(); }
  catch (e) { $("#ctmsg").innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.delContact = async (id) => {
  try { await call("contact_del", { id }); toast("اتحذف"); await reload(); } catch (e) { toast(e.message); }
};
window.OPEN_THREAD = null;
function questionsTab() {
  const ths = H.threads || [];
  return `<h1>أسئلة الطلاب</h1>
    <p class="muted small">كل طالب ليه محادثة. الرسايل الجديدة بتبان في الجرس فوق.</p>
    <div class="grid g2" style="align-items:start">
      <div class="col"><h2>المحادثات (${ths.length})</h2>
        ${ths.map((x) => `<div class="card col" style="gap:4px">
          <div class="row between"><strong>${esc(x.name)}</strong>${x.unread ? `<span class="badge warn">${x.unread} جديد</span>` : ""}</div>
          <div class="muted small mono">${esc(x.phone || "")} • صف ${x.grade || ""}</div>
          <div class="muted small">${esc((x.last_body || "").slice(0, 70))}</div>
          <button class="btn btn-outline btn-sm" onclick="openThread(${x.id})">فتح المحادثة</button>
        </div>`).join("") || '<div class="empty">مفيش محادثات لسه</div>'}
      </div>
      <div class="col" id="threadBox"><div class="empty">اختار محادثة</div></div>
    </div>`;
}
window.openThread = async (id) => {
  window.OPEN_THREAD = id;
  const box = document.getElementById("threadBox");
  if (box) box.innerHTML = '<div class="muted small">جارٍ التحميل…</div>';
  try {
    const r = await call("chat_thread", { thread: id });
    const msgs = r.messages || [];
    box.innerHTML = `<div class="card col" style="gap:10px">
      <div class="chat-list">${msgs.map((m) => chatBubble(m, "teacher")).join("") || '<div class="empty">مفيش رسايل</div>'}</div>
      <textarea class="input" id="tr_body" rows="3" placeholder="اكتب ردك..."></textarea>
      <div class="row" style="gap:8px"><button class="btn btn-primary btn-sm" onclick="teacherReply()">إرسال الرد</button>
        <button class="btn btn-outline btn-sm" onclick="openThread(${id})">تحديث</button></div>
      <div id="trmsg"></div></div>`;
    const list = box.querySelector(".chat-list"); if (list) list.scrollTop = list.scrollHeight;
  } catch (e) { if (box) box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.teacherReply = async () => {
  const v = ($("#tr_body") || {}).value || "";
  if (!v.trim()) return toast("اكتب الرد");
  try { await call("chat_reply", { thread: window.OPEN_THREAD, body: v }); await reload(); await openThread(window.OPEN_THREAD); }
  catch (e) { const b = $("#trmsg"); if (b) b.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.ITEM_LESSON = 0;
window.EDIT_ITEM = null;
function itemsTab() {
  const lessons = H.lessons || [];
  const lid = window.ITEM_LESSON || (lessons[0] || {}).id || 0;
  const items = (H.lesson_items || []).filter((x) => Number(x.lesson) === Number(lid)).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const ed = window.EDIT_ITEM || {};
  const kind = ed.kind || "video";
  return `<h1>أجزاء المحاضرات</h1>
    <p class="muted small">قسّم الحصة لعناصر مرتّبة: جزء شرح (فيديو) → اختبار على الجزء → واجب → حل الواجب (فيديو لكل سؤال) → امتحان تراكمي → امتحان نهائي. الطالب بيمشي عليها بالترتيب.</p>
    <label class="field" style="max-width:420px"><span>الحصة</span><select onchange="pickItemLesson(this.value)">
      ${lessons.map((l) => `<option value="${l.id}" ${Number(lid) === Number(l.id) ? "selected" : ""}>${esc(l.title)} — صف ${l.grade}</option>`).join("") || '<option>مفيش حصص</option>'}
    </select></label>
    <div class="col" style="gap:8px;margin:12px 0">
      ${items.map((it, i) => `<div class="card col" style="gap:6px">
        <div class="row between"><strong>${i + 1}. ${esc(it.title)}</strong><span class="badge">${esc(ITEM_LABEL[it.kind] || it.kind)}</span></div>
        <div class="muted small">${it.minutes ? it.minutes + " دقيقة • " : ""}${it.lock ? "لازم يجاوب صح عشان يكمّل" : "يمشي عادي لو غلط"}${it.kind === "homework" || it.kind === "solution" ? " • " + (it.hw || []).length + " سؤال" : ""}</div>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          <button class="btn btn-outline btn-sm" onclick="moveItem(${it.id}, 'up')">▲</button>
          <button class="btn btn-outline btn-sm" onclick="moveItem(${it.id}, 'down')">▼</button>
          <button class="btn btn-outline btn-sm" onclick="editItem(${it.id})">تعديل</button>
          <button class="btn btn-danger btn-sm" onclick="delItem(${it.id})">حذف</button>
        </div>
        ${it.kind === "homework" || it.kind === "solution" ? `<div class="col" style="gap:4px">${(it.hw || []).map((h) => `<div class="row between small"><span>${esc(h.title)}</span><span class="muted mono">${h.video ? "فيديو ✓" : "مفيش فيديو"}</span><button class="btn btn-outline btn-sm" onclick="editHw(${it.id}, ${h.id})">تعديل</button></div>`).join("") || '<span class="muted small">مفيش أسئلة</span>'}
          <div class="row" style="gap:6px"><input class="input" id="hw_t_${it.id}" placeholder="اسم السؤال (مثال: السؤال الأول)" style="max-width:260px"><input class="input mono" id="hw_v_${it.id}" placeholder="لينك فيديو الحل" style="max-width:300px"><button class="btn btn-primary btn-sm" onclick="addHw(${it.id})">إضافة سؤال</button></div></div>` : ""}
      </div>`).join("") || '<div class="empty">مفيش عناصر في الحصة دي</div>'}
    </div>
    <h2>${ed.id ? "تعديل عنصر" : "إضافة عنصر"}</h2>
    <div class="card col" style="max-width:680px;gap:10px">
      <label class="field"><span>النوع</span><select id="it_kind">
        ${[["video", "جزء شرح (فيديو)"], ["quiz", "اختبار على جزء"], ["homework", "واجب"], ["solution", "حل الواجب"], ["cumulative", "امتحان تراكمي"], ["final", "امتحان نهائي"]].map(([k, l]) => `<option value="${k}" ${kind === k ? "selected" : ""}>${l}</option>`).join("")}
      </select></label>
      <label class="field"><span>العنوان</span><input class="input" id="it_title" value="${esc(ed.title || "")}" placeholder="مثال: جزء الشرح (١)"></label>
      <label class="field"><span>فيديو (يوتيوب أو لينك mp4) — للشرح والحل</span><input class="input mono" id="it_video" value="${esc(ed.video || "")}"></label>
      <label class="field"><span>المدة التقريبية بالدقايق</span><input class="input mono" id="it_min" type="number" value="${ed.minutes || 0}"></label>
      <label class="field"><span>عدد المحاولات في الاختبار</span><input class="input mono" id="it_tries" type="number" min="1" max="10" value="${ed.tries || 3}"></label>
      <label class="field"><span>أسئلة الاختبار (سطر للسؤال + اختيارات، الصح بنجمة، وسطر «شرح: …» للتفسير، سطر فاضي بين الأسئلة) — للاختبارات بس</span><textarea class="input" id="it_q" rows="5">${esc(ed.q_text || "")}</textarea></label>
      <label class="row small" style="gap:6px"><input type="checkbox" id="it_lock" ${ed.lock ? "checked" : ""}> لازم يجاوب صح عشان يكمّل (لو مقفولش: يشوف الصح ويكمّل)</label>
      <div class="row" style="gap:8px"><button class="btn btn-primary" onclick="saveItem()">${ed.id ? "حفظ التعديل" : "إضافة"}</button>
      ${ed.id ? '<button class="btn btn-outline" onclick="cancelItem()">إلغاء</button>' : ""}</div>
      <div id="itmsg"></div>
    </div>`;
}
window.pickItemLesson = (v) => { window.ITEM_LESSON = Number(v); window.EDIT_ITEM = null; render(); };
window.editItem = (id) => {
  const it = (H.lesson_items || []).find((x) => x.id === id);
  if (!it) return;
  let qText = "";
  try { qText = (JSON.parse(it.q || "[]") || []).map((x) => (x.t || "") + "\n" + (x.o || []).map((o, i) => (i === x.c ? "*" : "") + o).join("\n") + (x.e ? "\nشرح: " + x.e : "")).join("\n\n"); } catch { qText = ""; }
  window.EDIT_ITEM = { id: it.id, kind: it.kind, title: it.title, video: it.video, minutes: it.minutes, lock: it.lock, q_text: qText, tries: it.tries || 3 };
  render();
};
window.cancelItem = () => { window.EDIT_ITEM = null; render(); };
window.saveItem = async () => {
  const ed = window.EDIT_ITEM || {};
  const body = { lesson: window.ITEM_LESSON, kind: $("#it_kind").value, title: $("#it_title").value,
    video: $("#it_video").value, minutes: Number($("#it_min").value || 0), q: $("#it_q").value, lock: $("#it_lock").checked, tries: Number($("#it_tries").value || 3) };
  if (ed.id) body.id = ed.id;
  try { await call("item_save", body); window.EDIT_ITEM = null; toast("تم الحفظ"); await reload(); }
  catch (e) { $("#itmsg").innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.moveItem = async (id, dir) => { try { await call("item_move", { id, dir }); await reload(); } catch (e) { toast(e.message); } };
window.delItem = async (id) => { if (!confirm("حذف العنصر؟")) return; try { await call("item_del", { id }); await reload(); } catch (e) { toast(e.message); } };
window.addHw = async (item) => {
  const t2 = $("#hw_t_" + item).value, v = $("#hw_v_" + item).value;
  if (!t2.trim()) return toast("اكتب اسم السؤال");
  try { await call("hw_save", { item, title: t2, video: v }); toast("تمت الإضافة"); await reload(); } catch (e) { toast(e.message); }
};
window.editHw = async (item, hid) => {
  const it = (H.lesson_items || []).find((x) => x.id === item);
  const h = ((it || {}).hw || []).find((x) => x.id === hid);
  if (!h) return;
  const title = prompt("اسم السؤال:", h.title);
  if (title == null) return;
  const video = prompt("لينك فيديو الحل:", h.video || "");
  if (video == null) return;
  try { await call("hw_save", { item, id: hid, title, video }); toast("تم"); await reload(); } catch (e) { toast(e.message); }
};
function aiTab() {
  const ai = H.ai || { has_key: false, used: 0, budget: 200000, pct: 0, warn: false, source: "manual", plan: "free" };
  const planLabel = ({ free: "مجانية", pro: "Pro", custom: "مخصص" })[ai.plan] || "مجانية";
  const remaining = Math.max(0, Number(ai.budget || 0) - Number(ai.used || 0));
  const resetTxt = ai.rl_reset ? (isNaN(Date.parse(ai.rl_reset)) ? String(ai.rl_reset) : new Date(ai.rl_reset).toLocaleString("ar-EG")) : "";
  const live = ai.source === "api";
  return `<h1>المساعد الذكي</h1>
    <div class="card col"><h3>مفتاح Claude (${H.role === "admin" ? "واجهة الأدمن" : "واجهة المدرس"})</h3>
      <div class="row" style="gap:8px"><input class="input mono" id="ai_key" type="password" placeholder="sk-ant-..."><button class="btn btn-primary" onclick="saveKey()">حفظ</button></div>
      <p class="muted small">كل واجهة ليها مفتاحها لوحدها، والمفتاح بيتخزن على السيرفر بس ومش بيرجع للمتصفح.</p>
      <div class="row between"><span class="muted small">حالة المفتاح</span><span class="badge ${ai.has_key ? "ok" : "warn"}">${ai.has_key ? "متظبط" : "مش متظبط"}</span></div></div>
    <div class="card col"><div class="row between"><h3>الاستهلاك</h3><span class="badge">باقة ${esc(planLabel)}</span></div>
      ${live
        ? `<div class="row between" style="align-items:flex-end">
             <div><div class="muted small">متبقي</div><strong class="mono" style="font-size:30px">${Number(remaining).toLocaleString("en-US")}</strong><span class="muted small"> توكن</span></div>
             <div class="muted small" style="text-align:left">مستخدم ${Number(ai.used).toLocaleString("en-US")} من ${Number(ai.budget).toLocaleString("en-US")}<br>${resetTxt ? "يتجدد: " + esc(resetTxt) : ""}</div>
           </div>
           <div class="progress"><span style="width:${Math.min(100, ai.pct)}%;background:${ai.warn ? "#DC2626" : "var(--teal)"};display:block;height:100%"></span></div>
           ${ai.warn ? '<div class="err">التوكن قرّب يخلص — اشحن الرصيد.</div>' : '<div class="muted small">في حدود الباقة.</div>'}
           <div class="muted small">الأرقام دي من رد Claude نفسه (آخر استدعاء: ${ai.rl_at ? new Date(ai.rl_at * 1000).toLocaleString("ar-EG") : "—"}).</div>`
        : ai.no_remaining
          ? `<div class="muted small">مستخدم لحد دلوقتي: <strong class="mono">${Number(ai.used).toLocaleString("en-US")}</strong> توكن.</div>
             <div class="err">Claude مش بيرجّع قيمة «المتبقي» للمفتاح ده، فمش هعرض رقم من عندي.</div>`
          : `<div class="row between" style="align-items:flex-end">
               <div><div class="muted small">تقديري (لسه مفيش استدعاء)</div><strong class="mono" style="font-size:30px">${Number(remaining).toLocaleString("en-US")}</strong><span class="muted small"> توكن</span></div>
               <div class="muted small" style="text-align:left">من ${Number(ai.budget).toLocaleString("en-US")}</div>
             </div>
             <div class="progress"><span style="width:${Math.min(100, ai.pct)}%;background:var(--teal);display:block;height:100%"></span></div>
             <div class="muted small">لسه مفيش أي استدعاء للـAPI بالمفتاح ده، فالرقم ده من الباقة اللي اخترتها تحت. أول ما تستخدم المساعد، الأرقام هتيجي من Claude نفسه.</div>`}
      </div>
    <div class="card col"><h3>باقة المفتاح</h3>
      <p class="muted small">اختار باقة المفتاح (مجانية / Pro / مخصص). الإعداد ده بيتسجل مع المفتاح، والأرقام المعروضة فوق بتيجي من Claude نفسه مش منه.</p>
      <div class="row wrap" style="gap:8px">
        ${[["free", "مجانية"], ["pro", "Pro"], ["custom", "مخصص"]].map(([k, l]) => `<button class="btn ${((ai.plan || "free") === k) ? "btn-primary" : "btn-outline"} btn-sm" onclick="setPlan('${k}')">${l}</button>`).join("")}
      </div>
      <div class="row" style="gap:8px"><input class="input mono" id="ai_budget" inputmode="numeric" value="${Number(ai.budget)}"><button class="btn btn-outline btn-sm" onclick="saveBudget()">حفظ رقم مخصص</button></div>
      <p class="muted small">الرقم المخصص بيتستخدم كمرجع لحد أول استدعاء فعلي للـAPI.</p></div>
    <div class="card col"><h3>المحادثة</h3>
      <div id="chatLog" class="col" style="gap:8px"></div>
      <textarea id="chatText" rows="3" placeholder="مثال: ضيف حصة للصف الثالث بعنوان كذا، أو اقبل الدفع لرقم 01012345678"></textarea>
      <label class="row small" style="gap:6px"><input type="checkbox" id="chatAuto"> نفّذ الآمن على طول (الحذف والدفع لازم موافقة)</label>
      <button class="btn btn-primary" onclick="sendChat()">إرسال</button></div>`;
}
function payMethods() {
  const raw = (H && H.settings && H.settings.pay_methods) || (PUB && PUB.pay_methods) || "";
  const rows = String(raw).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const parts = l.split("|");
    const label = (parts[0] || "").trim(), value = (parts[1] || parts[0] || "").trim();
    return { label, value };
  }).filter((x) => x.label);
  return rows.length ? rows : [{ label: "إنستاباي", value: "InstaPay" }, { label: "فودافون كاش", value: "Vodafone Cash" }];
}
function settingsTab() {
  const st = H.stats || {};
  const S2 = H.settings || {};
  return `<h1>الإعدادات</h1>
    <div class="card col"><h3>المدرس والمنصة</h3>
      <div class="grid g2">
        <label class="field"><span>اسم المنصة</span><input class="input" id="st_site" value="${esc(S2.site_name || "منصتي")}"></label>
        <label class="field"><span>اسم المدرس</span><input class="input" id="st_teacher" value="${esc(S2.teacher_name || "")}"></label>
        <label class="field"><span>المادة الدراسية</span><input class="input" id="st_subject" value="${esc(S2.subject || "الفيزياء")}"></label>
        <label class="field"><span>رقم فودافون كاش</span><input class="input mono" id="st_vf" value="${esc(S2.vf_cash || "")}" inputmode="tel"></label>
        <label class="field"><span>عنوان إنستاباي</span><input class="input mono" id="st_ip" value="${esc(S2.instapay || "")}"></label>
      </div>
      <button class="btn btn-primary" onclick="saveSettings()">حفظ بيانات المنصة</button>
      <div id="stmsg"></div></div>
    <div class="card col"><h3>حد فتح الحصة</h3>
      <p class="muted small">الطالب يقدر يفتح الحصة كام مرة. لما الحد يخلص، تفتحهاله من تاب الطلاب بزر «فتح حصة مقفولة».</p>
      <label class="field"><span>عدد مرات الفتح</span><input class="input mono" id="s_openlimit" inputmode="numeric" value="${esc(S2.open_limit || "3")}"></label>
      <button class="btn btn-primary" onclick="saveOpenLimit()">حفظ الحد</button>
      <div id="olmsg"></div></div>
    <div class="card col"><h3>طرق الدفع</h3>
      <p class="muted small">كل سطر طريقة: الاسم اللي يظهر للطالب | القيمة اللي بتتسجل في الطلب. زوّد أو اشيل براحتك — أول طريقة هي الافتراضية.</p>
      <textarea class="input" id="s_paym" rows="4">${esc(S2.pay_methods || "")}</textarea>
      <button class="btn btn-primary" onclick="savePayMethods()">حفظ طرق الدفع</button>
      <div id="paymmsg"></div></div>
    <div class="card col"><h3>أرقام التحويل</h3>
      <p class="muted small">الأرقام دي اللي بتظهر للطالب في صفحة الشراء.</p>
      <label class="field"><span>الأرقام (فودافون كاش / إنستاباي)</span><textarea class="input" id="s_numbers" rows="3">${esc(H.numbers || "")}</textarea></label>
      <button class="btn btn-primary" onclick="saveNumbers()">حفظ الأرقام</button></div>
    <div class="card col"><h3>لون المنصة</h3>
      <p class="muted small">اللون الأساسي بيتطبق على كل الصفحات في الوضعين الفاتح والليلي.</p>
      <div class="row wrap" style="gap:10px">
        ${[["teal", "تركواز", "#0F766E"], ["blue", "أزرق", "#1D4ED8"], ["purple", "بنفسجي", "#7C3AED"], ["green", "أخضر", "#15803D"], ["orange", "برتقالي", "#EA580C"], ["red", "أحمر", "#DC2626"]].map(([k, l, c]) => `<button class="swatch ${(S2.accent || "teal") === k ? "on" : ""}" onclick="setAccent('${k}')" title="${l}"><span style="background:${c}"></span>${l}</button>`).join("")}
      </div>
      <div id="accmsg"></div></div>
    <div class="card col"><h3>الصفحة الرئيسية</h3>
      <p class="muted small">كل اللي هنا بيظهر للي داخل الموقع أول مرة. سيب أي خانة فاضية وهيختفي جزءها من الصفحة.</p>
      <label class="field"><span>الجملة التعريفية (تحت اسم المدرس)</span><input class="input" id="st_tag" value="${esc(S2.hero_tagline || "")}"></label>
      <label class="field"><span>سطر تحت الجملة</span><input class="input" id="st_sub" value="${esc(S2.hero_sub || "")}"></label>
      <label class="field"><span>نبذة عن المنصة</span><textarea class="input" id="st_about" rows="4">${esc(S2.about_text || "")}</textarea></label>
      <label class="field"><span>كروت «ليه منصتنا؟» — كل سطر: العنوان | النص</span><textarea class="input" id="st_why" rows="5">${esc(whyText(S2.why_cards))}</textarea></label>
      <label class="field"><span>صورة المدرس</span>${filePick("hero_photo", "image/png,image/jpeg,image/webp")}</label>
      ${S2.hero_photo ? `<img class="logo-preview" src="${esc(S2.hero_photo)}" alt="">` : ""}
      <button class="btn btn-outline" onclick="saveHeroPhoto()">حفظ الصورة</button>
      <label class="field"><span>لينك الفيديو التعريفي (يوتيوب أو mp4)</span><input class="input mono" id="st_video" value="${esc(S2.video_url || "")}"></label>
      <label class="row small" style="gap:6px"><input type="checkbox" id="st_video_on" ${S2.video_on === "1" ? "checked" : ""}> الفيديو التعريفي يشتغل قبل المنصة</label>
      <button class="btn btn-primary" onclick="saveLanding()">حفظ الرئيسية</button>
      <div id="stlmsg"></div></div>
    <div class="card col"><h3>شعار المنصة</h3>
      <p class="muted small">PNG أو JPG أو WebP، أقصى حجم 200 كيلوبايت. الشعار بيتخزن جوه قاعدة البيانات، فبيفضل زي ما هو بعد أي تحديث للسيرفر.</p>
      ${H.logo ? `<img class="logo-preview" src="${esc(H.logo)}" alt="الشعار الحالي">` : '<div class="muted small">مفيش شعار مرفوع دلوقتي — بيتعرض حرف «م» بدلًا منه.</div>'}
      <label class="field"><span>صورة الشعار</span>${filePick("s_logo", "image/png,image/jpeg,image/webp")}</label>
      <div class="row" style="gap:8px">
        <button class="btn btn-primary" onclick="saveLogo()">حفظ الشعار</button>
        ${H.logo ? '<button class="btn btn-outline" onclick="clearLogo()">إزالة الشعار</button>' : ''}
      </div>
      <div id="logomsg"></div></div>
    <div class="card col"><h3>كلمة مرور المدرس</h3>
      <label class="field"><span>كلمة المرور الحالية</span><input class="input" type="password" id="s_old"></label>
      <label class="field"><span>كلمة المرور الجديدة (10 حروف على الأقل)</span><input class="input" type="password" id="s_new"></label>
      <button class="btn btn-primary" onclick="changeTeacherPass()">تغيير كلمة المرور</button>
      <div id="smsg"></div></div>
    <div class="card col"><h3>حالة النظام</h3>
      <div class="grid g3">
        <div class="stat"><div class="k">${st.students || 0}</div><div class="l">طالب</div></div>
        <div class="stat"><div class="k">${(H.lessons || []).length}</div><div class="l">حصة</div></div>
        <div class="stat"><div class="k">${money(st.revenue || 0)}</div><div class="l">إجمالي المحصّل</div></div>
      </div>
      <p class="muted small">النسخة الاحتياطية بتترفع على Supabase Storage بعد كل تعديل وكل ساعة، وبتترجع تلقائي لو السيرفر قام من جديد. مفاتيح المساعد الذكي بتتخزن على السيرفر بس.</p></div>`;
}

window.saveSettings = async () => {
  const body = { site_name: $("#st_site").value, teacher_name: $("#st_teacher").value, subject: $("#st_subject").value,
                 vf_cash: $("#st_vf").value, instapay: $("#st_ip").value };
  try { await call("settings", body); toast("تم حفظ بيانات المنصة"); await reload(); }
  catch (e) { $("#stmsg").innerHTML = '<div class="err">' + esc(e.message) + '</div>'; }
};
window.saveOpenLimit = async () => {
  try { await call("open_limit", { open_limit: $("#s_openlimit").value }); toast("تم حفظ الحد"); await reload(); }
  catch (e) { $("#olmsg").innerHTML = '<div class="err">' + esc(e.message) + '</div>'; }
};
window.savePayMethods = async () => {
  try { await call("pay_methods", { pay_methods: $("#s_paym").value }); toast("تم حفظ طرق الدفع"); await reload(); }
  catch (e) { $("#paymmsg").innerHTML = '<div class="err">' + esc(e.message) + '</div>'; }
};
window.saveLogo = async () => {
  const box = $("#logomsg"); box.innerHTML = "";
  const f = ($("#s_logo").files || [])[0];
  const fail = (m) => { box.innerHTML = '<div class="err">' + esc(m) + '</div>'; };
  if (!f) return fail("اختار صورة الأول");
  if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return fail("الصورة لازم تكون PNG أو JPG أو WebP");
  if (f.size > 200 * 1024) return fail("حجم الصورة " + Math.round(f.size / 1024) + " كيلوبايت — أقصى حجم 200 كيلوبايت");
  let data = "";
  try { data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("مش قادر أقرا الصورة")); r.readAsDataURL(f); }); }
  catch (e) { return fail(e.message); }
  try { await call("logo", { data }); toast("تم حفظ الشعار"); await reload(); }
  catch (e) { fail(e.message); }
};
window.clearLogo = async () => {
  try { await call("logo", { data: "" }); toast("تمت إزالة الشعار"); await reload(); } catch (e) { toast(e.message); }
};
function whyText(raw) {
  try {
    const arr = JSON.parse(raw || "[]");
    return (Array.isArray(arr) ? arr : []).map((c) => (c.t || "") + " | " + (c.x || "")).join("\n");
  } catch { return ""; }
}
window.setAccent = async (k) => {
  try { await call("settings", { accent: k }); document.documentElement.dataset.accent = k; toast("تم تغيير اللون"); await reload(); }
  catch (e) { const b = $("#accmsg"); if (b) b.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.saveLanding = async () => {
  const why = $("#st_why").value.split("\n").map((line) => {
    const i = line.indexOf("|");
    return i < 0 ? { t: line.trim(), x: "" } : { t: line.slice(0, i).trim(), x: line.slice(i + 1).trim() };
  }).filter((c) => c.t);
  try {
    await call("settings", { hero_tagline: $("#st_tag").value, hero_sub: $("#st_sub").value,
      about_text: $("#st_about").value, video_url: $("#st_video").value,
      video_on: $("#st_video_on").checked ? "1" : "", why_cards: why });
    toast("تم حفظ الرئيسية"); await reload();
  } catch (e) { $("#stlmsg").innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.saveHeroPhoto = async () => {
  const f = ($("#hero_photo").files || [])[0];
  const box = $("#stlmsg");
  if (!f) { box.innerHTML = '<div class="err">اختار صورة الأول</div>'; return; }
  if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) { box.innerHTML = '<div class="err">الصورة لازم تكون PNG أو JPG أو WebP</div>'; return; }
  if (f.size > 400 * 1024) { box.innerHTML = '<div class="err">أقصى حجم 400 كيلوبايت</div>'; return; }
  let data = "";
  try { data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error("مش قادر أقرا الصورة")); r.readAsDataURL(f); }); }
  catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; return; }
  try { await call("hero_photo", { data }); toast("تم حفظ الصورة"); await reload(); }
  catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.saveNumbers = async () => { try { await call("numbers", { numbers: $("#s_numbers").value }); toast("تم الحفظ"); await reload(); } catch (e) { toast(e.message); } };
window.changeTeacherPass = async () => {
  try { await call("passwd", { old_password: $("#s_old").value, new_password: $("#s_new").value }); toast("تم تغيير كلمة المرور"); $("#smsg").innerHTML = '<div class="okbox">اتغيرت. هتستخدمها في الدخول الجاي.</div>'; }
  catch (e) { $("#smsg").innerHTML = '<div class="err">' + esc(e.message) + '</div>'; }
};
window.saveGov = async () => {
  try {
    const g = $("#acc_gov").value;
    if (!g) { toast("اختار المحافظة الأول"); return; }
    const r = await call("setgov", { gov: g });
    H.gov = (r && r.gov) || g;
    toast("تم حفظ المحافظة");
    await reload();
  } catch (e) { toast(e.message); }
};
window.changePass = async () => {
  try { await call("passwd", { old_password: $("#acc_old").value, new_password: $("#acc_new").value }); $("#accmsg").innerHTML = '<div class="okbox">تم تغيير كلمة المرور.</div>'; }
  catch (e) { $("#accmsg").innerHTML = '<div class="err">' + esc(e.message) + '</div>'; }
};

/* ---------- actions ---------- */
async function reload() { H = await call("home"); render(); }
window.decide = async (id, status) => { try { await call("decide", { id, status }); toast("تم"); await reload(); } catch (e) { toast(e.message); } };
window.kick = async (id) => { try { await call("kick", { id }); toast("تم تسجيل الخروج"); await reload(); } catch (e) { toast(e.message); } };
window.setPass = async (id) => { const p = prompt("كلمة مرور جديدة (8 حروف)"); if (!p) return; try { await call("setpass", { id, password: p }); toast("تم"); } catch (e) { toast(e.message); } };
window.reopen = async (id, lesson) => { try { await call("reset", { id, lesson }); toast("تم فتح المحاولات"); } catch (e) { toast(e.message); } };
window.addLesson = async () => {
  try { await call("lesson", { grade: Number($("#l_grade").value), title: $("#l_title").value, video: $("#l_video").value, free: $("#l_free").checked }); toast("تمت الإضافة"); await reload(); }
  catch (e) { toast(e.message); }
};
window.setPrice = async () => { try { await call("price", { lesson: Number($("#p_lesson").value), price: Number($("#p_price").value) }); toast("تم"); await reload(); } catch (e) { toast(e.message); } };
window.setExam = async () => {
  const Q = (window.EXQ || []).map((q) => ({ type: q.type, t: (q.t || "").trim(), p: Number(q.p) || 0, o: (q.o || []).slice(), c: Number(q.c) || 0, e: (q.e || "").trim() }));
  if (!Q.length) { toast("ضيف سؤال واحد على الأقل"); return; }
  for (const q of Q) {
    if (q.t.length < 3) { toast("فيه سؤال من غير نص"); return; }
    if (!(q.p > 0)) { toast("حدد درجة كل سؤال"); return; }
    if (q.type === "mcq" && q.o.filter((x) => (x || "").trim()).length < 2) { toast("كل سؤال اختياري محتاج اختيارين على الأقل"); return; }
  }
  const t = document.getElementById("e_title"), m = document.getElementById("e_minutes");
  try {
    const r = await call("exam_save", { lesson: Number($("#e_lesson").value), pass: Number($("#e_pass").value) || 60,
      questions: Q, title: t ? t.value : "", minutes: m ? Number(m.value) : 0 });
    toast("تم حفظ الامتحان — " + r.count + " سؤال، إجمالي " + r.total + " درجة");
    await reload();
  } catch (e) { toast(e.message); }
};
window.genCodes = async () => {
  try { const r = await call("codes", { lesson: String($("#c_lesson").value), count: Number($("#c_count").value) });
    $("#codesOut").innerHTML = `<div class="okbox mono" style="white-space:pre-wrap">${r.codes.map(esc).join("\n")}</div>`; }
  catch (e) { toast(e.message); }
};
window.delLesson = async (id) => { if (!confirm("حذف الحصة؟")) return; try { await call("delete_lesson", { lesson: id }); toast("تم الحذف"); await reload(); } catch (e) { toast(e.message); } };
window.setPlan = async (plan) => {
  try {
    const body = { plan };
    if (plan === "custom") { const v = prompt("عدد التوكن للباقة المخصصة", String((H.ai && H.ai.budget) || 200000)); if (v === null) return; body.budget = String(v).trim(); }
    await call("ai_plan", body); toast("تم تحديث الباقة"); await reload();
  } catch (e) { toast(e.message); }
};
window.saveBudget = async () => {
  try { await call("ai_budget", { budget: $("#ai_budget").value }); toast("تم حفظ الحد"); await reload(); }
  catch (e) { toast(e.message); }
};
window.saveKey = async () => { try { await call("apikey", { key: $("#ai_key").value }); toast("تم حفظ المفتاح"); } catch (e) { toast(e.message); } };
window.sendChat = async () => {
  const text = $("#chatText").value.trim(); if (!text) return;
  const log = $("#chatLog");
  log.insertAdjacentHTML("beforeend", `<div class="item"><strong>أنت:</strong> ${esc(text)}</div>`);
  $("#chatText").value = "";
  try {
    const r = await call("chat", { text, auto: $("#chatAuto").checked });
    log.insertAdjacentHTML("beforeend", `<div class="item"><div><strong>المساعد:</strong> ${esc(r.reply || "")}</div></div>`);
    (r.done || []).forEach((x) => log.insertAdjacentHTML("beforeend", `<div class="okbox small">✅ ${esc(x)}</div>`));
    (r.links || []).forEach((l) => log.insertAdjacentHTML("beforeend", `<div class="card flat"><div>${esc(l.name)}</div><a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${esc(l.url)}">ابعت على واتساب</a></div>`));
    (r.actions || []).forEach((a) => log.insertAdjacentHTML("beforeend", `<div class="card flat col"><strong>${esc(a.name)}</strong><pre class="small" style="white-space:pre-wrap">${esc(JSON.stringify(a.args))}</pre>
      <button class="btn btn-primary btn-sm" onclick="approve('${esc(a.id)}', this)">موافق، نفّذ</button></div>`));
  } catch (e) { log.insertAdjacentHTML("beforeend", `<div class="err">${esc(e.message)}</div>`); }
};
window.approve = async (id, btn) => { try { await call("approve", { id }); btn.outerHTML = '<span class="badge ok">اتنفذ</span>'; } catch (e) { toast(e.message); } };
window.redeem = async () => { try { await call("redeem", { code: $("#codeVal").value }); toast("تم التفعيل"); await reload(); } catch (e) { toast(e.message); } };
window.orderBooklet = async (id) => { const a = prompt("العنوان بالتفصيل"); if (!a) return; try { await call("buy", { booklet: id, address: a }); toast("تم الطلب"); await reload(); } catch (e) { toast(e.message); } };
window.openLesson = async (lesson) => {
  const box = document.getElementById("openBox"); if (!box) return;
  const k = "mns_open_" + lesson;
  if (Date.now() - Number(sessionStorage.getItem(k) || 0) < 60000) {
    box.innerHTML = sessionStorage.getItem(k + "_msg") || "";
    return;
  }
  try {
    const r = await call("open_lesson", { lesson });
    let html, blocked = false;
    if (r.ok) html = `<div class="muted small">فتحت الحصة ${r.used} من ${r.limit} مرات</div>`;
    else { blocked = true; html = `<div class="err">فتحت الحصة ${r.limit} مرات وخلص حدّك. كلّم المدرس يفتحهالك تاني.</div>`; }
    box.innerHTML = html;
    sessionStorage.setItem(k, String(Date.now()));
    sessionStorage.setItem(k + "_msg", html);
    if (blocked) { const pl = document.querySelector(".player"); if (pl) pl.innerHTML = '<div class="empty">الحصة مقفولة لحد ما المدرس يفتحهالك تاني</div>'; }
  } catch (e) { box.innerHTML = ""; }
};
window.getPdf = async (lesson) => { try { const r = await call("getpdf", { lesson }); const a = document.createElement("a"); a.href = r.data; a.download = "lesson.pdf"; a.click(); } catch (e) { toast(e.message); } };
window.takeExam = async (lesson) => {
  const l = (H.lessons || []).find((x) => x.id === lesson); if (!l || !l.exam) return;
  const ex = l.exam;
  const box = document.createElement("div"); box.className = "modal"; box.id = "modal";
  const mins = ex.minutes || 0;
  box.innerHTML = `<div class="card col"><div class="row between wrap" style="gap:8px">
      <h3 style="margin:0">${esc(ex.title || l.title)}</h3>
      ${mins ? `<span class="badge warn mono" id="exTimer" style="font-size:15px;padding:6px 10px">${mins}:00</span>` : ""}</div>
    <div id="exq" class="col">${ex.q.map((q, i) => `<div class="col" style="gap:6px"><strong>${esc(q.t)}</strong>
      ${q.type === "essay"
        ? `<textarea class="input" id="eq${i}" name="q${i}" rows="3" placeholder="اكتب إجابتك هنا (اختياري لو هترفع صورة)"></textarea>
           <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
             <input type="file" id="ei${i}" accept="image/png,image/jpeg" class="hidden-file" onchange="pickEssayImg(${i}, this)">
             <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('ei${i}').click()">${icon("image", 16)} ارفع صورة إجابتك</button>
             <span class="muted small" id="eit${i}">صورة من كراستك (PNG أو JPG)</span>
           </div>
           <img id="eip${i}" class="essay-preview" style="display:none" alt="">`
        : q.o.map((o, k) => `<label class="row small" style="gap:6px"><input type="radio" name="q${i}" value="${k}"> ${esc(o)}</label>`).join("")}</div>`).join("")}</div>
    <div class="row" style="gap:8px"><button class="btn btn-primary" onclick="submitExam(${lesson})">تسليم</button>
      <button class="btn btn-ghost btn-sm" onclick="closeModal()">إلغاء</button></div></div>`;
  document.body.appendChild(box);
  if (mins) {
    // الموعد النهائي بيتحفظ، فلو الصفحة اتعملها تحديث العدّاد بيكمّل من حيث ما كان
    const key = "mns_exdl_" + ((H && H.phone) || "") + "_" + lesson;
    let deadline = Number(localStorage.getItem(key) || 0);
    if (!deadline || deadline < Date.now() - 5000) {
      deadline = Date.now() + mins * 60000;
      localStorage.setItem(key, String(deadline));
    }
    const paintTimer = () => {
      const el = document.getElementById("exTimer");
      if (!el) { clearInterval(window._exTimer); return false; }
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      const m = Math.floor(left / 60), s2 = left % 60;
      el.textContent = m + ":" + String(s2).padStart(2, "0");
      el.classList.toggle("err", left <= 60);
      el.classList.toggle("warn", left > 60);
      return left;
    };
    paintTimer();
    window._exTimer = setInterval(() => {
      const left = paintTimer();
      if (left === 0) {
        clearInterval(window._exTimer);
        window._exTimer = null;
        localStorage.removeItem(key);
        toast("خلص الوقت — بنسلّم إجاباتك");
        submitExam(lesson, true);
      }
    }, 1000);
  }
};
window.closeModal = () => { const m = $("#modal"); if (m) m.innerHTML = ""; };
window._essayImgs = {};
window.pickEssayImg = (i, input) => {
  const f = (input.files || [])[0];
  const txt = document.getElementById("eit" + i), prev = document.getElementById("eip" + i);
  if (!f) { delete window._essayImgs[i]; if (prev) prev.style.display = "none"; return; }
  if (!["image/png", "image/jpeg"].includes(f.type)) { toast("PNG أو JPG بس"); input.value = ""; return; }
  if (f.size > 2 * 1024 * 1024) { toast("الصورة أكبر من ٢ ميجا"); input.value = ""; return; }
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const cap = 1600;
      let w = im.width, h = im.height;
      if (w > cap || h > cap) { const k = cap / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      cv.getContext("2d").drawImage(im, 0, 0, w, h);
      let out = cv.toDataURL("image/jpeg", 0.82);
      if (out.length > 2_600_000) out = cv.toDataURL("image/jpeg", 0.6);
      window._essayImgs[i] = out;
      if (prev) { prev.src = out; prev.style.display = "block"; }
      if (txt) txt.textContent = f.name + " (اتضغطت)";
    };
    im.onerror = () => { toast("مش قادر أقرا الصورة"); input.value = ""; };
    im.src = r.result;
  };
  r.readAsDataURL(f);
};
window.submitExam = async (lesson, timedOut) => {
  const l = (H.lessons || []).find((x) => x.id === lesson);
  const d = { lesson };
  if (window._exTimer) { clearInterval(window._exTimer); window._exTimer = null; }
  try { localStorage.removeItem("mns_exdl_" + ((H && H.phone) || "") + "_" + lesson); } catch (e) {}
  l.exam.q.forEach((q, i) => {
    if (q.type === "essay") {
      const ta = document.getElementById("eq" + i); if (ta) d["q" + i] = ta.value;
      const img = (window._essayImgs || {})[i];
      if (img) d["img" + i] = img;
      if (!timedOut && !(ta && ta.value.trim()) && !img) { toast("اكتب إجابة أو ارفع صورة للسؤال " + (i + 1)); d.__missing = true; }
    }
    else { const el = $(`input[name="q${i}"]:checked`); if (el) d["q" + i] = el.value; }
  });
  if (d.__missing) { delete d.__missing; return; }
  delete d.__missing;
  try { const r = await call("submit", d); closeModal(); window._essayImgs = {}; toast(r.waiting_manual ? "تم التسليم — بيتصحح يدويًا" : "درجتك " + r.pct + "%"); await reload(); } catch (e) { toast(e.message); }
};
window.doHomework = async (lesson) => {
  const a = prompt("اكتب إجابتك"); if (!a) return;
  try { await call("answer", { lesson, answer: a }); toast("تم التسليم"); await reload(); } catch (e) { toast(e.message); }
};
window.payForm = async (lesson, price) => {
  const box = document.createElement("div"); box.className = "modal"; box.id = "modal";
  if (!collectingOpen()) {
    box.innerHTML = `<div class="card col"><h3>التحصيل مش متاح دلوقتي</h3><p class="muted small">تواصل مع المدرس لتفعيل الحصة.</p>
      <button class="btn btn-ghost btn-sm" onclick="closeModal()">تمام</button></div>`;
    document.body.appendChild(box); return;
  }
  box.innerHTML = `<div class="card col"><h3>ادفع ${money(price)}</h3><p class="muted small">حوّل على: ${esc(H.numbers || "—")}</p>
    <label class="field"><span>الوسيلة</span><select id="pay_method">${payMethods().map((m) => `<option value="${esc(m.value)}">${esc(m.label)}</option>`).join("")}</select></label>
    <label class="field"><span>رقم أو حساب المحوّل منه</span><input class="input mono" id="pay_sender"></label>
    <label class="field"><span>صورة الإيصال</span>${filePick("pay_img", "image/png,image/jpeg")}</label>
    <button class="btn btn-primary" onclick="submitPay(${lesson}, ${lesson < 0 ? "'course'" : "'lesson'"})">إرسال</button><button class="btn btn-ghost btn-sm" onclick="closeModal()">إلغاء</button></div>`;
  document.body.appendChild(box);
};
window.payPlan = async (plan, price) => { await window.payForm(-plan, price); };
window.payCourse = async (course, price) => { await window.payForm(-course, price); };
window.submitPay = async (id, kind) => {
  const f = $("#pay_img").files[0]; if (!f) return toast("ارفع صورة الإيصال");
  if (f.size > 2_000_000) return toast("الصورة أكبر من 2 ميجا");
  const img = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
  const payload = { method: $("#pay_method").value, sender: $("#pay_sender").value, img };
  if (kind === "lesson") payload.lesson = id; else if (kind === "course") payload.course = -id; else payload.plan = -id;
  try { await call("pay", payload); closeModal(); toast("تم إرسال الطلب"); await reload(); } catch (e) { toast(e.message); }
};


window.buyKind = () => {
  const v = document.querySelector('input[name="buykind"]:checked');
  const box = document.getElementById("buywhat");
  if (!v || !box) return;
  if (v.value === "lesson") { box.textContent = "الحصة الحالية"; return; }
  const p = (H.courses || []).find((x) => "course:" + x.id === v.value);
  box.textContent = p ? `${p.title} — ${KIND_LABEL[p.kind] || "كورس"} — ${p.count || 0} حصة` : "";
};
window.submitBuy = async (id) => {
  const f = $("#pay_img").files[0]; if (!f) return toast("ارفع صورة الإيصال");
  if (f.size > 2_000_000) return toast("الصورة أكبر من 2 ميجا");
  const v = document.querySelector('input[name="buykind"]:checked').value;
  const m = document.querySelector('input[name="pay_method"]:checked');
  const img = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
  const payload = { method: m ? m.value : "InstaPay", sender: $("#pay_sender").value, img };
  if (v === "lesson") payload.lesson = id; else payload.course = Number(v.split(":")[1]);
  try { await call("pay", payload); toast("تم إرسال الطلب — مستني مراجعة المدرس"); await reload(); } catch (e) { $("#paymsg").innerHTML = `<div class="err">${esc(e.message)}</div>`; }
};
window.sendQuestion = async () => {
  const box = $("#qmsg");
  const body = $("#q_body").value.trim();
  if (body.length < 5) { box.innerHTML = '<div class="err">اكتب سؤالك (٥ حروف على الأقل)</div>'; return; }
  const payload = { body };
  const files = [...(($("#q_imgs") || {}).files || [])];
  if (files.length > 5) { box.innerHTML = '<div class="err">أقصى ٥ صور للسؤال</div>'; return; }
  payload.imgs = [];
  for (const f of files) {
    if (!["image/png", "image/jpeg"].includes(f.type)) { box.innerHTML = '<div class="err">الصور لازم PNG أو JPG</div>'; return; }
    if (f.size > 2_000_000) { box.innerHTML = '<div class="err">صورة أكبر من ٢ ميجا</div>'; return; }
    payload.imgs.push(await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error("مش قادر أقرا الصورة")); r.readAsDataURL(f); }));
  }
  try { await call("ask", payload); toast("تم إرسال سؤالك"); await reload(); }
  catch (e) { box.innerHTML = '<div class="err">' + esc(e.message) + "</div>"; }
};
window.doRedeem = async (id) => {
  try { await call("redeem", { code: $("#code_in").value }); toast("الكود اتفعّل"); await reload(); } catch (e) { toast(e.message); }
};

/* ---------- boot ---------- */
async function loadHome() { H = await call("home"); }
window.addEventListener("hashchange", render);
(async () => {
  try { H = await call("home"); } catch { H = null; }
  if (!H) { try { PUB = await call("pub"); } catch { PUB = null; } }
  if (H && H.theme) document.documentElement.classList.toggle("dark", H.theme === "dark");
  document.documentElement.dataset.accent = (H && H.settings && H.settings.accent) || (PUB && PUB.accent) || "teal";
  render();
})();

/* ---------- results ---------- */
async function loadResults() {
  try {
    const r = await call("results");
    const box = document.getElementById("resultsBox");
    if (!box) return;
    box.innerHTML = `<h1>النتائج والدرجات</h1>
      <div class="grid g3"><div class="stat"><div class="k">${r.average}%</div><div class="l">المعدل التراكمي</div></div>
        <div class="stat"><div class="k">${r.rank ? `<span dir="ltr">#${r.rank}</span>` : "—"}</div><div class="l">ترتيبك</div></div>
        <div class="stat"><div class="k">${Math.round(r.points || 0)}</div><div class="l">النقاط</div></div></div>
      <div class="table-wrap"><table><thead><tr><th>الاختبار</th><th>التاريخ</th><th>الدرجة</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${(r.attempts || []).map((a) => {
        const essayGot = Number(a.essay_total || 0);
        const total = Number(a.total_marks || 0);
        const got = Math.round((Number(a.mcq || 0) + essayGot) * 100) / 100;
        return `<tr><td>${esc(a.title)}</td><td class="small">${dOnly(a.created_at * 1000)}</td>
        <td class="mono">${a.pending
          ? `اختياري ${a.mcq} من ${total}`
          : `${got} من ${total} (${a.pct}%)`}</td>
        <td>${a.pending ? '<span class="badge warn">المقالي بيتصحح — الاختياري محسوب</span>' : a.pct >= 60 ? '<span class="badge ok">ناجح</span>' : '<span class="badge err">لم تنجح</span>'}</td>
        <td>${a.pending ? "" : `<a class="btn btn-outline btn-sm" href="#/review/${a.id}">راجع الامتحان</a>`}</td></tr>`;
      }).join("") || '<tr><td colspan="5" class="center muted">لا توجد نتائج بعد</td></tr>'}
      </tbody></table></div>`;
  } catch (e) { const b = document.getElementById("resultsBox"); if (b) b.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}

/* ---------- admin: stats, exams, grading, codes, parents, notes, board, assistants ---------- */
function statsTab() {
  const st = H.stats || { by_grade: {} };
  const lessons = H.lessons || [];
  const courses = (H.courses || []).filter((c) => c.kind !== "lesson");
  const parts = H.lesson_items || [];
  const grades = [3, 2, 1].map((g) => ({ g, n: (st.by_grade || {})[g] || 0 }));
  const maxG = Math.max(1, ...grades.map((x) => x.n));
  const content = [
    { l: "حصص", n: lessons.length },
    { l: "كورسات وباقات", n: courses.length },
    { l: "أجزاء محاضرات", n: parts.length },
    { l: "امتحانات", n: (H.exams || []).length || Object.keys(H.exam_info || {}).length },
  ];
  const maxC = Math.max(1, ...content.map((x) => x.n));
  const recent = (H.pays || []).slice(0, 5);
  const hero = [
    { k: st.students || 0, l: "طالب مسجل", c: "var(--teal)" },
    { k: money(st.revenue || 0), l: "إجمالي المحصّل", c: "var(--accent-2)" },
    { k: st.pending || 0, l: "طلب دفع معلّق", c: "#F59E0B" },
    { k: st.ungraded || 0, l: "مقالي مستني تصحيح", c: "#EC4899" },
  ];
  return `<h1>الإحصائيات</h1>
    <div class="dash-hero">
      ${hero.map((h) => `<div class="hero-stat" style="--c:${h.c}">
        <div class="hs-num">${h.k}</div><div class="hs-lbl">${h.l}</div><span class="hs-bar"></span></div>`).join("")}
    </div>
    <div class="grid g2" style="margin-top:18px">
      <div class="card col"><div class="row between"><h3>الطلاب على الصفوف</h3><span class="badge">${st.students || 0} طالب</span></div>
        ${grades.map((x) => `<div class="bar-row"><span class="bar-lbl">الصف ${x.g === 3 ? "الثالث" : x.g === 2 ? "الثاني" : "الأول"}</span>
          <span class="bar-track"><i style="width:${Math.round((x.n / maxG) * 100)}%"></i></span>
          <span class="bar-val mono">${x.n}</span></div>`).join("")}</div>
      <div class="card col"><div class="row between"><h3>المحتوى على المنصة</h3><span class="badge">${lessons.length + courses.length} عنصر</span></div>
        ${content.map((x) => `<div class="bar-row"><span class="bar-lbl">${x.l}</span>
          <span class="bar-track alt"><i style="width:${Math.round((x.n / maxC) * 100)}%"></i></span>
          <span class="bar-val mono">${x.n}</span></div>`).join("")}</div>
    </div>
    <div class="grid g2" style="margin-top:18px">
      <div class="card col"><div class="row between"><h3>آخر طلبات الدفع</h3><a class="btn btn-outline btn-sm" href="#/admin/payments">كل الطلبات</a></div>
        ${recent.length ? recent.map((p) => `<div class="item"><span class="grow"><strong>${esc(p.name || "")}</strong><div class="muted small">${esc(p.title || "")} • ${esc(p.method || "")}</div></span><span class="mono">${money(p.price || 0)}</span></div>`).join("") : '<p class="muted small">مفيش طلبات معلقة.</p>'}</div>
      <div class="card col"><h3>التفاصيل</h3>
        <div class="table-wrap"><table><tbody>
          ${[["الطلاب", st.students || 0], ["المحصّل", money(st.revenue || 0)], ["طلبات دفع معلقة", st.pending || 0], ["مقالي مستني تصحيح", st.ungraded || 0],
             ["حصص", lessons.length], ["كورسات وباقات", courses.length], ["أجزاء محاضرات", parts.length]]
            .map(([l, v]) => `<tr><td>${l}</td><td class="mono">${v}</td></tr>`).join("")}
        </tbody></table></div></div>
    </div>`;
}
let CURGRADE = 0;
window.setGrade = (g) => { CURGRADE = g; render(); };
window.editDays = (id) => { const v = prompt("مدة الإتاحة بالأيام (1-365)"); if (v === null) return;
  call("days", { lesson: id, days: Number(v) }).then(() => { toast("تم تحديث المدة"); return reload(); }).catch((e) => toast(e.message)); };
window.editPrice = (id) => { const v = prompt("السعر بالجنيه"); if (v === null) return; setPriceValue(id, Number(v)); };
window.setPriceValue = async (id, price) => { try { await call("price", { lesson: id, price }); toast("تم تحديث السعر"); await reload(); } catch (e) { toast(e.message); } };
window.editExam = (id) => { location.hash = "#/admin/exams"; setTimeout(function () { var s = document.getElementById("e_lesson"); if (s) s.value = String(id); }, 300); };
function examsTab() {
  const ex = H.exam_info || {};
  const withExam = (H.lessons || []).filter((l) => ex[l.id]);
  return `<h1>الامتحانات والواجبات</h1>
    <div class="grid g2">
      <div class="card col" style="gap:10px"><h3>بناء امتحان</h3>
        <label class="field"><span>الحصة</span><select id="e_lesson" onchange="loadExam()">${(H.lessons || []).map((l) => `<option value="${l.id}">${esc(l.title)}</option>`).join("")}</select></label>
        <div class="grid g2">
          <label class="field"><span>عنوان الامتحان</span><input class="input" id="e_title" placeholder="مثال: امتحان قانون أوم"></label>
          <label class="field"><span>المدة (دقيقة — 0 = بدون وقت)</span><input class="input mono" id="e_minutes" type="number" value="0" min="0" max="240"></label>
        </div>
        <label class="field"><span>درجة النجاح %</span><input class="input mono" id="e_pass" type="number" value="60"></label>
        <div id="examBuilder" class="col" style="gap:10px"></div>
        <div class="row wrap" style="gap:8px;align-items:center">
          <button class="btn btn-outline btn-sm" onclick="addQuestion('mcq')">+ سؤال اختياري</button>
          <button class="btn btn-outline btn-sm" onclick="addQuestion('essay')">+ سؤال مقالي</button>
          <span class="muted small" id="examTotal"></span>
        </div>
        <button class="btn btn-primary" onclick="setExam()">حفظ ونشر الامتحان</button></div>
      <div class="card col"><h3>امتحانات منشورة (${withExam.length})</h3>
        <div class="list">${withExam.map((l) => `<div class="item"><div class="grow"><div class="t">${esc(l.title)}</div>
          <div class="muted small">${ex[l.id].q} سؤال • نجاح ${ex[l.id].pass}%</div></div>
          <button class="btn btn-outline btn-sm" onclick="openExam(${l.id})">تعديل</button></div>`).join("") || '<p class="muted small">مفيش امتحانات منشورة لسه.</p>'}</div></div>
    </div>`;
}
window.EXQ = [];
window.addQuestion = (type) => {
  window.EXQ.push(type === "essay" ? { type: "essay", t: "", p: 4 } : { type: "mcq", t: "", o: ["", ""], c: 0, p: 1, e: "" });
  renderExamBuilder();
};
window.delQ = (i) => { window.EXQ.splice(i, 1); renderExamBuilder(); };
window.setQType = (i, v) => {
  const q = window.EXQ[i]; if (!q) return;
  q.type = v;
  if (v === "mcq") { q.o = (q.o && q.o.length >= 2) ? q.o : ["", ""]; q.c = Number(q.c) || 0; if (!(q.p > 0)) q.p = 1; }
  else { delete q.o; delete q.c; if (!(q.p > 0)) q.p = 4; }
  renderExamBuilder();
};
window.addOpt = (i) => { const q = window.EXQ[i]; if (!q || q.type !== "mcq") return; if (q.o.length >= 6) { toast("أقصى 6 اختيارات"); return; } q.o.push(""); renderExamBuilder(); };
window.delOpt = (i, k) => { const q = window.EXQ[i]; if (!q) return; if (q.o.length <= 2) { toast("لازم اختيارين على الأقل"); return; } q.o.splice(k, 1); if (q.c >= q.o.length) q.c = q.o.length - 1; renderExamBuilder(); };
function examTotalNow() { return Math.round((window.EXQ || []).reduce((a, q) => a + (Number(q.p) || 0), 0) * 100) / 100; }
window.refreshExamTotal = () => { const el = document.getElementById("examTotal"); if (el) el.textContent = "إجمالي درجات الامتحان: " + examTotalNow(); };
function renderExamBuilder() {
  const box = document.getElementById("examBuilder");
  if (!box) return;
  const Q = window.EXQ || [];
  box.innerHTML = Q.map((q, i) => `<div class="card flat col" style="gap:8px">
      <div class="row between wrap" style="gap:8px">
        <strong>سؤال ${i + 1}</strong>
        <div class="row wrap" style="gap:8px;align-items:center">
          <select class="input" style="max-width:130px" onchange="setQType(${i}, this.value)">
            <option value="mcq"${q.type === "mcq" ? " selected" : ""}>اختياري</option>
            <option value="essay"${q.type === "essay" ? " selected" : ""}>مقالي</option>
          </select>
          <label class="row" style="gap:4px;align-items:center"><span class="muted small">الدرجة</span>
            <input class="input mono" style="max-width:90px" type="number" min="0.5" step="0.5" value="${q.p}" oninput="EXQ[${i}].p=Number(this.value); refreshExamTotal()"></label>
          <button class="btn btn-outline btn-sm" onclick="delQ(${i})">حذف</button>
        </div>
      </div>
      <textarea class="input" rows="2" placeholder="نص السؤال" oninput="EXQ[${i}].t=this.value">${esc(q.t || "")}</textarea>
      ${q.type === "mcq" ? `<div class="col" style="gap:6px">
        ${q.o.map((o, k) => `<div class="row" style="gap:6px;align-items:center">
          <input type="radio" name="cx${i}" ${k === q.c ? "checked" : ""} onchange="EXQ[${i}].c=${k}" title="الإجابة الصح">
          <input class="input grow" value="${esc(o)}" placeholder="اختيار ${k + 1}" oninput="EXQ[${i}].o[${k}]=this.value">
          <button class="btn btn-outline btn-sm" onclick="delOpt(${i},${k})">×</button>
        </div>`).join("")}
        <div class="row wrap" style="gap:8px;align-items:center"><button class="btn btn-outline btn-sm" onclick="addOpt(${i})">+ اختيار</button>
          <span class="muted small">الدائرة اللي جنب الاختيار = الإجابة الصح</span></div>
        <label class="field"><span>ليه الإجابة دي صح؟ (وبيّن ليه الباقي غلط)</span>
          <textarea class="input" rows="2" placeholder="مثال: قانون أوم بيقول الجهد = التيار × المقاومة، فالعلاقة طردية" oninput="EXQ[${i}].e=this.value">${esc(q.e || "")}</textarea></label>
      </div>` : `<div class="muted small">سؤال مقالي — الطالب يكتب إجابته والمدرس يصححها بنفسه.</div>`}
    </div>`).join("") || '<p class="muted small">مفيش أسئلة — اضغط "+ سؤال اختياري" أو "+ سؤال مقالي".</p>';
  window.refreshExamTotal();
}
window.loadExam = () => {
  const id = Number($("#e_lesson").value);
  const info = (H.exam_info || {})[id];
  window.EXQ = ((info && info.list) || []).map((q) => ({
    type: q.type === "essay" ? "essay" : "mcq",
    t: q.t || "",
    p: Number(q.p || (q.type === "essay" ? 4 : 1)),
    o: (q.o || []).slice(),
    c: Number(q.c || 0),
    e: q.e || "",
  }));
  $("#e_pass").value = info ? info.pass : 60;
  const t = document.getElementById("e_title"), m = document.getElementById("e_minutes");
  if (t) t.value = info ? (info.title || "") : "";
  if (m) m.value = info ? (info.minutes || 0) : 0;
  renderExamBuilder();
};
window.openExam = (id) => {
  const s = document.getElementById("e_lesson");
  if (s) { s.value = String(id); loadExam(); }
  window.scrollTo(0, 0);
};
window.GRADE_ATTEMPT = null;
function gradeGroups() {
  const map = new Map();
  (H.essays || []).forEach((e) => {
    if (!map.has(e.attempt)) map.set(e.attempt, { attempt: e.attempt, student: e.student, lesson: e.lesson, items: [], mcq: Number(e.mcq || 0), tm: Number(e.total_marks || 0), essayRaw: Number(e.essay_raw || 0), essayMax: Number(e.essay_max || 0) });
    map.get(e.attempt).items.push(e);
  });
  return [...map.values()];
}
function gradingTab() {
  const groups = gradeGroups();
  if (window.GRADE_ATTEMPT) {
    const g = groups.find((x) => x.attempt === window.GRADE_ATTEMPT);
    if (!g) { window.GRADE_ATTEMPT = null; return gradingTab(); }
    return studentGrading(g);
  }
  return `<h1>التصحيح اليدوي</h1>
    <div class="row wrap" style="gap:10px;margin-bottom:14px">
      <span class="badge warn">${groups.length} ${arPlural(groups.length, "طالب", "طالبين", "طلاب")} عندهم إجابات بانتظار التصحيح</span>
      <span class="muted small">افتح طالب، صحّح أسئلته واحد ورا التاني، وبعد آخر سؤال ترجع للقايمة لوحدك.</span>
    </div>
    <div class="col" style="gap:12px">${groups.map((g) => `<div class="card row between wrap" style="gap:12px">
      <div class="grow">
        <strong>${esc(g.student)}</strong>
        <div class="muted small">${esc(g.lesson)} • ${g.items.length} ${arPlural(g.items.length, "سؤال", "سؤالين", "أسئلة")} بانتظار التصحيح</div>
        <div class="muted small">الإجمالي الحالي: <strong class="mono">${g.mcq + g.essayRaw}</strong>${g.tm ? " من " + g.tm : ""} (اختياري ${g.mcq} + مقالي ${g.essayRaw}${g.essayMax ? " من " + g.essayMax : ""})</div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="openStudentGrading(${g.attempt})">ابدأ التصحيح ←</button>
    </div>`).join("") || '<div class="empty">مفيش إجابات بانتظار التصحيح دلوقتي</div>'}</div>`;
}
function studentGrading(g) {
  const items = g.items;
  const qi = Math.min(Math.max(0, Number(window.GRADE_Q) || 0), items.length - 1);
  const e = items[qi];
  const full = Number(e.points) || 4;
  const pct = Math.round(((qi) / items.length) * 100);
  const all = gradeGroups();
  const gi = all.findIndex((x) => x.attempt === Number(g.attempt));
  return `<div class="row between wrap" style="gap:10px">
      <div class="col" style="gap:4px">
        <h1 style="margin:0">${esc(g.student)}</h1>
        <span class="muted small">طالب ${gi + 1} من ${all.length}</span>
      </div>
      <div class="row wrap" style="gap:8px">
        <button class="btn btn-outline btn-sm" onclick="gradeStudentStep(-1)">→ الطالب اللي فات</button>
        <button class="btn btn-outline btn-sm" onclick="gradeStudentStep(1)">الطالب اللي بعده ←</button>
        <button class="btn btn-outline btn-sm" onclick="closeStudentGrading()">→ رجوع لقايمة الطلاب</button>
      </div>
    </div>
    <div class="student-divider" style="margin:12px 0"><span>${esc(g.lesson)}</span>
      <span class="muted small">الإجمالي الحالي: <strong class="mono">${g.mcq + g.essayRaw}</strong>${g.tm ? " من " + g.tm : ""} (اختياري ${g.mcq} + مقالي ${g.essayRaw}${g.essayMax ? " من " + g.essayMax : ""})</span></div>
    <div class="row between wrap" style="gap:8px;margin-bottom:6px">
      <strong>سؤال ${qi + 1} من ${items.length}</strong>
      <span class="muted small">${qi === items.length - 1 ? "آخر سؤال عند الطالب" : "فاضل " + (items.length - qi - 1) + " سؤال بعده"}</span>
    </div>
    <div style="height:6px;border-radius:99px;background:rgba(127,90,240,.15);overflow:hidden;margin-bottom:14px"><div style="height:100%;width:${pct}%;background:#7f5af0"></div></div>
    <div class="card col grade-card" id="grade_${e.id}" style="gap:14px">
      <div class="row between wrap"><span class="badge warn">بانتظار التصحيح</span><span class="muted small">الدرجة من ${full}</span></div>
      <div class="grade-grid">
        <div class="col" style="gap:10px">
          <div class="muted small">السؤال</div>
          <div style="white-space:pre-wrap;font-weight:600">${esc(e.qtext || essayQuestion(e))}</div>
          ${(e.imgs || []).length ? `<div class="col" style="gap:6px">${e.imgs.map((id, k) => `<a href="/qfile/${id}" target="_blank" rel="noopener"><img class="essay-img" src="/qfile/${id}" alt="صورة إجابة الطالب ${k + 1}"></a>`).join("")}</div>`
            : `<div class="muted small">مفيش صورة مرفوعة للسؤال ده.</div>`}
          ${e.text ? `<div class="muted small">نص إجابة الطالب</div><div class="answer-box" style="white-space:pre-wrap">${esc(e.text)}</div>` : ""}
        </div>
        <div class="col rubric-box" style="gap:12px">
          <div class="row between"><span class="muted small">درجة السؤال ده</span><span class="muted small">اختياري محسوب: <strong class="mono">${g.mcq}</strong></span></div>
          <div class="row wrap" style="gap:6px;align-items:center">
            <span class="muted small">الدرجة النهائية للسؤال</span>
            <input class="input mono" id="p_${e.id}" type="number" min="0.5" step="0.5" value="${full}" style="max-width:110px">
            <button class="btn btn-outline btn-sm" onclick="savePoints(${e.id})">تطبيق</button>
          </div>
          <div class="stepper">
            <button type="button" class="step-btn" onclick="stepMark(${e.id}, -1)">−</button>
            <input class="step-val mono" id="m_${e.id}" type="number" min="0" max="${full}" step="0.5" value="0" oninput="syncMarks(${e.id})">
            <button type="button" class="step-btn" onclick="stepMark(${e.id}, 1)">+</button>
            <span class="muted small">من ${full}</span>
          </div>
          <div class="row wrap quick-marks" style="gap:6px">
            ${[0, Math.round(full / 2), full].map((v) => `<button class="chip" onclick="pickMark(${e.id}, ${v})">${v}</button>`).join("")}
          </div>
          <label class="field"><span>ملاحظة للطالب (بتظهرله مع الدرجة)</span><textarea class="input" id="n_${e.id}" rows="3" placeholder="مثال: الإجابة صح بس ناقصك الوحدة"></textarea></label>
          <div class="row wrap" style="gap:8px">
            ${qi > 0 ? `<button class="btn btn-outline btn-sm" onclick="gradePrev()">→ السؤال اللي فات</button>` : ""}
            ${qi < items.length - 1
              ? `<button class="btn btn-primary btn-sm" onclick="gradeNext(${e.id})">حفظ والسؤال اللي بعده ←</button>`
              : `<button class="btn btn-primary btn-sm" onclick="gradeFinish(${e.id})">حفظ وخلّص الطالب ✓</button>`}
            <button class="btn btn-outline btn-sm" onclick="markEssay(${e.id})">حفظ بس</button>
          </div>
        </div>
      </div>
    </div>`;
}
window.GRADE_Q = 0;
window.openStudentGrading = (attempt) => { window.GRADE_ATTEMPT = attempt; window.GRADE_Q = 0; window.scrollTo(0, 0); render(); };
window.closeStudentGrading = () => { window.GRADE_ATTEMPT = null; window.GRADE_Q = 0; render(); };
window.stepMark = (id, delta) => {
  const el = document.getElementById("m_" + id); if (!el) return;
  const max = Number(el.max || 4);
  let v = Number(el.value || 0) + delta;
  v = Math.max(0, Math.min(max, v));
  el.value = String(v);
  syncMarks(id);
};
window.pickMark = (id, v) => { const el = document.getElementById("m_" + id); if (el) { el.value = String(v); syncMarks(id); } };
window.syncMarks = (id) => {
  const el = document.getElementById("m_" + id); if (!el) return;
  const card = document.getElementById("grade_" + id); if (!card) return;
  card.querySelectorAll(".quick-marks .chip").forEach((c) => c.classList.toggle("on", c.textContent.trim() === String(el.value)));
};
window.gradeNext = async (id) => {
  const ok = await window.markEssay(id, true);
  if (!ok) return;
  window.GRADE_Q = (Number(window.GRADE_Q) || 0) + 1;
  render();
  window.scrollTo(0, 0);
};
window.gradePrev = () => {
  window.GRADE_Q = Math.max(0, (Number(window.GRADE_Q) || 0) - 1);
  render();
  window.scrollTo(0, 0);
};
window.gradeFinish = async (id) => {
  const cur = Number(window.GRADE_ATTEMPT);
  const ok = await window.markEssay(id, true);
  if (!ok) return;
  window.GRADE_ATTEMPT = null;
  window.GRADE_Q = 0;
  await reload();
  const gs = gradeGroups();
  const nxt = gs.find((x) => Number(x.attempt) > cur) || gs[0] || null;
  if (nxt) {
    window.openStudentGrading(nxt.attempt);
    toast("خلصت الطالب — جاي " + nxt.student);
  } else {
    toast("خلصت كل الطلاب اللي بانتظار التصحيح");
    render();
  }
};
window.gradeStudentStep = (delta) => {
  const gs = gradeGroups();
  const i = gs.findIndex((x) => x.attempt === Number(window.GRADE_ATTEMPT));
  const j = i + delta;
  if (i < 0) return;
  if (j < 0 || j >= gs.length) { toast(delta > 0 ? "ده آخر طالب في القايمة" : "ده أول طالب في القايمة"); return; }
  window.openStudentGrading(gs[j].attempt);
};
window.savePoints = async (id) => {
  const el = document.getElementById("p_" + id);
  const v = Number(el && el.value);
  if (!(v > 0)) { toast("اكتب درجة نهائية أكبر من صفر"); return; }
  try {
    const r = await call("essay_points", { id, points: v });
    toast("الدرجة النهائية للسؤال بقت " + r.points);
    await reload();
  } catch (e) { toast(e.message); }
};
function essayQuestion(e) {
  try { const q = JSON.parse(e.examq || "[]")[e.qindex]; return q ? q.t : ""; } catch { return ""; }
}
function parentsTab() {
  return `<h1>متابعة ولي الأمر</h1>
    <p class="muted small">التقرير الأسبوعي بيتجهز لوحده لكل طالب من بيانات آخر ٧ أيام (امتحانات، واجبات، مدفوعات، ترتيبه). مفيش إرسال تلقائي — المدرس هو اللي بيفتح واتساب ويبعت.</p>
    <div class="table-wrap"><table><thead><tr><th>الطالب</th><th>ولي الأمر</th><th>تقرير الأسبوع</th><th>إجراء</th></tr></thead><tbody>
    ${(H.students || []).map((s) => `<tr><td>${esc(s.name)}<div class="muted small mono">${esc(s.phone || "")}</div></td>
      <td class="mono small">${esc(s.parent || "")}</td>
      <td class="small" style="max-width:460px;white-space:pre-wrap">${esc(s.week || "")}</td>
      <td><div class="col" style="gap:6px">
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/2${esc(s.parent || "")}?text=${encodeURIComponent(s.week || "")}">فتح واتساب</a>
        <button class="btn btn-primary btn-sm" onclick="markSent(${s.id})">تم الإرسال</button></div></td></tr>`).join("")}
  </tbody></table></div>`;
}
function notesTab() {
  return `<h1>المذكرات والطلبات</h1>
    <div class="card col"><h3>مذكرة جديدة</h3>
      <div class="grid g2"><label class="field"><span>الصف</span><select id="b_grade"><option value="1">1</option><option value="2">2</option><option value="3" selected>3</option></select></label>
        <label class="field"><span>الاسم</span><input class="input" id="b_title"></label>
        <label class="field"><span>السعر</span><input class="input mono" id="b_price" type="number"></label></div>
      <button class="btn btn-primary" onclick="addBooklet()">إضافة</button></div>
    <h2>الطلبات</h2><div class="table-wrap"><table><thead><tr><th>الطالب</th><th>المذكرة</th><th>العنوان</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${(H.orders || []).map((o) => `<tr><td>${esc(o.name)}<div class="muted small mono">${esc(o.phone || "")}</div></td><td>${esc(o.title)}</td>
        <td class="small">${esc(o.address || "")}</td><td><span class="badge">${({ new: "جديد", shipped: "تم الشحن", delivered: "تم التسليم" })[o.status] || o.status}</span></td>
        <td><div class="row" style="gap:6px"><button class="btn btn-outline btn-sm" onclick="orderStatus(${o.id},'shipped')">اتشحنت</button>
          <button class="btn btn-primary btn-sm" onclick="orderStatus(${o.id},'delivered')">وصلت</button></div></td></tr>`).join("") || '<tr><td colspan="5" class="center muted">لا توجد طلبات</td></tr>'}
    </tbody></table></div>`;
}
function boardTab() {
  const B = H.board || {};
  const grades = [["3", "الصف الثالث"], ["2", "الصف الثاني"], ["1", "الصف الأول"]];
  return `<h1>لوحة الشرف</h1><div class="card col"><p class="muted small">الترتيب بيتحسب من مجموع أفضل درجة لكل حصة، لكل صف لوحده.</p></div>
  <div class="grid g3" style="margin-top:16px">${grades.map(([g, label]) => {
    const rows = B[g] || [];
    return `<div class="card col"><h3>${label}</h3>
      ${rows.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>الطالب</th><th>المحافظة</th><th>النقاط</th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr><td class="mono">${i + 1}</td><td>${esc(r.name)}</td><td class="small">${esc(r.gov || "—")}</td><td class="mono">${r.points}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="muted small">لا توجد نتائج في الصف ده لسه.</p>`}</div>`;
  }).join("")}</div>
  <div class="card col" style="margin-top:16px"><h3>أوائل الجمهورية</h3>
    <p class="muted small">أعلى ٢٠ طالب على الصفوف التلاتة.</p>
    ${(H.board_all || []).length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>الطالب</th><th>الصف</th><th>المحافظة</th><th>النقاط</th></tr></thead><tbody>
      ${(H.board_all || []).map((r, i) => `<tr><td class="mono">${i + 1}</td><td>${esc(r.name)}</td><td class="small">${esc(GRADE_LABEL[r.grade] || "")}</td><td class="small">${esc(r.gov || "—")}</td><td class="mono">${r.points}</td></tr>`).join("")}
    </tbody></table></div>` : `<p class="muted small">لا توجد نتائج لسه.</p>`}</div>`;
}
function assistantsTab() {
  return `<h1>المساعدين والصلاحيات</h1>
    <div class="card col"><h3>مساعد جديد</h3>
      <div class="grid g2"><label class="field"><span>الاسم</span><input class="input" id="a_name"></label>
        <label class="field"><span>الموبايل</span><input class="input mono" id="a_phone"></label>
        <label class="field"><span>كلمة المرور</span><input class="input" id="a_pw" type="password"></label></div>
      <div class="row wrap" style="gap:12px">${[["payments", "مراجعة المدفوعات"], ["students", "الطلاب"], ["content", "المحتوى والتصحيح"]].map(([k, l]) => `<label class="row small" style="gap:6px"><input type="checkbox" id="a_${k}"> ${l}</label>`).join("")}</div>
      <button class="btn btn-primary" onclick="addAssistant()">إضافة</button></div>
    <div class="list">${(H.assistants || []).map((a) => `<div class="item"><div class="grow"><div class="t">${esc(a.name)}</div><div class="muted small mono">${esc(a.phone)} • ${esc(a.p || "بدون صلاحيات")}</div></div>
      <button class="btn btn-outline btn-sm" onclick="delAssistant(${a.id})">حذف</button></div>`).join("") || '<p class="muted small">لا يوجد مساعدين</p>'}</div>`;
}


/* ---------- extra admin handlers ---------- */
window.markEssay = async (id, keepPlace, finish) => {
  const el = $("#m_" + id);
  const max = Number(el.max || 4);
  const v = Number(el.value);
  if (!(el.value !== "" && v >= 0 && v <= max)) { toast("الدرجة من 0 إلى " + max); return false; }
  const mark = Math.round((v / max) * 100);
  try {
    const r = await call("essay_mark", { id, mark, note: $("#n_" + id).value });
    if (finish) { toast("تم اعتماد كل الإجابات"); await reload(); return true; }
    toast(r.waiting ? "تم حفظ الدرجة" : "تم اعتماد درجة الطالب");
    if (keepPlace) { const card = document.getElementById("grade_" + id); if (card) card.innerHTML = '<div class="okbox">تم حفظ الدرجة — الإجابة دي خلصت.</div>'; }
    else await reload();
    return true;
  } catch (e) { toast(e.message); return false; }
};
window.markSent = async (student) => {
  try { await call("parent_sent", { student, kind: "week", message: "تقرير الأسبوع" }); toast("تم"); }
  catch (e) { toast(e.message); }
};
window.addBooklet = async () => {
  try { await call("booklet", { grade: Number($("#b_grade").value), title: $("#b_title").value, price: Number($("#b_price").value) }); toast("تمت الإضافة"); }
  catch (e) { toast(e.message); }
};
window.orderStatus = async (id, status) => {
  try { await call("order", { id, status }); toast("تم"); await reload(); } catch (e) { toast(e.message); }
};
window.addAssistant = async () => {
  try {
    await call("assistant", { name: $("#a_name").value, phone: $("#a_phone").value, password: $("#a_pw").value,
      payments: $("#a_payments").checked, students: $("#a_students").checked, content: $("#a_content").checked });
    toast("تمت الإضافة"); await reload();
  } catch (e) { toast(e.message); }
};
window.delAssistant = async (id) => {
  if (!confirm("حذف المساعد؟")) return;
  try { await call("remove_assistant", { id }); toast("تم"); await reload(); } catch (e) { toast(e.message); }
};
window.setPriceFor = async (lesson) => {
  const p = prompt("السعر بالجنيه");
  if (!p) return;
  try { await call("price", { lesson, price: Number(p) }); toast("تم"); await reload(); } catch (e) { toast(e.message); }
};

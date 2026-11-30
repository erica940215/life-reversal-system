/* ⚡ 隨時抽考：把「🧠 複習」導入的題卡和「📚 今天學到什麼」合在一起，隔一段時間跳出一題考你
   - 先抽到期的，沒有到期的就從全部隨機抽（隨時都考得到）
   - 每一題的對錯都記在 quiz_log；複習卡照遺忘曲線排下次（KB.schedule），學到什麼也照遺忘曲線（learn_review）
   - 設定（開關、多久一次、一天最多幾題）在「🧠 複習」頁最上面；專注中、有其他視窗開著時不打擾
   - 不新增資料表 */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = m => (typeof showToast === "function" ? showToast(m) : console.log(m));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const today = () => (typeof getToday === "function" ? getToday() : new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10));
  const plain = t => String(t == null ? "" : t).replace(/`/g, "");
  const LS = "popQuiz";
  const DEF = { on: true, every: 30, max: 30, from: 9, to: 24, onOpen: true, v: 2 };
  let cfg = DEF; try { const o = JSON.parse(localStorage.getItem(LS) || "{}"); cfg = Object.assign({}, DEF, o.v === 2 ? o : { on: o.on !== false }); } catch (_) {}
  const st = () => { try { return JSON.parse(localStorage.getItem(LS + "St") || "{}"); } catch (_) { return {}; } };
  const setSt = o => { try { localStorage.setItem(LS + "St", JSON.stringify(o)); } catch (_) {} };
  const saveCfg = () => { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (_) {} };

  /* ---------- 題目來源 ---------- */
  async function pool() {
    const t = today();
    const [kc, ln] = await Promise.all([
      db.from("kb_cards").select("id, source_id, type, data, reps, lapses, ease, ivl, due").eq("suspended", false).in("type", ["flash", "cloze", "tf", "mcq", "analogy"]).limit(3000),
      db.from("learn_notes").select("id, day, subject, title, note, due, slain_at").eq("user_id", currentUser.id).limit(3000)]);
    const cards = (kc.data || []).filter(c => !(c.data && c.data.lang === "en" && !c.reps)).map(c => ({ kind: "kb", c, due: c.due || t })), notes = (ln.data || []).filter(n => !n.slain_at || today() < "2027-01-10").map(n => ({ kind: "ln", n, due: n.due || t }));
    return [...cards, ...notes];
  }
  function choose(items) {
    if (!items.length) return null;
    const t = today(), recent = st().recent || [], key = x => x.kind + (x.kind === "kb" ? x.c.id : x.n.id);
    const fresh = items.filter(x => !recent.includes(key(x)));
    const base = fresh.length ? fresh : items;
    const due = base.filter(x => x.due <= t);
    const pick = (due.length ? due : base)[Math.floor(Math.random() * (due.length ? due : base).length)];
    setSt(Object.assign(st(), { recent: [key(pick), ...recent].slice(0, 30) }));
    return pick;
  }

  /* ---------- 彈窗 ---------- */
  function q(x) {
    if (x.kind === "ln") { const t = String(x.n.title || ""), k = Math.max(1, Math.ceil(t.length / 3));
      /* 不直接給答案：只露出開頭三分之一，其他用底線遮住 */
      return { sub: `📚 ${x.n.subject}・${x.n.day} 學的`, q: t.slice(0, k) + "＿".repeat(Math.min(8, Math.max(2, t.length - k))), full: t, a: x.n.note || "（當時沒有寫重點）", hint: "這是你學過的哪一個重點？先把完整內容在心裡講一遍，再翻開。" }; }
    const d = x.c.data || {};
    if (x.c.type === "flash" && d.lang === "vocab") return { sub: "🔤 專有名詞・英翻中", q: plain(d.q), a: plain(d.a), hint: "這個英文專有名詞的中文是什麼？" };
    if (x.c.type === "mcq" && d.lang === "en") return { sub: "🇬🇧 英文選擇題", q: plain(d.q), o: d.o, ans: d.ans, a: d.why || "" };
    if (x.c.type === "mcq") return { sub: "🧠 複習卡・選擇題", q: plain(d.q), o: d.o, ans: d.ans, a: d.why || "" };
    if (x.c.type === "analogy") return { sub: "🧠 複習卡・比喻題", q: plain(d.analogy), o: d.o, ans: d.ans, a: d.why || "" };
    if (x.c.type === "tf") return { sub: "🧠 複習卡・是非題", q: plain(d.s), o: ["⭕ 對", "❌ 錯"], ans: d.t ? 0 : 1, a: d.why || "" };
    if (x.c.type === "cloze") return { sub: "🧠 複習卡・填空", q: String(d.text || "").replace(/\{\{.+?\}\}/g, "＿＿"), a: (String(d.text || "").match(/\{\{(.+?)\}\}/g) || []).map(s => s.slice(2, -2)).join("、"), hint: "想出空格的答案再翻開" };
    return { sub: "🧠 複習卡・問答", q: plain(d.q), a: plain(d.a), hint: "想好答案再翻開" };
  }
  function open(x, manual, how) {
    how = how || "auto";
    document.querySelector(".pq-modal")?.remove();
    const Q = q(x); let left = manual ? 0 : 45, tm = null, done = false;
    const m = document.createElement("div"); m.className = "vg-modal pq-modal";
    const draw = (phase, picked) => {
      let body = `<div class="ln-card ${phase === "ans" ? "open" : ""}"><small>${esc(Q.sub)}</small><b>${esc(phase === "ans" && Q.full ? Q.full : Q.q)}</b>${phase === "ans" ? `<p>${Q.o ? `正確答案：${esc(Q.o[Q.ans])}<br>` : `<b style="font-size:16px">${esc(Q.a)}</b>`}${Q.o && Q.a ? esc(Q.a) : ""}</p>` : Q.hint ? `<p class="ln-hint">${esc(Q.hint)}</p>` : ""}</div>`;
      if (Q.o && phase === "q") body += `<div class="pq-opts">${Q.o.map((o, i) => `<button type="button" class="btn" data-pqo="${i}">${esc(plain(o))}</button>`).join("")}</div>`;
      else if (Q.o && phase === "ans") body += `<p class="tb-note" style="text-align:center">${picked === Q.ans ? "⭕ 答對了！" : "❌ 這題要再看一下"}　已記錄</p><div class="ln-grades" style="grid-template-columns:1fr"><button type="button" class="g2" data-pqx="1">好</button></div>`;
      else if (phase === "q") body += `<button type="button" class="btn btn-primary" data-pqr="1" style="width:100%;margin-top:10px">翻開答案</button>`;
      else body += `<div class="ln-grades"><button type="button" class="g0" data-pqg="0">😵 忘了<small>明天再考</small></button><button type="button" class="g1" data-pqg="1">🤔 模糊</button><button type="button" class="g2" data-pqg="2">😊 記得</button></div>`;
      m.innerHTML = `<div class="vg-card"><div class="vg-title" style="text-align:center">⚡ 隨時抽考${how === "open" && !manual ? `・第 ${CHAIN_N - CHAIN}/${CHAIN_N} 題` : ""}</div>${!manual && phase === "q" ? `<div class="ln-timer" style="text-align:center">${left}</div>` : ""}${body}
        <div class="pq-foot">${how === "open" && !manual ? `<button type="button" class="btn ghost" data-pqx="1">${phase === "q" ? "跳過這題" : "下一題"}</button><button type="button" class="btn ghost" data-pqstop="1">今天先到這</button>` : `<button type="button" class="btn ghost" data-pqx="1">${phase === "q" ? "先跳過" : "關閉"}</button><button type="button" class="btn ghost" data-pqn="1">再考一題</button>`}</div></div>`;
    };
    const next = () => { if (how === "open" && CHAIN > 0) { CHAIN--; setTimeout(() => now(false, "open"), 500); } };
    async function grade(g) {
      if (done) return; done = true; clearInterval(tm);
      let next = "";
      try {
        if (x.kind === "kb") { if (window.KB && window.KB.schedule) { window.KB.schedule(x.c, g, "pop"); next = x.c.due; } }
        else { const { data } = await db.rpc("learn_review", { p_id: x.n.id, p_grade: g }); if (data && data.next_days) next = `${data.next_days} 天後`; if (window.LearnBox) window.LearnBox.load(); }
      } catch (_) {}
      try { await db.from("quiz_log").insert({ kind: x.kind === "kb" ? "kb" : "learn", item_id: x.kind === "kb" ? x.c.id : x.n.id, subject: x.kind === "kb" ? null : x.n.subject, question: String(Q.full || Q.q).slice(0, 300), grade: g, how: manual ? "manual" : how }); } catch (_) {}
      const s = st(); s.n = (s.day === today() ? s.n || 0 : 0) + 1; s.day = today(); setSt(s); refreshCard();
      toast((g >= 2 ? "😊 記得！" : g === 1 ? "🤔 再熟一點就好" : "😵 沒關係，很快會再考") + (next ? `　下次：${String(next).length === 10 ? Number(next.slice(5, 7)) + "/" + Number(next.slice(8)) : next}` : ""));
    }
    m.addEventListener("click", async e => {
      if (e.target.closest("[data-pqr]")) { clearInterval(tm); return draw("ans"); }
      const o = e.target.closest("[data-pqo]");
      if (o) { const i = Number(o.dataset.pqo); clearInterval(tm); draw("ans", i); await grade(i === Q.ans ? 2 : 0); return; }
      const g = e.target.closest("[data-pqg]"); if (g) { await grade(Number(g.dataset.pqg)); m.remove(); return next(); }
      if (e.target.closest("[data-pqstop]")) { clearInterval(tm); CHAIN = 0; m.remove(); return; }
      if (e.target.closest("[data-pqn]")) { clearInterval(tm); m.remove(); return now(true); }
      if (e.target.closest("[data-pqx]") || e.target === m) { clearInterval(tm); m.remove(); return next(); }
    });
    draw("q"); document.body.appendChild(m);
    if (!manual) tm = setInterval(() => { left--; const el = m.querySelector(".ln-timer"); if (el) el.textContent = Math.max(0, left); if (left <= 0) { clearInterval(tm); const el2 = m.querySelector(".ln-timer"); if (el2) el2.textContent = "⏰ 慢慢想，想好再翻開"; } }, 1000);
  }
  async function now(manual, how) {
    if (!hasDb()) return;
    let items = []; try { items = await pool(); } catch (_) {}
    const x = choose(items);
    if (!x) return manual ? toast("還沒有可以考的內容：先在「🧠 複習」導入資料，或在今日頁寫「📚 今天學到什麼」") : null;
    open(x, manual, how);
  }

  /* ---------- 自動跳出 ---------- */
  function busy() {
    try { if (typeof focusTimer !== "undefined" && focusTimer) return true; } catch (_) {}
    return !!document.querySelector(".vg-modal, .dl-bg, .ln-popq") || document.hidden;
  }
  function allowed() {
    if (!cfg.on || !hasDb() || busy()) return false;
    const h = new Date().getHours(), inWin = cfg.to <= 24 ? h >= cfg.from && h < cfg.to : h >= cfg.from || h < cfg.to - 24;
    if (!inWin) return false;
    const s = st(), n = s.day === today() ? s.n || 0 : 0;
    return n < cfg.max;
  }
  function tick() {
    if (!allowed()) return; const s = st();
    if (s.last && Date.now() - s.last < cfg.every * 60000) return;
    setSt(Object.assign(s, { last: Date.now() })); now(false, "auto");
  }
  /* 每次打開網站（或離開 10 分鐘以上再回來）連考 3～5 題 */
  let CHAIN = 0, CHAIN_N = 0;
  function onOpen() {
    if (!cfg.onOpen) return;
    const go = k => { if (allowed()) { setSt(Object.assign(st(), { last: Date.now() })); CHAIN_N = 3 + Math.floor(Math.random() * 3); CHAIN = CHAIN_N - 1; now(false, "open"); } else if (k < 40 && cfg.on) setTimeout(() => go(k + 1), 15000); };
    setTimeout(() => go(0), 6000);
  }
  let hiddenAt = 0;
  setInterval(tick, 60000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt >= 10 * 60000) onOpen(); else setTimeout(tick, 4000); });
  (function boot(k) { if (!hasDb()) { if (k < 60) setTimeout(() => boot(k + 1), 1000); return; } onOpen(); })(0);

  /* ---------- 紀錄統計 ---------- */
  let STATS = "";
  async function stats() {
    if (!hasDb()) return; const t = today(), from = new Date(new Date(t).getTime() - 6 * 864e5).toISOString().slice(0, 10);
    const { data, error } = await db.from("quiz_log").select("day, kind, question, grade, created_at").gte("day", from).order("created_at", { ascending: false }).limit(1000);
    if (error) { STATS = ""; return; }
    const rate = a => a.length ? Math.round(a.filter(r => r.grade === 2).length / a.length * 100) + "%" : "—";
    const td = data.filter(r => r.day === t);
    const last = data.slice(0, 30);
    STATS = `📊 今天答了 ${td.length} 題・記得 ${rate(td)}　｜　最近 7 天 ${data.length} 題・記得 ${rate(data)}
      ${last.length ? `<details style="margin-top:4px"><summary>📜 最近的抽考紀錄</summary>${last.map(r => `<div class="pq-log"><span>${r.grade === 2 ? "😊" : r.grade === 1 ? "🤔" : "😵"}</span>${esc(String(r.question || "").slice(0, 40))}<small>${new Date(r.created_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}・${r.kind === "kb" ? "複習卡" : "學到什麼"}</small></div>`).join("")}</details>` : ""}`;
  }
  async function refreshCard() { await stats(); if (document.getElementById("pq-card")) card(); }

  /* ---------- 複習頁上的設定卡 ---------- */
  function card() {
    const page = document.querySelector('.page[data-page="kb"]'); if (!page) return;
    let box = document.getElementById("pq-card");
    if (!box) { box = document.createElement("section"); box.className = "card"; box.id = "pq-card"; const r = page.querySelector("#kb-root"); r ? r.before(box) : page.prepend(box); }
    const s = st(), n = s.day === today() ? s.n || 0 : 0;
    box.innerHTML = `<div class="pq-top"><h2 style="margin:0">⚡ 隨時抽考</h2><button type="button" class="btn btn-primary btn-small" data-pqnow="1">現在考我</button></div>
      <p class="tr-note" style="margin:6px 0">這裡導入的題卡和「📚 今天學到什麼」寫的內容會合在一起，隔一段時間跳出一題考你。先考到期的，沒有到期的就隨機抽。專注中不會打擾。</p>
      <div class="pq-row"><label><input type="checkbox" data-pqc="on" ${cfg.on ? "checked" : ""}> 自動跳出</label>
        <label>每 <select data-pqc="every">${[15, 30, 60, 90, 120].map(v => `<option value="${v}" ${cfg.every === v ? "selected" : ""}>${v >= 60 ? v / 60 + " 小時" : v + " 分鐘"}</option>`).join("")}</select> 一題</label>
        <label>一天最多 <select data-pqc="max">${[10, 20, 30, 50, 80].map(v => `<option value="${v}" ${cfg.max === v ? "selected" : ""}>${v}</option>`).join("")}</select> 題</label>
        <label><input type="checkbox" data-pqc="onOpen" ${cfg.onOpen ? "checked" : ""}> 每次打開網站連考 3～5 題</label>
        <label><select data-pqc="from">${[6, 7, 8, 9, 10, 12, 14].map(v => `<option value="${v}" ${cfg.from === v ? "selected" : ""}>${v}:00</option>`).join("")}</select> ～ <select data-pqc="to">${[20, 22, 23, 24, 26].map(v => `<option value="${v}" ${cfg.to === v ? "selected" : ""}>${v > 24 ? "凌晨 " + (v - 24) + ":00" : v + ":00"}</option>`).join("")}</select></label></div>
      <div id="pq-stats" class="tr-note" style="margin:6px 0 0">${STATS || "紀錄載入中…"}</div>
      <p class="tr-note" style="margin:4px 0 0">今天已經考了 ${n} 題${window.LearnBox && window.LearnBox.review ? `・<a href="#" data-pqln="1">複習「今天學到什麼」到期的</a>` : ""}</p>`;
  }
  document.addEventListener("change", e => {
    const f = e.target.closest("[data-pqc]"); if (!f) return; const k = f.dataset.pqc;
    if (k === "on" || k === "onOpen") cfg[k] = f.checked; else cfg[k] = Number(f.value);
    saveCfg(); toast(cfg.on ? "⚡ 抽考設定已儲存" : "⚡ 自動抽考關了，按「現在考我」還是可以考");
  });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-pqnow]")) return now(true);
    if (e.target.closest("[data-pqln]")) { e.preventDefault(); return window.LearnBox && window.LearnBox.review(); }
  });
  if (typeof window.applyPage === "function") { const base = window.applyPage; window.applyPage = function (name) { const r = base.apply(this, arguments); if (name === "kb") { setTimeout(card, 0); refreshCard(); } return r; }; }

  const css = document.createElement("style");
  css.textContent = `
    .pq-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .pq-row { display: flex; flex-wrap: wrap; gap: 8px 14px; font-size: 13px; align-items: center; } .pq-row select { background: transparent; color: inherit; border: 1px solid rgba(127,127,127,.35); border-radius: 8px; padding: 3px 6px; }
    .pq-opts { display: grid; gap: 6px; margin-top: 10px; } .pq-opts .btn { text-align: left; white-space: normal; }
    .pq-log { font-size: 12.5px; padding: 3px 0; display: flex; gap: 6px; align-items: baseline; flex-wrap: wrap; } .pq-log small { opacity: .6; font-size: 11px; margin-left: auto; }
    .pq-foot { display: flex; gap: 8px; margin-top: 10px; } .pq-foot .btn { flex: 1; }`;
  document.head.appendChild(css);
  window.PopQuiz = { now: () => now(true), card };
})();

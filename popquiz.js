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
  /* v4（2026-12-24）：改在序光祕境練習，自動跳題全部先停；要恢復就勾「自動跳出」 */
  const DEF = { on: false, every: 30, max: 60, from: 7, to: 24, onOpen: false, v: 4 };
  let cfg = DEF; try { const o = JSON.parse(localStorage.getItem(LS) || "{}"); cfg = Object.assign({}, DEF, o.v >= 2 ? o : { on: o.on !== false }); if (cfg.v !== 4) cfg = Object.assign(cfg, { on: false, onOpen: false, v: 4 }); } catch (_) {}
  const st = () => { try { return JSON.parse(localStorage.getItem(LS + "St") || "{}"); } catch (_) { return {}; } };
  const setSt = o => { try { localStorage.setItem(LS + "St", JSON.stringify(o)); } catch (_) {} };
  /* 設定存在帳號裡（user_settings.quiz_cfg），手機電腦同步；本機也存一份 */
  const saveCfg = () => { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (_) {}
    if (hasDb()) db.from("user_settings").upsert({ user_id: currentUser.id, quiz_cfg: cfg, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).then(r => { if (r.error) console.warn("quiz_cfg", r.error.message); }); };
  async function loadCfg() { const { data } = await db.from("user_settings").select("quiz_cfg").eq("user_id", currentUser.id).maybeSingle(); if (data && data.quiz_cfg && data.quiz_cfg.v >= 2) { cfg = Object.assign({}, DEF, data.quiz_cfg); if (cfg.v !== 4) { cfg = Object.assign(cfg, { on: false, onOpen: false, v: 4 }); saveCfg(); } try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (_) {} if (document.getElementById("pq-card")) card(); } }

  /* ---------- 題目來源 ---------- */
  /* ---------- 弱點與考前衝刺 ---------- */
  const W = { wrong: {}, recentWrong: new Set(), src: {}, exam: null, examName: "" };
  const keyOf = x => x.kind + (x.kind === "kb" ? x.c.id : x.n.id);
  const subjOf = x => x.kind === "kb" ? (W.src[x.c.source_id] || "") : (x.n.subject || "");
  const isWeak = x => ((x.kind === "kb" ? x.c.lapses : x.n.lapses) || 0) >= 3 || (W.wrong[keyOf(x)] || 0) >= 3;
  const everWrong = x => ((x.kind === "kb" ? x.c.lapses : x.n.lapses) || 0) > 0 || (W.wrong[keyOf(x)] || 0) > 0;
  /* 科目名稱對到推甄進度的科目 */
  const normSubj = s => { s = String(s || ""); return /計概|計算機/.test(s) ? "計概" : /MIS|管理資訊/i.test(s) ? "MIS" : /資料庫|DB/i.test(s) ? "資料庫" : /網路|network/i.test(s) ? "網路" : /資安|資訊安全/.test(s) ? "資訊安全" : /^AI|人工智慧|生成式/i.test(s) ? "AI" : s; };
  const CRAM_START = "2026-12-21";
  window.Cram = { on: () => { const t = today(); return t >= CRAM_START && (!W.exam || t <= W.exam); }, days: () => W.exam ? Math.round((new Date(W.exam) - new Date(today())) / 864e5) : null };
  async function loadWeak() {
    const t = today(), from = new Date(new Date(t).getTime() - 45 * 864e5).toISOString().slice(0, 10), y = new Date(new Date(t).getTime() - 2 * 864e5).toISOString().slice(0, 10);
    const yd = new Date(new Date(t).getTime() - 864e5).toISOString().slice(0, 10);
    const [ql, ks, ex, kl] = await Promise.all([
      db.from("quiz_log").select("kind, item_id, grade, day").gte("day", from).limit(5000),
      db.from("kb_sources").select("id, subject").limit(500),
      db.from("exams").select("name, exam_date").gte("exam_date", t).order("exam_date").limit(1),
      db.from("kb_log").select("card_id, grade, day").gte("day", yd).eq("grade", 0).limit(2000)]);
    W.wrong = {}; W.recentWrong = new Set();
    (ql.data || []).forEach(r => { if (r.grade !== 0) return; const k = (r.kind === "kb" ? "kb" : "ln") + r.item_id; W.wrong[k] = (W.wrong[k] || 0) + 1; if (r.day >= yd) W.recentWrong.add(k); });
    /* 🔥 錯題 24 小時內再碰一次：昨天、今天在抽考或 🧠 複習答錯的題 */
    (kl.data || []).forEach(r => W.recentWrong.add("kb" + r.card_id));
    W.src = {}; (ks.data || []).forEach(r => { W.src[r.id] = r.subject; });
    const e = ex.data && ex.data[0]; W.exam = e ? e.exam_date : null; W.examName = e ? e.name : "";
  }
  async function pool(raw) {
    const t = today();
    const [kc, ln] = await Promise.all([
      db.from("kb_cards").select("id, source_id, point_id, type, data, reps, lapses, ease, ivl, due").eq("suspended", false).in("type", ["flash", "cloze", "tf", "mcq", "analogy", "short"]).limit(3000),
      db.from("learn_notes").select("id, day, subject, title, note, due, slain_at, lapses").eq("user_id", currentUser.id).limit(3000), loadWeak(), loadMeta()]);
    const cards = (kc.data || []).filter(c => !(c.data && c.data.lang === "en" && !c.reps)).map(c => ({ kind: "kb", c, due: c.due || t })), notes = (ln.data || []).filter(n => !n.slain_at || today() < "2027-01-10").map(n => ({ kind: "ln", n, due: n.due || t }));
    let all = [...cards, ...notes];
    all.forEach(x => { const m = metaOf(x); x.src = m.label; x.cur = isCur(m); });
    /* 考前衝刺期：只出錯過的題目和英文選擇題 */
    if (!raw && window.Cram.on()) { const f = all.filter(x => everWrong(x) || (x.kind === "kb" && x.c.data && x.c.data.lang === "en")); if (f.length) all = f; }
    return all;
  }
  /* ---------- 這週在讀的章節（推甄進度 前 3 天～後 4 天）---------- */
  const M = { at: 0, src: {}, pt: {}, kw: [] };
  async function loadMeta() {
    if (Date.now() - M.at < 10 * 60e3) return; M.at = Date.now();
    const t = today(), a = new Date(t + "T00:00:00Z"); a.setUTCDate(a.getUTCDate() - 3); const b = new Date(t + "T00:00:00Z"); b.setUTCDate(b.getUTCDate() + 4);
    const [ks, kp, si] = await Promise.all([db.from("kb_sources").select("id, subject, title").limit(500), db.from("kb_points").select("id, source_id, section, title").limit(5000),
      db.from("study_items").select("subject, title").eq("user_id", currentUser.id).gte("plan_date", a.toISOString().slice(0, 10)).lte("plan_date", b.toISOString().slice(0, 10))]);
    M.src = {}; (ks.data || []).forEach(r => { M.src[r.id] = r; }); M.pt = {}; (kp.data || []).forEach(r => { M.pt[r.id] = r; });
    /* 從「CH3 死結」「CH2 數位邏輯」抓出：科目 + 章號 + 關鍵詞 */
    M.kw = (si.data || []).filter(r => !/刷題|作業/.test(r.subject + r.title)).map(r => { const ch = (/CH\s*(\d+)/i.exec(r.title) || [])[1];
      const words = String(r.title).replace(/CH\s*\d+/ig, "").replace(/p\.[\d–-]+/g, "").split(/[\s、／/，,：:（）()]+/).filter(w => w.length >= 2);
      return { subj: normSubj(r.subject), ch, words }; });
  }
  function metaOf(x) {
    if (x.kind === "ln") return { subj: normSubj(x.n.subject), text: String(x.n.title || ""), label: `${normSubj(x.n.subject) || x.n.subject || ""}・${x.n.day || ""} 學的` };
    const s = M.src[x.c.source_id] || {}, p = M.pt[x.c.point_id] || {};
    return { subj: normSubj(s.subject), text: `${s.title || ""} ${p.section || ""} ${p.title || ""}`, label: [normSubj(s.subject) || s.subject, s.title, p.section && p.section !== s.title ? p.section : ""].filter(Boolean).join("・") };
  }
  function isCur(m) {
    return M.kw.some(k => (!k.subj || !m.subj || k.subj === m.subj) && (k.words.some(w => m.text.includes(w)) || (k.ch && new RegExp(`(CH\\s*${k.ch}\\b|第${"零一二三四五六七八九十"[k.ch] || k.ch}章)`, "i").test(m.text))));
  }
  /* 出題比例：這週在讀的章節 50%、到期／錯過的 40%、其他舊章節 10%（哪一類沒有題目就換下一類） */
  function choose(items, how) {
    if (!items.length) return null;
    const t = today(), recent = st().recent || [];
    const fresh = items.filter(x => !recent.includes(keyOf(x)));
    const base = fresh.length ? fresh : items;
    const rw = base.filter(x => W.recentWrong.has(keyOf(x)));
    const dueW = base.filter(x => x.due <= t || everWrong(x)), cur = base.filter(x => x.cur), old = base.filter(x => !x.cur && !(x.due <= t) && !everWrong(x));
    const r = Math.random(), order = rw.length && r < 0.7 ? [rw, cur, dueW, old] : r < 0.5 ? [cur, rw.length ? rw : dueW, old] : r < 0.9 ? [rw.length ? rw : dueW, cur, old] : [old, cur, dueW];
    const from = (how === "self" ? null : order.find(g => g.length)) || (rw.length ? rw : dueW.length ? dueW : base);
    const pick = from[Math.floor(Math.random() * from.length)];
    setSt(Object.assign(st(), { recent: [keyOf(pick), ...recent].slice(0, 30) }));
    return pick;
  }
  async function weakList(subject) {
    const items = await pool();
    return items.filter(x => isWeak(x) && (!subject || normSubj(subjOf(x)) === subject));
  }
  async function weakSummary() {
    let items = []; try { items = await pool(); } catch (_) {}
    const w = items.filter(isWeak), by = {}; w.forEach(x => { const k = normSubj(subjOf(x)) || "其他"; by[k] = (by[k] || 0) + 1; });
    return { n: w.length, by };
  }

  /* ---------- 彈窗 ---------- */
  function q(x) {
    if (x.kind === "ln") { const t = String(x.n.title || ""), k = Math.max(1, Math.ceil(t.length / 3));
      /* 不直接給答案：只露出開頭三分之一，其他用底線遮住 */
      return { sub: `📚 ${x.n.subject}・${x.n.day} 學的`, q: t.slice(0, k) + "＿".repeat(Math.min(8, Math.max(2, t.length - k))), full: t, a: x.n.note || "（當時沒有寫重點）", hint: "這是你學過的哪一個重點？先把完整內容在心裡講一遍，再翻開。" }; }
    const Q = q0(x); if (x.src) Q.sub += `　📍${x.src}`; if (x.cur) Q.sub += "（這週在讀）"; return Q;
  }
  function q0(x) {
    const d = x.c.data || {};
    if (x.c.type === "flash" && d.lang === "vocab") return { sub: "🔤 專有名詞・英翻中", q: plain(d.q), a: plain(d.a), hint: "這個英文專有名詞的中文是什麼？" };
    if (x.c.type === "mcq" && d.lang === "en") return { sub: "🇬🇧 英文選擇題", q: plain(d.q), o: d.o, ans: d.ans, a: d.why || "" };
    if (x.c.type === "mcq") return { sub: "🧠 複習卡・選擇題", q: plain(d.q), o: d.o, ans: d.ans, a: d.why || "" };
    if (x.c.type === "analogy") return { sub: "🧠 複習卡・比喻題", q: plain(d.analogy), o: d.o, ans: d.ans, a: d.why || "" };
    if (x.c.type === "tf") return { sub: "🧠 複習卡・是非題", q: plain(d.s), o: ["⭕ 對", "❌ 錯"], ans: d.t ? 0 : 1, a: d.why || "" };
    if (x.c.type === "cloze") return { sub: "🧠 複習卡・填空", q: String(d.text || "").replace(/\{\{.+?\}\}/g, "＿＿"), a: (String(d.text || "").match(/\{\{(.+?)\}\}/g) || []).map(s => s.slice(2, -2)).join("、"), hint: "想出空格的答案再翻開" };
    if (x.c.type === "short") { const m = /^(手寫|計算|程式)[：:]\s*/.exec(d.q || ""), kind = m ? m[1] : "簡答";
      return { sub: { 手寫: "✍️ 手寫題", 計算: "🧮 計算題", 程式: "💻 程式題" }[kind] || "🧠 簡答題", q: plain(String(d.q || "").replace(/^(手寫|計算|程式)[：:]\s*/, "")), a: [d.model ? plain(d.model) : "", (d.points || []).length ? "得分重點：\n" + d.points.map(p => "• " + plain(p)).join("\n") : ""].filter(Boolean).join("\n\n"), hint: kind === "手寫" ? "先在紙上寫出來（中英文專有名詞都寫），再翻開對照" : kind === "計算" ? "拿紙筆算完再翻開" : "先想好答案再翻開" }; }
    return { sub: "🧠 複習卡・問答", q: plain(d.q), a: plain(d.a), hint: "想好答案再翻開" };
  }
  /* 📊 今日題數目標：12/20 前 100 題、12/31 前 60 題、之後 40 題（跨裝置，從 quiz_log 算） */
  const DG = { day: null, n: 0, at: 0 };
  const dailyGoal = () => { const t = today(); return t <= "2026-12-20" ? 100 : t <= "2026-12-31" ? 60 : 40; };
  async function syncDaily() {
    const t = today(); if (DG.day === t && Date.now() - DG.at < 5 * 60e3) return;
    /* 一個數字：抽考＋🧠 複習，考試期間只算計概／MIS（多益、單字不算） */
    try { const { data, error } = await db.rpc("quiz_daily_count", { p_day: t }); if (!error && data != null) { DG.n = data; DG.day = t; DG.at = Date.now(); } } catch (_) {}
  }
  function dailyHtml() {
    const g = dailyGoal(), n = DG.day === today() ? DG.n : 0, left = Math.max(0, g - n);
    return `<div class="pq-daily"><span>${left ? `📊 今天 ${n}／${g} 題（計概＋MIS）・還差 <b>${left}</b> 題` : `🎉 今天目標達成 ${n}／${g} 題`}</span><i><em style="width:${Math.min(100, n / g * 100)}%"></em></i></div>`;
  }
  function paintDaily() { document.querySelectorAll(".pq-daily").forEach(el => { el.outerHTML = dailyHtml(); }); }
  function open(x, manual, how) {
    syncDaily().then(paintDaily);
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
      m.innerHTML = `<div class="vg-card"><div class="vg-title" style="text-align:center">${how === "self" && DRILL ? `🎯 ${esc(DRILL.title)}` : "⚡ 隨時抽考"}${(how === "open" && !manual) || how === "self" ? `・第 ${CHAIN_N - CHAIN}/${CHAIN_N} 題` : how === "weak" ? `・🔥 弱點 ${CHAIN_N - CHAIN}/${CHAIN_N}` : ""}</div>${dailyHtml()}${!manual && phase === "q" ? `<div class="ln-timer" style="text-align:center">${left}</div>` : ""}${body}
        <div class="pq-foot">${(how === "open" && !manual) || how === "weak" || how === "self" ? `<button type="button" class="btn ghost" data-pqx="1">${phase === "q" ? "跳過這題" : "下一題"}</button><button type="button" class="btn ghost" data-pqstop="1">${how === "self" ? "先做到這" : "今天先到這"}</button>` : `<button type="button" class="btn ghost" data-pqx="1">${phase === "q" ? "先跳過" : "關閉"}</button><button type="button" class="btn ghost" data-pqn="1">再考一題</button>`}</div></div>`;
    };
    const next = () => { if ((how === "open" || how === "weak" || how === "self") && CHAIN > 0) { CHAIN--; setTimeout(() => now(how !== "open", how), 500); }
      else if (how === "self" && CHAIN === 0 && SELF.done) { SELF.done = false; const th = DRILL && DRILL.then; DRILL = null; setTimeout(() => { toast(`🎉 這輪 ${CHAIN_N} 題做完了`); if (th) th(); }, 300); } };
    async function grade(g) {
      if (done) return; done = true; clearInterval(tm);
      let next = "";
      try {
        if (x.kind === "kb") { if (window.KB && window.KB.schedule) { window.KB.schedule(x.c, g, "pop"); next = x.c.due; } }
        else { const { data } = await db.rpc("learn_review", { p_id: x.n.id, p_grade: g }); if (data && data.next_days) next = `${data.next_days} 天後`; if (window.LearnBox) window.LearnBox.load(); }
      } catch (_) {}
      try { await db.from("quiz_log").insert({ kind: x.kind === "kb" ? "kb" : "learn", item_id: x.kind === "kb" ? x.c.id : x.n.id, subject: x.kind === "kb" ? null : x.n.subject, question: String(Q.full || Q.q).slice(0, 300), grade: g, how: how === "weak" ? "weak" : manual ? "manual" : how, tag: x.kind === "kb" && x.c.data && x.c.data.lang ? x.c.data.lang : null }); DG.at = 0; await syncDaily(); paintDaily(); } catch (_) {}
      const s = st(); s.n = (s.day === today() ? s.n || 0 : 0) + 1; s.day = today(); setSt(s); refreshCard();
      toast((g >= 2 ? "😊 記得！" : g === 1 ? "🤔 再熟一點就好" : "😵 沒關係，很快會再考") + (next ? `　下次：${String(next).length === 10 ? Number(next.slice(5, 7)) + "/" + Number(next.slice(8)) : next}` : ""));
    }
    m.addEventListener("click", async e => {
      if (e.target.closest("[data-pqr]")) { clearInterval(tm); return draw("ans"); }
      const o = e.target.closest("[data-pqo]");
      if (o) { const i = Number(o.dataset.pqo); clearInterval(tm); draw("ans", i); await grade(i === Q.ans ? 2 : 0); return; }
      const g = e.target.closest("[data-pqg]"); if (g) { await grade(Number(g.dataset.pqg)); m.remove(); return next(); }
      if (e.target.closest("[data-pqstop]")) { clearInterval(tm); CHAIN = 0; DRILL = null; m.remove(); return; }
      if (e.target.closest("[data-pqn]")) { clearInterval(tm); m.remove(); return now(true); }
      if (e.target.closest("[data-pqx]") || e.target === m) { clearInterval(tm); m.remove(); return next(); }
    });
    draw("q"); document.body.appendChild(m);
    if (!manual) tm = setInterval(() => { left--; const el = m.querySelector(".ln-timer"); if (el) el.textContent = Math.max(0, left); if (left <= 0) { clearInterval(tm); const el2 = m.querySelector(".ln-timer"); if (el2) el2.textContent = "⏰ 慢慢想，想好再翻開"; } }, 1000);
  }
  async function now(manual, how) {
    if (!hasDb()) return;
    let items = []; if (how !== "weak") { try { items = await pool(how === "self" && !!DRILL); } catch (_) {} }
    let x;
    if (how === "weak") { const w = WEAKQ.shift(); x = w || null; if (!x) return toast("🔥 弱點都刷完了！"); }
    else if (how === "self" && DRILL) { const f = items.filter(DRILL.fn); if (!f.length) { const t0 = DRILL.title; DRILL = null; CHAIN = 0; return toast(`「${t0}」沒有可以練的題目`); }
      x = choose(f, how); SELF.done = CHAIN === 0; }
    else if (how === "self") { const f = items.filter(SELF_FILTER[SELF.kind] || (() => true)); x = choose(f.length ? f : items, how); SELF.done = CHAIN === 0; }
    else x = choose(items, how);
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
  let CHAIN = 0, CHAIN_N = 0, WEAKQ = [], DRILL = null;
  /* 指定範圍練習：章節、題型、昨天錯的（給 🧠 複習課表用） */
  const TYPE_FN = {
    手寫: x => x.kind === "kb" && x.c.type === "short" && /^手寫/.test((x.c.data || {}).q || ""),
    計算: x => x.kind === "kb" && x.c.type === "short" && /^計算/.test((x.c.data || {}).q || ""),
    程式: x => x.kind === "kb" && x.c.type === "short" && /^程式/.test((x.c.data || {}).q || ""),
    簡答: x => x.kind === "kb" && x.c.type === "short",
    英文: x => x.kind === "kb" && x.c.data && x.c.data.lang === "en",
    詞彙: x => x.kind === "kb" && x.c.data && x.c.data.lang === "vocab",
    錯題: x => W.recentWrong.has(keyOf(x)),
    考科: x => /計概|計算機|MIS|管理資訊|資管|資訊管理/i.test(subjOf(x)) };
  const secOf = x => { if (x.kind !== "kb") return ""; const p = M.pt[x.c.point_id] || {}; return p.section || p.title || "未分章"; };
  function drill(o) {
    const fn = o.sec ? (x => secOf(x) === o.sec) : o.type ? TYPE_FN[o.type] : o.fn; if (!fn) return;
    DRILL = { fn, title: o.title || o.sec || o.type, then: o.then || null }; CHAIN_N = o.n || 10; CHAIN = CHAIN_N - 1; SELF.done = false; now(true, "self");
  }
  /* 🎯 自己練：選題數和範圍 */
  const SELF = { n: 10, kind: "all", done: false };
  try { Object.assign(SELF, JSON.parse(localStorage.getItem("pqSelf") || "{}")); } catch (_) {}
  const SELF_FILTER = {
    all: () => true,
    due: x => x.due <= today(),
    wrong: x => everWrong(x),
    en: x => x.kind === "kb" && x.c.data && (x.c.data.lang === "en" || x.c.data.lang === "vocab"),
    kb: x => x.kind === "kb",
    ln: x => x.kind === "ln" };
  function selfStart() { CHAIN_N = SELF.n; CHAIN = SELF.n - 1; SELF.done = false; now(true, "self"); }
  function onOpen() {
    if (!cfg.onOpen) return;
    if (window.MorningRitual && window.MorningRitual.pending()) return;   /* 晨間儀式最後會考 3 題 */
    const go = k => { if (allowed()) { setSt(Object.assign(st(), { last: Date.now() })); CHAIN_N = 3 + Math.floor(Math.random() * 3); CHAIN = CHAIN_N - 1; now(false, "open"); } else if (k < 40 && cfg.on) setTimeout(() => go(k + 1), 15000); };
    setTimeout(() => go(0), 6000);
  }
  let hiddenAt = 0;
  setInterval(tick, 60000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt >= 10 * 60000) onOpen(); else setTimeout(tick, 4000); });
  (function boot(k) { if (!hasDb()) { if (k < 60) setTimeout(() => boot(k + 1), 1000); return; } loadCfg().catch(() => {}).then(() => { onOpen(); banner(); }); })(0);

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
    box.innerHTML = `<div class="pq-top"><h2 style="margin:0">⚡ 隨時抽考</h2><button type="button" class="btn btn-small" data-pqnow="1">考我一題</button></div>
      <div class="pq-self"><b>🎯 自己練</b>
        <div class="pq-row">${[5, 10, 20, 30, 50].map(v => `<button type="button" class="tr-chip sm ${SELF.n === v ? "on" : ""}" data-pqsn="${v}">${v} 題</button>`).join("")}</div>
        <div class="pq-row">${[["all", "全部"], ["due", "今天到期的"], ["wrong", "錯過的"], ["en", "🇬🇧 英文"], ["kb", "🧠 複習卡"], ["ln", "📚 學到什麼"]].map(([k, l]) => `<button type="button" class="tr-chip sm ${SELF.kind === k ? "on" : ""}" data-pqsk="${k}">${l}</button>`).join("")}</div>
        <button type="button" class="btn btn-primary" data-pqself="1" style="width:100%;margin-top:6px">開始 ${SELF.n} 題</button></div>
      <p class="tr-note" style="margin:6px 0">這裡導入的題卡和「📚 今天學到什麼」寫的內容會合在一起，隔一段時間跳出一題考你。先考到期的，沒有到期的就隨機抽。專注中不會打擾。</p>
      <div class="pq-row"><label><input type="checkbox" data-pqc="on" ${cfg.on ? "checked" : ""}> 自動跳出</label>
        <label>每 <select data-pqc="every">${[15, 30, 60, 90, 120].map(v => `<option value="${v}" ${cfg.every === v ? "selected" : ""}>${v >= 60 ? v / 60 + " 小時" : v + " 分鐘"}</option>`).join("")}</select> 一題</label>
        <label>一天最多 <select data-pqc="max">${[10, 20, 30, 50, 60, 80, 100].map(v => `<option value="${v}" ${cfg.max === v ? "selected" : ""}>${v}</option>`).join("")}</select> 題</label>
        <label><input type="checkbox" data-pqc="onOpen" ${cfg.onOpen ? "checked" : ""}> 每次打開網站連考 3～5 題</label>
        <label><select data-pqc="from">${[6, 7, 8, 9, 10, 12, 14].map(v => `<option value="${v}" ${cfg.from === v ? "selected" : ""}>${v}:00</option>`).join("")}</select> ～ <select data-pqc="to">${[20, 22, 23, 24, 26].map(v => `<option value="${v}" ${cfg.to === v ? "selected" : ""}>${v > 24 ? "凌晨 " + (v - 24) + ":00" : v + ":00"}</option>`).join("")}</select></label></div>
      <div id="pq-stats" class="tr-note" style="margin:6px 0 0">${STATS || "紀錄載入中…"}</div>
      <div class="pq-row" style="margin-top:6px"><button type="button" class="btn btn-small" data-pqweak="">🔥 刷弱點（錯 3 次以上）</button>${window.Cram.on() ? `<span class="tr-note">⏳ 衝刺期中：只考錯過的題目和英文選擇題</span>` : ""}</div>
      <p class="tr-note" style="margin:4px 0 0">今天已經考了 ${n} 題${window.LearnBox && window.LearnBox.review ? `・<a href="#" data-pqln="1">複習「今天學到什麼」到期的</a>` : ""}</p>`;
  }
  document.addEventListener("change", e => {
    const f = e.target.closest("[data-pqc]"); if (!f) return; const k = f.dataset.pqc;
    if (k === "on" || k === "onOpen") cfg[k] = f.checked; else cfg[k] = Number(f.value);
    saveCfg(); toast(cfg.on ? "⚡ 抽考設定已儲存" : "⚡ 自動抽考關了，按「現在考我」還是可以考");
  });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-pqnow]")) return now(true);
    const sn = e.target.closest("[data-pqsn]"), sk = e.target.closest("[data-pqsk]");
    if (sn || sk) { if (sn) SELF.n = Number(sn.dataset.pqsn); if (sk) SELF.kind = sk.dataset.pqsk; try { localStorage.setItem("pqSelf", JSON.stringify({ n: SELF.n, kind: SELF.kind })); } catch (_) {} return card(); }
    if (e.target.closest("[data-pqself]")) return selfStart();
    const wk = e.target.closest("[data-pqweak]"); if (wk) return weakDrill(wk.dataset.pqweak || "");
    if (e.target.closest("[data-pqln]")) { e.preventDefault(); return window.LearnBox && window.LearnBox.review(); }
  });
  if (typeof window.applyPage === "function") { const base = window.applyPage; window.applyPage = function (name) { const r = base.apply(this, arguments); if (name === "kb") { setTimeout(card, 0); refreshCard(); } return r; }; }

  const css = document.createElement("style");
  css.textContent = `
    .pq-daily{margin:4px 0 8px;font-size:12.5px;text-align:center;opacity:.9}.pq-daily b{color:#e67e22}.pq-daily i{display:block;height:4px;border-radius:2px;background:rgba(127,127,127,.2);margin-top:4px;overflow:hidden}.pq-daily em{display:block;height:100%;background:linear-gradient(90deg,#f1c40f,#e67e22)}
    .pq-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .pq-row { display: flex; flex-wrap: wrap; gap: 8px 14px; font-size: 13px; align-items: center; } .pq-row select { background: transparent; color: inherit; border: 1px solid rgba(127,127,127,.35); border-radius: 8px; padding: 3px 6px; }
    .pq-opts { display: grid; gap: 6px; margin-top: 10px; } .pq-opts .btn { text-align: left; white-space: normal; }
    .pq-log { font-size: 12.5px; padding: 3px 0; display: flex; gap: 6px; align-items: baseline; flex-wrap: wrap; } .pq-log small { opacity: .6; font-size: 11px; margin-left: auto; }
    .pq-self { margin: 10px 0 6px; padding: 10px; border-radius: 12px; background: rgba(124,92,255,.08); } .pq-self .pq-row { margin-top: 6px; }
    .pq-foot { display: flex; gap: 8px; margin-top: 10px; } .pq-foot .btn { flex: 1; }`;
  document.head.appendChild(css);
  /* 考前衝刺期：今日頁標題下面顯示「離筆試 N 天・弱點 N 題」 */
  async function banner() {
    try { await loadWeak(); } catch (_) { return; }
    const tp = document.querySelector('.page[data-page="today"]'); if (!tp) return;
    let b = document.getElementById("cram-bar");
    if (!window.Cram.on()) { if (b) b.remove(); return; }
    const ws = await weakSummary(), d = window.Cram.days();
    if (!b) { b = document.createElement("div"); b.id = "cram-bar"; b.className = "card"; const t = tp.querySelector(":scope > .page-title"); t ? t.after(b) : tp.prepend(b); }
    b.innerHTML = `<div class="pq-top"><b>📚 離${esc(W.examName || "筆試")} ${d == null ? "—" : d} 天・🔥 弱點 ${ws.n} 題</b><button type="button" class="btn btn-primary btn-small" data-pqweak="">刷弱點</button></div><p class="tr-note" style="margin:4px 0 0">衝刺期：抽考只出錯過的題目和英文選擇題，新卡先停止解鎖。</p>`;
  }
  setInterval(() => { if (hasDb()) banner(); }, 30 * 60000);
  async function weakDrill(subject) {
    if (!hasDb()) return; const list = (await weakList(subject)).sort(() => Math.random() - .5);
    if (!list.length) return toast(subject ? `🔥 ${subject} 目前沒有弱點題` : "🔥 目前沒有弱點題（同一題錯 3 次以上才算）");
    WEAKQ = list.slice(0, 20); CHAIN_N = WEAKQ.length; CHAIN = CHAIN_N - 1; now(true, "weak");
  }
  window.PopQuiz = { auto: () => !!cfg.on, drill, counts: async () => { let items = []; try { items = await pool(true); } catch (_) {} const c = {}; Object.keys(TYPE_FN).forEach(k => { c[k] = items.filter(TYPE_FN[k]).length; }); const sec = {}; items.forEach(x => { const k = secOf(x); if (k) sec[k] = (sec[k] || 0) + 1; }); return { type: c, sec, total: items.length }; }, status: async () => { DG.at = 0; await syncDaily(); return { n: DG.day === today() ? DG.n : 0, g: dailyGoal() }; }, dailyHtml: () => dailyHtml(), bump: () => { DG.at = 0; syncDaily().then(paintDaily); }, syncDaily: () => syncDaily().then(paintDaily), chain: n => { CHAIN_N = n; CHAIN = n - 1; now(true, "open"); }, self: (n, kind) => { if (n) SELF.n = n; if (kind) SELF.kind = kind; selfStart(); }, now: () => now(true), card, weak: weakDrill, weakSummary, normSubj };
})();

/* 🌙 沉靜模式・一日路線（開關在今日頁上方，存在 user_settings.calm_on）
   早上大師依今天的推甄項目、任務排一條路線，你可以調順序／刪／加，確認後一次只看「現在這一步」
   每做完一步：考 3 題 → 一段過場 → 下一步。旁邊有工具箱（打卡、推甄進度、錯題本、任務、抽考、理想中的你、儀表板）
   今天外出：路線暫停，回來再接著走。沒走完不會搬到明天、也不扣分。路線存在 calm_routes */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const today = () => (typeof getToday === "function" ? getToday() : new Date(Date.now() - 6 * 3600e3).toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" }));
  const twHour = () => Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", hour12: false })) % 24;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const toast = m => { try { if (typeof showToast === "function") return showToast(m); } catch (_) {} };
  const uid = () => Math.random().toString(36).slice(2, 9);
  const C = { panel: null, on: false, r: null, mini: false, plan: null, busy: false, focusSeen: false };
  try { C.on = localStorage.getItem("calmOn") === "1"; } catch (_) {}

  const ICON = { checkin: "✅", vow: "🌅", focus: "⏱️", task: "📌", custom: "✨", wrapup: "🌙" };
  const TOOLS = [
    ["checkin", "✅ 生活打卡", () => goToday("today-checkin")], ["progress", "📈 推甄進度", () => goPage("progress")], ["wrong", "📕 錯題本", () => goPage("wrong")],
    ["tasks", "📋 今日任務", () => goPage("tasks")], ["quiz", "⚡ 抽考自練", () => { if (window.PopQuiz) window.PopQuiz.self(); }], ["twin", "🪞 理想中的你", () => goToday("tw-today")],
    ["dash", "📊 儀表板", () => goPage("dash")], ["stats", "📉 統計", () => goPage("stats")], ["edit", "✏️ 調整路線", () => replan()]];

  /* ---------- 資料 ---------- */
  async function load() {
    const { data } = await db.from("calm_routes").select("*").eq("user_id", currentUser.id).eq("day", today()).maybeSingle();
    C.r = data || null;
  }
  async function save() {
    if (!C.r) return; C.r.updated_at = new Date().toISOString();
    const { error } = await db.from("calm_routes").upsert({ user_id: currentUser.id, day: C.r.day, steps: C.r.steps, idx: C.r.idx, out_at: C.r.out_at || null, updated_at: C.r.updated_at });
    if (error) toast("路線沒存到：" + error.message);
  }
  async function suggest() {
    const t = today();
    const [si, tk] = await Promise.all([
      db.from("study_items").select("id, subject, title, done").eq("user_id", currentUser.id).eq("plan_date", t).order("sort"),
      db.from("tasks").select("id, title, completed, study_item_id, difficulty").eq("user_id", currentUser.id).eq("task_date", t).eq("completed", false).limit(30)]);
    const study = (si.data || []).filter(x => !x.done), linked = new Set((tk.data || []).map(x => x.study_item_id).filter(Boolean));
    const focus = study.map(x => ({ id: uid(), t: "focus", label: `${x.subject}：${x.title}`, subj: x.subject, ref: x.id, min: 50 }));
    const tasks = (tk.data || []).filter(x => !x.study_item_id).slice(0, 5).map(x => ({ id: uid(), t: "task", label: x.title, ref: x.id, hard: x.difficulty === "hard" || x.difficulty === "epic" }));
    const half = Math.ceil(focus.length / 2), work = [...focus.slice(0, half), ...tasks.filter(x => x.hard), ...focus.slice(half), ...tasks.filter(x => !x.hard)];
    const mid = Math.max(1, Math.ceil(work.length / 2));
    return [{ id: uid(), t: "checkin", label: "晨間打卡", sub: "起床、喝水、整理好自己" }, { id: uid(), t: "vow", label: "寫下今天的心念" },
      ...work.slice(0, mid), { id: uid(), t: "checkin", label: "午間打卡", sub: "吃飯、離開螢幕一下" }, ...work.slice(mid),
      { id: uid(), t: "checkin", label: "晚間打卡" }, { id: uid(), t: "wrapup", label: "一鍵收尾" }];
  }

  /* ---------- 畫面 ---------- */
  function el() {
    let o = document.getElementById("calm-ov");
    if (!o) { o = document.createElement("div"); o.id = "calm-ov"; document.body.appendChild(o); o.addEventListener("click", onClick); }
    const h = twHour(); o.className = h >= 5 && h < 9 ? "c-dawn" : h < 16 && h >= 9 ? "c-day" : h >= 16 && h < 19 ? "c-dusk" : "c-night";
    return o;
  }
  function pill() {
    let p = document.getElementById("calm-pill");
    if (!C.on || !C.mini || !C.r) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement("div"); p.id = "calm-pill"; document.body.appendChild(p); p.addEventListener("click", onClick); }
    const s = cur();
    p.innerHTML = `<button type="button" data-c="back">🌙 回到路線${s ? `・${esc(s.label).slice(0, 18)}` : ""}</button>${s && s.t !== "focus" && s.t !== "wrapup" && !C.r.out_at ? `<button type="button" data-c="done">✅ 這步完成</button>` : ""}`;
  }
  const cur = () => C.r && C.r.steps[C.r.idx] && !C.r.steps[C.r.idx].done ? C.r.steps[C.r.idx] : null;
  const greet = () => { const h = twHour(); return h < 5 ? "夜深了" : h < 11 ? "早安" : h < 14 ? "午安" : h < 18 ? "下午好" : "晚上好"; };
  const dots = () => C.r ? `<div class="c-dots">${C.r.steps.map((s, i) => `<i class="${s.done ? (s.skip ? "sk" : "ok") : i === C.r.idx ? "now" : ""}" title="${esc(s.label)}"></i>`).join("")}</div>` : "";
  const toolbar = () => `<div class="c-bar"><button type="button" data-c="tools">🧰 工具箱</button>${C.r && !C.r.out_at ? `<button type="button" data-c="out">🚶 今天外出</button>` : ""}<button type="button" data-c="min">↘ 先離開一下</button></div>`;

  function render() {
    pill(); const o = document.getElementById("calm-ov");
    if (!C.on || C.mini) { if (o) o.remove(); document.body.classList.remove("calm-lock"); return; }
    const v = el(); document.body.classList.add("calm-lock");
    if (C.plan) return renderPlan(v);
    if (!C.r) { v.innerHTML = `<div class="c-mid"><p class="c-hi">${greet()}。</p><p class="c-q">大師正在幫你看今天要走的路……</p></div>`; return; }
    if (C.r.out_at) { v.innerHTML = `${dots()}<div class="c-mid"><p class="c-hi">🚶 外出中</p><p class="c-q">路線先停在「${esc((cur() || {}).label || "")}」。<br>外面也可以打卡、看進度，回來再接著走。</p>
      <div class="c-acts"><button type="button" class="c-main" data-c="back-in">我回來了</button><button type="button" data-c="tool" data-k="checkin">✅ 打卡</button></div></div>${toolbar()}`; return; }
    const s = cur();
    if (!s) { const n = C.r.steps.filter(x => x.done && !x.skip).length;
      v.innerHTML = `${dots()}<div class="c-mid"><p class="c-hi">今天的路走完了。</p><p class="c-q">${n}／${C.r.steps.length} 步。燈可以熄了。</p><div class="c-acts"><button type="button" data-c="min">回到網站</button></div></div>${toolbar()}`; return; }
    const no = C.r.idx + 1;
    let act = "";
    if (s.t === "checkin") act = `<button type="button" class="c-main" data-c="go">去打卡</button><button type="button" data-c="done">已經打好了</button>`;
    if (s.t === "vow") act = `<input type="text" id="c-vow" maxlength="60" placeholder="例如：把 CH3 死結讀完，手機放遠一點"><button type="button" class="c-main" data-c="vow">立下</button>`;
    if (s.t === "focus") act = `<button type="button" class="c-main" data-c="go">開始專注 ${s.min || 50} 分鐘</button><button type="button" data-c="done">這段已經做完了</button>`;
    if (s.t === "task") act = `<button type="button" class="c-main" data-c="task">完成了，打勾</button><button type="button" data-c="go">去任務頁看看</button>`;
    if (s.t === "custom") act = `<button type="button" class="c-main" data-c="done">完成了</button>`;
    if (s.t === "wrapup") act = `<button type="button" class="c-main" data-c="go">開始收尾</button><button type="button" data-c="done">已經收好了</button>`;
    v.innerHTML = `${dots()}<div class="c-mid"><small class="c-step">第 ${no} 步・共 ${C.r.steps.length} 步</small>
      <p class="c-now">${ICON[s.t] || "✨"} ${esc(s.label)}</p>${s.sub ? `<p class="c-q">${esc(s.sub)}</p>` : ""}
      <div class="c-acts">${act}</div><button type="button" class="c-skip" data-c="skip">跳過這步</button></div>${toolbar()}`;
    if (s.t === "vow") setTimeout(() => { const i = document.getElementById("c-vow"); if (i) i.focus(); }, 50);
  }
  function renderPlan(v) {
    const P = C.plan;
    v.innerHTML = `<div class="c-plan"><p class="c-hi">${greet()}。這是大師幫你排的今天。</p><p class="c-q">可以調順序、刪掉、加步驟。確認後就一次只走一步。</p>
      <ol class="c-list">${P.map((s, i) => `<li><span>${ICON[s.t] || "✨"} ${esc(s.label)}${s.t === "focus" ? `<small>${s.min} 分</small>` : ""}</span>
        <span class="c-ops"><button type="button" data-c="up" data-i="${i}" ${i ? "" : "disabled"}>↑</button><button type="button" data-c="down" data-i="${i}" ${i < P.length - 1 ? "" : "disabled"}>↓</button><button type="button" data-c="del" data-i="${i}">✕</button></span></li>`).join("") || "<li>（還沒有步驟）</li>"}</ol>
      <div class="c-add"><select id="c-add-t"><option value="focus">⏱️ 專注</option><option value="task">📌 一件事</option><option value="checkin">✅ 打卡</option><option value="custom">✨ 其他</option></select>
        <input type="text" id="c-add-l" placeholder="例如：計概 CH3 死結" maxlength="40"><input type="number" id="c-add-m" value="50" min="5" max="180" title="分鐘"><button type="button" data-c="add">＋</button></div>
      <div class="c-acts"><button type="button" class="c-main" data-c="start">就這樣走</button>${C.r ? `<button type="button" data-c="plan-x">取消</button>` : `<button type="button" data-c="off">今天先不用</button>`}</div></div>`;
  }

  /* ---------- 動作 ---------- */
  /* ---------- 把原本的頁面／區塊直接搬進沉靜模式（用完再放回原位，功能完全一樣）---------- */
  const PT = { progress: "📈 推甄進度", wrong: "📕 錯題本", tasks: "📋 今日任務", dash: "📊 儀表板", stats: "📉 統計", focus: "⏱️ 專注", "today-checkin": "✅ 生活打卡", "tw-today": "🪞 理想中的你" };
  function embed(key, isPage) {
    unembed(true);
    if (isPage) { try { showPage(key); } catch (_) {} }
    else { try { showPage("today"); } catch (_) {} }
    setTimeout(() => {
      const node = isPage ? document.querySelector(`.page[data-page="${key}"]`) : document.getElementById(key);
      if (!node) return toast("找不到這個功能，可能還沒開啟");
      const ph = document.createComment("calm-ph"); node.before(ph);
      let P = document.getElementById("calm-panel");
      if (!P) { P = document.createElement("div"); P.id = "calm-panel"; document.body.appendChild(P); P.addEventListener("click", e => { if (e.target.closest("[data-cp=close]")) unembed(); else if (e.target.closest("[data-cp=done]")) { unembed(); const fb = document.createElement("b"); fb.setAttribute("data-c", "done"); onClick({ target: fb }); } }); }
      P.style.background = getComputedStyle(document.body).backgroundColor || "#111";
      const s = cur(), showDone = s && !C.r.out_at && ((s.t === "checkin" && key === "today-checkin") || (s.t === "task" && key === "tasks"));
      P.innerHTML = `<div class="cp-head"><button type="button" data-cp="close">← 回到路線</button><b>${PT[key] || ""}</b>${showDone ? `<button type="button" data-cp="done" class="cp-ok">✅ 這步完成</button>` : "<span></span>"}</div><div class="cp-body"></div>`;
      P.querySelector(".cp-body").appendChild(node);
      if (isPage) node.classList.add("active"); else { const d = node.querySelector("details"); if (d) d.open = true; }
      C.panel = { node, ph, isPage }; document.body.classList.add("calm-panel-open");
    }, isPage ? 60 : 250);
  }
  function unembed(quiet) {
    const p = C.panel; C.panel = null;
    if (p) { try { p.ph.replaceWith(p.node); } catch (_) {} if (p.isPage) { try { showPage("today"); } catch (_) {} } }
    document.getElementById("calm-panel")?.remove(); document.body.classList.remove("calm-panel-open");
    if (!quiet) render();
  }
  const goPage = name => embed(name, true);
  const goToday = id => embed(id, false);
  function goFocus(s) {
    embed("focus", true);
    setTimeout(() => {
      const sel = document.getElementById("focus-subject"), want = String(s.subj || ""), norm = window.PopQuiz && window.PopQuiz.normSubj ? window.PopQuiz.normSubj : (x => x);
      if (sel && want) { const o = [...sel.options].find(o => o.value && (o.value === want || norm(o.value) === norm(want) || o.value.includes(want) || want.includes(o.value))); if (o) { sel.value = o.value; sel.dispatchEvent(new Event("change", { bubbles: true })); } }
      const g = document.getElementById("focus-goal"); if (g && !g.value) { g.value = String(s.label).replace(/^[^：]+：/, ""); g.dispatchEvent(new Event("input", { bubbles: true })); }
    }, 400);
    C.focusSeen = false;
  }
  async function complete(opt) {
    const s = cur(); if (!s || C.busy) return; C.busy = true; unembed(true);
    try {
      if (s.t === "focus" && s.ref && !(opt && opt.keep)) { await db.from("study_items").update({ done: true, done_at: new Date().toISOString() }).eq("id", s.ref); }
      s.done = true; if (opt && opt.skip) s.skip = true;
      const nx = C.r.steps.findIndex(x => !x.done); C.r.idx = nx < 0 ? C.r.steps.length : nx; await save();
      C.mini = false;
      if (!(opt && opt.skip) && nx >= 0 && window.PopQuiz && window.PopQuiz.chain) { render(); await quiz3(); }
      await bridge(nx < 0); render();
    } finally { C.busy = false; }
  }
  /* 考 3 題：等抽考視窗都關掉再往下 */
  function quiz3() {
    return new Promise(ok => { try { window.PopQuiz.chain(3); } catch (_) { return ok(); }
      let n = 0, gone = 0; const w = () => { gone = document.querySelector(".pq-modal") ? 0 : gone + 1; if ((gone < 4 || n < 3) && n++ < 1800) return setTimeout(w, 500); ok(); }; setTimeout(w, 500); });
  }
  function bridge(end) {
    if (!C.on || C.mini) return Promise.resolve(); const v = el();
    const line = end ? "最後一步也走完了。" : pick(["霧散了一點，下一步在前面。", "呼吸一下。好，往前走。", "做完一件，心就輕一點。", "很好。下一步。", "風停了。繼續。"]);
    v.innerHTML = `<div class="c-mid"><p class="c-bridge">${line}</p></div>`;
    return new Promise(ok => setTimeout(ok, 1800));
  }
  async function replan() { C.mini = false; C.plan = C.r ? C.r.steps.filter(s => !s.done).map(s => Object.assign({}, s)) : await suggest(); render(); }

  async function onClick(e) {
    const b = e.target.closest("[data-c]"); if (!b) return; const a = b.dataset.c, i = Number(b.dataset.i);
    if (a === "back") { C.mini = false; return render(); }
    if (a === "min") { C.mini = true; return render(); }
    if (a === "off") return setOn(false);
    if (a === "tools") return tools();
    if (a === "tool") { const t = TOOLS.find(x => x[0] === b.dataset.k); document.querySelector(".c-tools")?.remove(); return t && t[2](); }
    if (C.plan) {
      const P = C.plan;
      if (a === "up" && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
      if (a === "down" && i < P.length - 1) [P[i + 1], P[i]] = [P[i], P[i + 1]];
      if (a === "del") P.splice(i, 1);
      if (a === "add") { const t = document.getElementById("c-add-t").value, l = document.getElementById("c-add-l").value.trim(), m = Math.max(5, Math.min(180, Number(document.getElementById("c-add-m").value) || 50));
        if (!l) return document.getElementById("c-add-l").focus(); P.push({ id: uid(), t, label: l, min: t === "focus" ? m : undefined }); }
      if (a === "plan-x") { C.plan = null; return render(); }
      if (a === "start") { const done = C.r ? C.r.steps.filter(s => s.done) : []; C.r = { day: today(), steps: [...done, ...P], idx: done.length, out_at: null }; C.plan = null; await save(); }
      return render();
    }
    const s = cur();
    if (a === "out") { C.r.out_at = new Date().toISOString(); await save(); return render(); }
    if (a === "back-in") { C.r.out_at = null; await save(); toast("歡迎回來，接著走"); return render(); }
    if (a === "skip") return complete({ skip: true });
    if (a === "done") {
      if (s && s.t === "focus" && s.ref) return askStudy();
      return complete();
    }
    if (a === "vow") { const v = (document.getElementById("c-vow") || {}).value || ""; if (!v.trim()) return;
      try { await db.from("douluo_vows").upsert({ user_id: currentUser.id, day: today(), vow: v.trim(), updated_at: new Date().toISOString() }); } catch (_) {}
      if (window.DouluoCalm && window.DouluoCalm._w) { window.DouluoCalm._w.vowDay = null; }
      s.label = `心念：「${v.trim()}」`; return complete(); }
    if (a === "task") { try { if (typeof toggleTask === "function") await toggleTask(s.ref, true, null); } catch (_) {} return complete(); }
    if (a === "go") {
      if (s.t === "checkin") return goToday("today-checkin");
      if (s.t === "focus") return goFocus(s);
      if (s.t === "task") return goPage("tasks");
      if (s.t === "wrapup") { if (window.WrapUp) window.WrapUp.open(); return; }
    }
  }
  function askStudy() {
    const m = document.createElement("div"); m.className = "vg-modal"; const s = cur();
    m.innerHTML = `<div class="vg-card"><div class="vg-title">這段讀完了嗎？</div><p style="text-align:center">${esc(s.label)}</p>
      <div class="tr-row" style="justify-content:center;flex-wrap:wrap"><button type="button" class="btn btn-primary" data-k="all">讀完了，推甄項目也打勾</button><button type="button" class="btn" data-k="keep">這段結束，項目還沒讀完</button></div></div>`;
    m.addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (!b && e.target !== m) return; m.remove(); if (b) complete({ keep: b.dataset.k === "keep" }); });
    document.body.appendChild(m);
  }
  function tools() {
    document.querySelector(".c-tools")?.remove();
    const t = document.createElement("div"); t.className = "c-tools";
    t.innerHTML = `<div class="c-tbox"><b>🧰 工具箱</b><div class="c-tgrid">${TOOLS.map(([k, l]) => `<button type="button" data-c="tool" data-k="${k}">${l}</button>`).join("")}</div><button type="button" class="c-skip" data-x>關閉</button></div>`;
    t.addEventListener("click", e => { if (e.target === t || e.target.closest("[data-x]")) t.remove(); else onClick(e); });
    document.body.appendChild(t);
  }

  /* 專注結束（計時器從有變沒有）→ 這一步自動完成；一鍵收尾按「完成」→ 收尾這步完成 */
  setInterval(() => {
    if (!C.on || !C.r) return; let t = null; try { t = typeof focusTimer !== "undefined" ? focusTimer : null; } catch (_) {}
    const s = cur(); if (!s || s.t !== "focus") { C.focusSeen = !!t; return; }
    if (t) C.focusSeen = true; else if (C.focusSeen) { C.focusSeen = false;
      let n = 0; const w = () => { if (document.querySelector(".dl-bg, .vg-modal, #dlc-room") && n++ < 600) return setTimeout(w, 1000); if (cur() === s) s.ref ? (C.mini = false, render(), askStudy()) : complete(); }; setTimeout(w, 2500); }
  }, 1000);
  document.addEventListener("click", e => { const b = e.target.closest('[data-wu="finish"], [data-wu="tomorrow"]'); if (!b || !C.on) return; const s = cur(); if (s && s.t === "wrapup") { s.done = true; const nx = C.r.steps.findIndex(x => !x.done); C.r.idx = nx < 0 ? C.r.steps.length : nx; save(); pill(); } }, true);

  /* ---------- 開關 ---------- */
  async function setOn(v, silent) {
    C.on = v; try { localStorage.setItem("calmOn", v ? "1" : "0"); } catch (_) {}
    toggleBtn();
    if (!silent && hasDb()) db.from("user_settings").upsert({ user_id: currentUser.id, calm_on: v, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).then(({ error }) => { if (error) toast("沉靜模式同步失敗：" + error.message); });
    if (!v) { C.plan = null; unembed(true); render(); return; }
    C.mini = false; render(); await start();
  }
  async function start() {
    if (!hasDb()) return; await load();
    if (!C.r || C.r.day !== today()) { C.r = null; C.plan = await suggest(); }
    render();
  }
  function toggleBtn() {
    const bar = document.querySelector('.page[data-page="today"] .game-mode-bar'); if (!bar) return;
    let b = document.getElementById("calm-toggle");
    if (!b) { b = document.createElement("button"); b.id = "calm-toggle"; b.type = "button"; b.className = "game-mode-toggle"; b.addEventListener("click", () => setOn(!C.on)); bar.insertBefore(b, bar.firstChild); bar.style.flexWrap = "wrap"; bar.style.gap = "8px"; }
    b.classList.toggle("is-on", C.on); b.textContent = C.on ? "🌙 沉靜模式：開" : "🌙 沉靜模式：關";
  }
  (function boot(n) {
    if (!hasDb()) { if (n < 90) setTimeout(() => boot(n + 1), 1000); return; }
    toggleBtn();
    db.from("user_settings").select("calm_on").eq("user_id", currentUser.id).maybeSingle().then(({ data }) => { if (data && data.calm_on !== C.on) { C.on = !!data.calm_on; try { localStorage.setItem("calmOn", C.on ? "1" : "0"); } catch (_) {} toggleBtn(); } if (C.on) start(); });
  })(0);
  /* 過了早上 6 點換新的一天 */
  setInterval(() => { if (C.on && C.r && C.r.day !== today()) { C.r = null; C.mini = false; start(); } }, 60e3);
  setInterval(toggleBtn, 3000);
  window.Calm = { on: () => C.on, set: setOn, open: () => { C.mini = false; render(); }, _c: C };

  const st = document.createElement("style");
  st.textContent = `
  body.calm-lock{overflow:hidden}body.calm-lock .ft,body.calm-lock .ft-mini,body.calm-lock #dl-float{display:none!important}
  #calm-ov{position:fixed;inset:0;z-index:9500;color:#efe9d6;display:flex;flex-direction:column;background:linear-gradient(180deg,#0c1128,#04060e);font-family:inherit;overflow:auto}
  #calm-ov.c-dawn{background:linear-gradient(180deg,#56637a,#1f2534)}#calm-ov.c-day{background:linear-gradient(180deg,#30557d,#121c30)}#calm-ov.c-dusk{background:linear-gradient(180deg,#6e4232,#221522)}
  .c-dots{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;padding:18px 16px 0}.c-dots i{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.18)}.c-dots i.ok{background:#8fd19e}.c-dots i.sk{background:rgba(255,255,255,.4)}.c-dots i.now{background:#f4d58d;box-shadow:0 0 10px #f4d58d}
  .c-mid{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px 20px;gap:12px;animation:cIn .9s ease}
  @keyframes cIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
  .c-hi{font:22px "Noto Serif TC",serif;letter-spacing:.15em;margin:0}.c-q{font-size:15px;line-height:1.8;opacity:.8;margin:0;max-width:460px}
  .c-step{opacity:.55;letter-spacing:.2em;font-size:12.5px}.c-now{font:600 24px/1.5 "Noto Serif TC",serif;margin:4px 0;max-width:520px}
  .c-bridge{font:18px "Noto Serif TC",serif;letter-spacing:.25em;opacity:.9}
  .c-acts{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:8px;align-items:center}
  #calm-ov button,.c-tools button,#calm-pill button{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#f2ecd8;border-radius:24px;padding:10px 18px;font:15px inherit;cursor:pointer}
  #calm-ov .c-main{background:#f4d58d;color:#2a2210;border-color:#f4d58d;font-weight:600}
  #calm-ov button:disabled{opacity:.3}
  #calm-ov input,#calm-ov select{padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.3);color:#f2ecd8;font:15px inherit;min-width:0}
  #c-vow{width:min(420px,80vw)}
  #calm-ov .c-skip,.c-tools .c-skip{border:0;background:none;opacity:.5;font-size:13px;padding:4px 8px}
  .c-bar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;padding:12px 16px 22px}.c-bar button{font-size:13.5px!important;padding:8px 14px!important;opacity:.85}
  .c-plan{max-width:560px;width:100%;margin:0 auto;padding:28px 16px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box}
  .c-list{margin:6px 0;padding-left:22px;display:flex;flex-direction:column;gap:6px}.c-list li{padding:8px 10px;border-radius:12px;background:rgba(255,255,255,.06)}
  .c-list li{display:list-item}.c-list li>span:first-child{display:inline}.c-list small{opacity:.6;margin-left:6px;font-size:12px}
  .c-ops{float:right;display:inline-flex;gap:4px}.c-ops button{padding:2px 9px!important;font-size:13px!important}
  .c-add{display:flex;gap:6px;flex-wrap:wrap}.c-add input[type=text]{flex:1;min-width:140px}.c-add input[type=number]{width:70px}
  .c-tools{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
  .c-tbox{width:min(520px,100%);background:#151a2c;color:#efe9d6;border-radius:20px 20px 0 0;padding:16px 16px 22px;display:flex;flex-direction:column;gap:10px}
  .c-tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}.c-tgrid button{border-radius:14px!important;text-align:left}
  #calm-panel{position:fixed;inset:0;z-index:9550;display:flex;flex-direction:column;color:inherit}
  #calm-panel .cp-head{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:10px 12px;background:#0c1128;color:#efe9d6;position:sticky;top:0}
  #calm-panel .cp-head b{text-align:center;font-weight:600}#calm-panel .cp-head button{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#f2ecd8;border-radius:20px;padding:7px 14px;font:14px inherit;cursor:pointer}
  #calm-panel .cp-ok{background:#f4d58d!important;color:#2a2210!important;border-color:#f4d58d!important;font-weight:600}
  #calm-panel .cp-body{flex:1;overflow:auto;padding:12px 10px 90px;-webkit-overflow-scrolling:touch}#calm-panel .cp-body>.page{display:block!important}
  body.calm-panel-open .bottom-nav,body.calm-panel-open nav.bottom-nav{display:none!important}
  #calm-pill{position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:9400;display:flex;gap:6px;background:rgba(12,16,34,.92);padding:6px;border-radius:30px;box-shadow:0 6px 20px rgba(0,0,0,.4);max-width:calc(100vw - 24px)}
  #calm-pill button{padding:8px 14px;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:62vw}
  `;
  document.head.appendChild(st);
})();

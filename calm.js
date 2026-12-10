/* 🌙 沉靜模式・系統介面（開關在今日頁上方，存在 user_settings.calm_on）
   像短劇裡的「系統」：全螢幕、只有系統面板。早上系統發布今天的主線（依推甄項目、任務排，可調整），
   一次只顯示一個任務；完成 → 【系統考核】3 題 → 下一個任務。
   打卡、專注、推甄進度、今日任務、錯題、抽考、儀表板全部做成系統面板，不跳回原本的頁面
   （打卡面板背後直接按原本的打卡勾選框，所以經驗、金幣、連續紀錄都照舊）
   今天外出：任務暫停。沒走完不會搬到明天、也不扣分。路線存在 calm_routes */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const today = () => (typeof getToday === "function" ? getToday() : new Date(Date.now() - 6 * 3600e3).toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" }));
  const clock = () => new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
  const toast = m => { try { if (typeof showToast === "function") return showToast(m); } catch (_) {} };
  const uid = () => Math.random().toString(36).slice(2, 9);
  const addDay = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const C = { who: null, on: false, r: null, plan: null, busy: false, focusSeen: false, view: null, msg: null };
  try { C.on = localStorage.getItem("calmOn") === "1"; } catch (_) {}
  const T = { checkin: "日常功課", vow: "晨間立誓", focus: "閉關修煉", task: "學院任務", custom: "支線歷練", wrapup: "夜修結算" };
  const tl = s => T[s.t] || "任務";
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const dl = () => { try { return window.Douluo && window.Douluo.ctx ? window.Douluo.ctx() : null; } catch (_) { return null; } };
  const pic = (who, n) => { const x = dl(); if (x && x.pic) try { return x.pic(who, n, who === "xiaowu" ? "🐰" : who === "master" ? "📜" : "⚔️"); } catch (_) {} return `<span class="sy-emo" style="font-size:${Math.round(n * .6)}px">${who === "xiaowu" ? "🐰" : who === "master" ? "📜" : "⚔️"}</span>`; };

  /* ---------- 資料 ---------- */
  async function load() { const { data } = await db.from("calm_routes").select("*").eq("user_id", currentUser.id).eq("day", today()).maybeSingle(); C.r = data || null; }
  async function save() {
    if (!C.r) return;
    const { error } = await db.from("calm_routes").upsert({ user_id: currentUser.id, day: C.r.day, steps: C.r.steps, idx: C.r.idx, out_at: C.r.out_at || null, updated_at: new Date().toISOString() });
    if (error) toast("路線沒存到：" + error.message);
  }
  async function suggest() {
    const t = today();
    const [si, tk] = await Promise.all([
      db.from("study_items").select("id, subject, title, done").eq("user_id", currentUser.id).eq("plan_date", t).order("sort"),
      db.from("tasks").select("id, title, completed, study_item_id, difficulty").eq("user_id", currentUser.id).eq("task_date", t).eq("completed", false).limit(30)]);
    const focus = (si.data || []).filter(x => !x.done).map(x => ({ id: uid(), t: "focus", label: `${x.subject}：${x.title}`, subj: x.subject, ref: x.id, min: 50 }));
    const tasks = (tk.data || []).filter(x => !x.study_item_id).slice(0, 5).map(x => ({ id: uid(), t: "task", label: x.title, ref: x.id, hard: x.difficulty === "hard" || x.difficulty === "epic" }));
    const half = Math.ceil(focus.length / 2), work = [...focus.slice(0, half), ...tasks.filter(x => x.hard), ...focus.slice(half), ...tasks.filter(x => !x.hard)];
    const mid = Math.max(1, Math.ceil(work.length / 2));
    return [{ id: uid(), t: "checkin", label: "晨間打卡", sub: "起床、喝水、整理好自己" }, { id: uid(), t: "vow", label: "寫下今天的心念" },
      ...work.slice(0, mid), { id: uid(), t: "checkin", label: "午間打卡", sub: "吃飯、離開螢幕一下" }, ...work.slice(mid),
      { id: uid(), t: "checkin", label: "晚間打卡" }, { id: uid(), t: "wrapup", label: "一鍵收尾" }];
  }
  const cur = () => C.r && C.r.steps[C.r.idx] && !C.r.steps[C.r.idx].done ? C.r.steps[C.r.idx] : null;

  /* ---------- 系統外框 ---------- */
  function shell() {
    let o = document.getElementById("calm-ov");
    if (!o) { o = document.createElement("div"); o.id = "calm-ov"; o.innerHTML = `<div class="sy-bg"></div><div class="sy-dim-l"></div><div class="sy-wrap"></div>`; document.body.appendChild(o);
      o.addEventListener("click", onClick); o.addEventListener("change", onChange); o.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "sy-vow") onClick({ target: o.querySelector("[data-c=vow]") }); }); }
    return o.querySelector(".sy-wrap");
  }
  function myRings() { const x = dl(), TI = (x && x.TIER) || []; return x && x.d ? (x.d.state.rings || []).map(r => (TI[r.tier] || {}).c || "#f1c40f") : []; }
  const place = () => { const x = dl(); return x && x.d && x.d.state.hunt ? "forest" : "academy"; };
  function bg(lv, key) {
    const o = document.getElementById("calm-ov"); if (!o || !window.CalmScene) return; const b = o.querySelector(".sy-bg");
    const k = key || `${place()}|${window.CalmScene.period()}|${myRings().join()}|${(lv || 0).toFixed(1)}`; if (b.dataset.k === k) return; b.dataset.k = k;
    const x = dl(), god = x && x.d && x.d.level >= 71;
    b.innerHTML = window.CalmScene.html({ place: place(), period: window.CalmScene.period(), rings: myRings(), lv: lv || 0, tsImg: god ? "img/douluo/tangsan_god.jpg" : "img/douluo/tangsan.jpg" });
  }
  const hud = () => {
    const n = C.r ? C.r.steps.length : 0, d = C.r ? C.r.steps.filter(s => s.done && !s.skip).length : 0;
    const x = dl(), st = x && x.d ? x.d : null, TI = (x && x.TIER) || [];
    const ring = st ? `<span class="sy-rings">${(st.state.rings || []).map(r => `<i style="--c:${(TI[r.tier] || {}).c || "#888"}" title="${(TI[r.tier] || {}).n || ""}"></i>`).join("")}</span>` : "";
    return `<div class="sy-hud"><span>【武魂系統】魂師 Black${st ? `・${st.level} 級` : ""}${ring}</span><span>${md(today())}・${clock()}</span>${st && st.state.hunt ? `<small class="sy-hunt">🏹 獵魂中：星斗大森林</small>` : ""}
      ${n ? `<div class="sy-prog"><i style="width:${Math.round(d / n * 100)}%"></i></div><small>今日修煉進度 ${d}／${n}</small>` : ""}</div>`;
  };
  const dock = () => `<div class="sy-dock">${[["checkin", "功課"], ["focus", "修煉"], ["progress", "推甄"], ["tasks", "任務"], ["wrong", "心魔"], ["quiz", "考核"], ["dash", "魂力"]].map(([k, l]) => `<button type="button" data-v="${k}" class="${C.view === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="sy-foot">${C.r && !C.r.out_at ? `<button type="button" data-c="out">下山歷練（外出）</button>` : ""}${C.r ? `<button type="button" data-c="replan">調整今日修煉</button>` : ""}<button type="button" data-c="off">離開學院</button></div>`;
  const panel = (title, body, cls) => `<div class="sy-panel ${cls || ""}"><div class="sy-ph">${title}</div><div class="sy-pb">${body}</div></div>`;

  function render() {
    toggleBtn();
    const o = document.getElementById("calm-ov");
    if (!C.on) { if (o) o.remove(); document.body.classList.remove("calm-lock"); return; }
    document.body.classList.add("calm-lock"); const w = shell();
    const lit = C.r && C.r.steps.length ? C.r.steps.filter(x => x.done && !x.skip).length / C.r.steps.length : 0; bg(lit); document.getElementById("calm-ov").classList.remove("lamp");
    if (C.msg) { w.innerHTML = `<div class="sy-center">${panel("【武魂系統】", `${C.who ? `<div class="sy-who">${pic(C.who, 64)}<small>${C.who === "master" ? "大師" : C.who === "tangsan" ? "唐三" : ""}</small></div>` : ""}<p class="sy-type">${C.msg}</p>`, "sy-pop")}</div>`; return; }
    if (C.plan) return renderPlan(w);
    if (!C.r) { w.innerHTML = `${hud()}<div class="sy-center">${panel("【武魂系統】", `<p class="sy-type">魂力感應中……</p>`)}</div>`; return; }
    if (C.view) return renderView(w);
    let body;
    const s = cur();
    if (C.r.out_at) body = panel("【下山歷練】", `<p class="sy-big">修煉暫停，下山歷練中</p><p class="sy-dim">停在：${esc((s || {}).label || "")}<br>外出時仍可使用下方的打卡、推甄、數據面板。</p><div class="sy-acts"><button type="button" class="sy-btn pri" data-c="back-in">我回來了・繼續任務</button></div>`);
    else if (!s) { const n = C.r.steps.filter(x => x.done && !x.skip).length;
      body = panel("【夜修結算】", `<div class="sy-who">${pic("master", 64)}<small>大師</small></div><p class="sy-big">今日修煉已全部處理</p><p class="sy-dim">完成 ${n}／${C.r.steps.length}。魂力會在夢裡沉澱，去睡吧。</p>`, "sy-gold"); }
    else {
      let act = "";
      if (s.t === "checkin") act = `<button type="button" class="sy-btn pri" data-v="checkin">開始今日功課</button>`;
      if (s.t === "vow") act = `<input type="text" id="sy-vow" maxlength="60" placeholder="魂師立誓：今天要做到什麼"><button type="button" class="sy-btn pri" data-c="vow">立誓</button>`;
      if (s.t === "focus") act = `<button type="button" class="sy-btn pri" data-v="focus">閉關修煉・${s.min || 50} 分鐘</button>`;
      if (s.t === "task") act = `<button type="button" class="sy-btn pri" data-c="task">任務完成・回報大師</button>`;
      if (s.t === "custom") act = `<button type="button" class="sy-btn pri" data-c="done">任務完成</button>`;
      if (s.t === "wrapup") act = `<button type="button" class="sy-btn pri" data-c="wrap">開始夜修結算</button>`;
      const next = C.r.steps.slice(C.r.idx + 1).find(x => !x.done);
      const cond = s.t === "focus" ? `閉關專注 ${s.min || 50} 分鐘` : s.t === "checkin" ? "完成這個時段的功課" : s.t === "vow" ? "寫下今天的誓言" : s.t === "wrapup" ? "完成一鍵收尾" : "完成這件事";
      const alt = s.t === "checkin" ? `<button type="button" class="sy-link" data-c="done">已經打好了</button>` : s.t === "focus" || s.t === "wrapup" ? `<button type="button" class="sy-link" data-c="done">已經完成了</button>` : "";
      body = panel(`【大師發布】${tl(s)}・${C.r.idx + 1}／${C.r.steps.length}`, `<div class="sy-who sm">${pic(s.t === "checkin" ? "xiaowu" : s.t === "focus" ? "tangsan" : "master", 44)}<small>${s.t === "checkin" ? "小舞：「先把自己顧好，才能修煉！」" : s.t === "focus" ? "唐三：「我陪你一起閉關。」" : s.t === "vow" ? "大師：「說出口，就是承諾。」" : "大師：「去吧。」"}</small></div><p class="sy-big">${esc(s.label)}</p>${s.sub ? `<p class="sy-dim">${esc(s.sub)}</p>` : ""}
        <div class="sy-row"><span>完成條件</span><b>${cond}</b></div><div class="sy-row"><span>完成後</span><b>大師考核 3 題・魂力增長</b></div>
        <div class="sy-acts">${act}</div>${alt}<button type="button" class="sy-link" data-c="skip">略過此任務</button>
        ${next ? `<p class="sy-next">下一個：${esc(next.label)}</p>` : ""}`);
    }
    w.innerHTML = `${hud()}<div class="sy-center">${body}</div>${dock()}`;
    if (s && s.t === "vow" && !C.r.out_at) setTimeout(() => { const i = document.getElementById("sy-vow"); if (i) i.focus(); }, 60);
  }
  function renderPlan(w) {
    const P = C.plan;
    w.innerHTML = `${hud()}<div class="sy-center">${panel("【大師】今日修煉安排", `<div class="sy-who sm">${pic("master", 44)}<small>大師：「這是我依你今天的進度排的。不合適就改。」</small></div>
      <ol class="sy-list">${P.map((s, i) => `<li><span><em>${tl(s)}</em>${esc(s.label)}${s.t === "focus" ? `<small>${s.min} 分</small>` : ""}</span>
        <span class="sy-ops"><button type="button" data-c="up" data-i="${i}" ${i ? "" : "disabled"}>↑</button><button type="button" data-c="down" data-i="${i}" ${i < P.length - 1 ? "" : "disabled"}>↓</button><button type="button" data-c="del" data-i="${i}">✕</button></span></li>`).join("") || "<li>（空）</li>"}</ol>
      <div class="sy-add"><select id="sy-add-t"><option value="focus">專注修煉</option><option value="task">主線任務</option><option value="checkin">日常打卡</option><option value="custom">支線任務</option></select>
        <input type="text" id="sy-add-l" placeholder="任務內容" maxlength="40"><input type="number" id="sy-add-m" value="50" min="5" max="180" title="分鐘"><button type="button" data-c="add">新增</button></div>
      <div class="sy-acts"><button type="button" class="sy-btn pri" data-c="start">遵命・開始修煉</button>${C.r ? `<button type="button" class="sy-btn" data-c="plan-x">取消</button>` : `<button type="button" class="sy-btn" data-c="off">今天不進學院</button>`}</div>`)}</div>`;
  }

  /* ---------- 系統面板 ---------- */
  const V = {};
  const VT = { checkin: "日常功課", focus: "閉關修煉", progress: "推甄之路", tasks: "學院任務", wrong: "心魔（弱點）", quiz: "大師考核", dash: "魂力面板" };
  async function renderView(w) {
    if (C.view === "focus" && timer()) return lamp(w);
    const k = C.view, back = `<button type="button" class="sy-back" data-v="">← 回到修煉</button>`;
    w.innerHTML = `${hud()}<div class="sy-center">${panel(`【${VT[k]}】`, `<p class="sy-dim">讀取中……</p>`, "sy-wide")}</div>${dock()}`;
    let body = "";
    try { body = await (VIEWS[k] || (async () => ""))(); } catch (e) { body = `<p class="sy-dim">讀取失敗：${esc(e.message)}</p>`; }
    if (C.view !== k || !document.getElementById("calm-ov")) return;
    const pb = w.querySelector(".sy-pb"); if (pb) pb.innerHTML = back + body;
    if (k === "focus") focusTick();
  }
  /* 打卡：把原本打卡區的勾選框列成系統清單，點下去就是按原本那一格 */
  function scrape() {
    const out = [];
    const ml = document.querySelectorAll("#morning-list .morning-item");
    if (ml.length) out.push({ h: "晨間打卡", items: [...ml].map((l, i) => { const inp = l.querySelector("input"); return { id: "m" + i, el: inp, t: l.textContent.trim(), done: !!(inp && inp.checked) }; }) });
    const life = document.getElementById("today-life");
    if (life && !life.querySelector('input[data-a="step"]')) { const tb = life.querySelector('[data-a="lifeview"][data-id="time"]'); if (tb) tb.click(); }
    if (life) { let h = "生活打卡", grp = null;
      life.querySelectorAll(".pj-cat-h, li").forEach(n => { if (n.classList.contains("pj-cat-h")) { h = n.childNodes[0] ? n.childNodes[0].textContent.trim() : n.textContent.trim(); grp = null; return; }
        const inp = n.querySelector('input[data-a="step"]'); if (!inp) return; if (!grp) { grp = { h, items: [] }; out.push(grp); }
        grp.items.push({ id: "l" + inp.dataset.id, el: inp, t: (n.querySelector(".pj-st") || n).textContent.trim(), tag: (n.querySelector(".lf-tag") || {}).textContent || "", done: inp.checked }); }); }
    V.scr = out; return out;
  }
  /* 打卡後只更新勾選狀態和數字，不重畫整個面板（避免畫面跳動） */
  function syncCk() {
    if (C.view !== "checkin") return; const pb = document.querySelector("#calm-ov .sy-pb"); if (!pb) return;
    const g = scrape(), hs = pb.querySelectorAll(".sy-h small");
    g.forEach((x, gi) => { x.items.forEach(i => { const c = pb.querySelector(`[data-ck="${i.id}"]`); if (c) { c.checked = i.done; c.closest(".sy-chk").classList.toggle("ok", i.done); } }); if (hs[gi]) hs[gi].textContent = `${x.items.filter(i => i.done).length}/${x.items.length}`; });
  }
  const VIEWS = {
    async checkin() {
      await new Promise(r => setTimeout(r, 200));
      const g = scrape(); if (!g.length) return `<p class="sy-dim">找不到打卡項目。到原本的今日頁設定好打卡清單後，這裡就會出現。</p>`;
      const s = cur(), btn = s && s.t === "checkin" && !C.r.out_at ? `<div class="sy-acts"><button type="button" class="sy-btn pri" data-c="done">本時段打卡完成</button></div>` : "";
      return g.map(x => `<h4 class="sy-h">${esc(x.h)}<small>${x.items.filter(i => i.done).length}/${x.items.length}</small></h4>${x.items.map(i => `<label class="sy-chk ${i.done ? "ok" : ""}"><input type="checkbox" data-ck="${i.id}" ${i.done ? "checked" : ""}><span>${esc(i.t)}</span>${i.tag ? `<small>${esc(i.tag)}</small>` : "<small></small>"}</label>`).join("")}`).join("") + btn;
    },
    async focus() {
      const s = cur(), t = timer();
      if (t) return `<div class="sy-timer"><p class="sy-dim">${esc(t.subject || "")}${t.goal ? "・" + esc(t.goal) : ""}</p><p class="sy-dim">${t.mode === "down" ? "倒計時" : "正計時・想出關時按出關"}</p><p class="sy-clock" id="sy-fclk">--:--</p><div class="sy-ring"><i id="sy-fbar"></i></div>
        <div class="sy-acts"><button type="button" class="sy-btn" data-c="fpause" id="sy-fp">暫停</button><button type="button" class="sy-btn pri" data-c="fend">出關</button>${window.DouluoCalm && window.Douluo && window.Douluo.isOn && window.Douluo.isOn() ? `<button type="button" class="sy-btn" data-c="froom">進入修煉室</button>` : ""}</div></div>`;
      const sel = document.getElementById("focus-subject"), opts = sel ? [...sel.options].filter(o => o.value && o.value !== "__custom__").map(o => o.value) : [];
      const want = s && s.t === "focus" ? s : null, norm = window.PopQuiz && window.PopQuiz.normSubj ? window.PopQuiz.normSubj : (x => x);
      const pre = want ? opts.find(o => o === want.subj || norm(o) === norm(want.subj) || o.includes(want.subj || "§") || String(want.subj || "").includes(o)) : null;
      const m0 = want ? want.min || 50 : 50;
      return `<div class="sy-form"><label>科目<select id="sy-fs">${opts.map(o => `<option ${o === pre ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>
        <label>這次要參悟<input type="text" id="sy-fg" maxlength="80" value="${esc(want ? String(want.label).replace(/^[^：]+：/, "") : "")}"></label>
        <label>計時方式<span class="sy-mins"><button type="button" data-fmode="down" class="on">倒計時</button><button type="button" data-fmode="up">正計時（想停再停）</button></span></label>
        <label class="sy-dmin">時間<span class="sy-mins">${[...new Set([25, 50, 90, m0])].sort((a, b) => a - b).map(m => `<button type="button" data-fm="${m}" class="${m0 === m ? "on" : ""}">${m} 分</button>`).join("")}</span></label>
        <div class="sy-acts"><button type="button" class="sy-btn pri" data-c="fstart">開始閉關</button></div></div>${await logHtml()}`;
    },
    async progress() {
      const t = today(), { data } = await db.from("study_items").select("id, subject, title, plan_date, done").eq("user_id", currentUser.id).lte("plan_date", addDay(t, 6)).order("plan_date").order("sort").limit(400);
      const all = data || [], late = all.filter(x => !x.done && x.plan_date < t), now = all.filter(x => x.plan_date >= t);
      const [a1, a2] = await Promise.all([db.from("study_items").select("id", { count: "exact", head: true }).eq("user_id", currentUser.id), db.from("study_items").select("id", { count: "exact", head: true }).eq("user_id", currentUser.id).eq("done", true)]);
      const tot = a1.count || 0, dn = a2.count || 0, pc = tot ? Math.round(dn / tot * 100) : 0;
      const row = x => `<label class="sy-chk ${x.done ? "ok" : ""}"><input type="checkbox" data-si="${x.id}" ${x.done ? "checked" : ""}><span>${esc(x.subject)}・${esc(x.title)}</span><small class="${x.plan_date < t && !x.done ? "sy-red" : ""}">${md(x.plan_date)}</small></label>`;
      const imp = `<div class="sy-imp"><b>📥 讀完一章就導入</b><small>① 複製提示詞，貼到 AI 聊天＋附上講義　② 把 AI 回覆貼回來</small><div class="sy-acts"><button type="button" class="sy-btn pri" data-c="cpp">📋 複製提示詞</button><button type="button" class="sy-btn pri" data-c="imp">＋ 貼上導入</button></div></div>`;
      return imp + `<div class="sy-row"><span>總進度</span><b>${dn}／${tot}（${pc}%）</b></div><div class="sy-prog big"><i style="width:${pc}%"></i></div>
        ${late.length ? `<h4 class="sy-h">逾期未完成<small>${late.length}</small></h4>${late.map(row).join("")}` : ""}<h4 class="sy-h">今天起 7 天</h4>${now.map(row).join("") || `<p class="sy-dim">沒有排定的項目</p>`}`;
    },
    async tasks() {
      const { data } = await db.from("tasks").select("id, title, completed, difficulty").eq("user_id", currentUser.id).eq("task_date", today()).order("completed").limit(60);
      const L = data || [], d = L.filter(x => x.completed).length, DF = { easy: "簡單", normal: "普通", hard: "困難", epic: "史詩" };
      return `<div class="sy-row"><span>今日完成</span><b>${d}／${L.length}</b></div>${L.map(x => `<label class="sy-chk ${x.completed ? "ok" : ""}"><input type="checkbox" data-tk="${x.id}" ${x.completed ? "checked" : ""}><span>${esc(x.title)}</span><small>${DF[x.difficulty] || ""}</small></label>`).join("") || `<p class="sy-dim">今天沒有任務</p>`}`;
    },
    async wrong() {
      const ws = window.PopQuiz && window.PopQuiz.weakSummary ? await window.PopQuiz.weakSummary() : { n: 0, by: {} };
      const since = addDay(today(), -7), { data } = await db.from("quiz_log").select("question, grade, created_at").eq("grade", 0).gte("created_at", since + "T00:00:00+08:00").order("created_at", { ascending: false }).limit(15);
      return `<p class="sy-dim">錯 3 次以上的題目會化成心魔。斬掉它們，魂力才穩。</p><div class="sy-row"><span>心魔（弱點題）</span><b>${ws.n} 隻</b></div>${Object.entries(ws.by).map(([k, n]) => `<div class="sy-row sm"><span>${esc(k)}</span><b>${n}</b></div>`).join("")}
        <div class="sy-acts"><button type="button" class="sy-btn pri" data-c="weak" ${ws.n ? "" : "disabled"}>斬心魔</button></div>
        <h4 class="sy-h">最近 7 天答錯<small>${(data || []).length}</small></h4>${(data || []).map(x => `<p class="sy-li">✗ ${esc(x.question)}</p>`).join("") || `<p class="sy-dim">這週沒有答錯的紀錄</p>`}`;
    },
    async quiz() {
      return `<div class="sy-who sm">${pic("master", 44)}<small>大師：「要考幾題，你自己選。」</small></div><div class="sy-acts">${[3, 5, 10, 20].map(n => `<button type="button" class="sy-btn" data-qn="${n}">${n} 題</button>`).join("")}</div>`;
    },
    async dash() {
      const t = today(), wk = addDay(t, -6);
      const [fs, tk, ql, si, fw] = await Promise.all([
        db.from("focus_sessions").select("duration_seconds").eq("user_id", currentUser.id).eq("session_date", t),
        db.from("tasks").select("completed").eq("user_id", currentUser.id).eq("task_date", t),
        db.from("quiz_log").select("grade").gte("created_at", t + "T06:00:00+08:00"),
        db.from("study_items").select("done").eq("user_id", currentUser.id).gte("plan_date", wk).lte("plan_date", t),
        db.from("focus_sessions").select("session_date, duration_seconds").eq("user_id", currentUser.id).gte("session_date", wk)]);
      const fm = Math.round((fs.data || []).reduce((a, x) => a + (x.duration_seconds || 0), 0) / 60), tl2 = tk.data || [], q = ql.data || [], s7 = si.data || [];
      const days = [...Array(7)].map((_, i) => addDay(wk, i)), by = {}; (fw.data || []).forEach(x => { by[x.session_date] = (by[x.session_date] || 0) + (x.duration_seconds || 0) / 60; });
      const mx = Math.max(60, ...days.map(d => by[d] || 0));
      const st0 = dl() && dl().d; const stat = (l, v, sub) => `<div class="sy-stat"><small>${l}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ""}</div>`;
      return `<div class="sy-stats">${stat("魂力等級", st0 ? `${st0.level} 級` : "—", st0 ? `${(st0.state.rings || []).length} 個魂環` : "")}${stat("今日閉關", fm >= 60 ? `${Math.floor(fm / 60)}h ${fm % 60}m` : `${fm}m`)}${stat("今日任務", `${tl2.filter(x => x.completed).length}/${tl2.length}`)}${stat("考核正確率", q.length ? `${Math.round(q.filter(x => x.grade > 0).length / q.length * 100)}%` : "—", `${q.length} 題`)}${stat("本週推甄", `${s7.filter(x => x.done).length}/${s7.length}`)}</div>
        <h4 class="sy-h">近 7 天閉關（分鐘）</h4><div class="sy-bars">${days.map(d => `<div><small>${Math.round(by[d] || 0)}</small><i style="height:${Math.round((by[d] || 0) / mx * 100)}%"></i><em>${md(d)}</em></div>`).join("")}</div>`;
    }
  };
  /* 閉關紀錄：今天和前兩天，可以改時間／分鐘、刪除、補記，改完獎勵和魂力會照新時數重算（多退少補） */
  async function logHtml() {
    const t = today(), from = addDay(t, -2);
    const { data } = await db.from("focus_sessions").select("*").eq("user_id", currentUser.id).gte("session_date", from).order("started_at", { ascending: false }).limit(60);
    const rows = data || []; window.__focusPast = rows.filter(r => r.session_date !== t);
    const tm = iso => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
    const by = {}; rows.forEach(r => { (by[r.session_date] = by[r.session_date] || []).push(r); });
    const day = d => d === t ? "今天" : d === addDay(t, -1) ? "昨天" : "前天";
    return `<h4 class="sy-h">閉關紀錄<small>忘了出關？點 ✏️ 改時間</small></h4>
      ${[t, addDay(t, -1), from].map(d => { const L = by[d] || [], m = Math.round(L.reduce((a, r) => a + (r.duration_seconds || 0), 0) / 60);
        return `<div class="sy-row sm"><span>${day(d)} ${md(d)}</span><b>${m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`}</b></div>
          ${L.map(r => `<div class="sy-log"><span>${tm(r.started_at)}${r.ended_at ? "–" + tm(r.ended_at) : ""}</span><span>${esc(r.subject || "")}</span><b>${Math.round((r.duration_seconds || 0) / 60)} 分</b><button type="button" data-fe="${r.id}" title="修改">✏️</button><button type="button" data-fd="${r.id}" title="刪除">🗑️</button></div>`).join("")}
          <button type="button" class="sy-link" data-fa="${d}">＋ 補記到${day(d)}</button>`; }).join("")}
      <p class="sy-dim" style="font-size:12.5px">改少會收回多拿的經驗、金幣和魂力；改多或補記會補給你。只能改今天和前兩天。</p>`;
  }
  /* 編輯視窗關掉後，重新整理紀錄 */
  function afterEdit() { let n = 0; const w = () => { const m = document.getElementById("modal"); if (m && m.style.display !== "none" && n++ < 600) return setTimeout(w, 500); setTimeout(() => { if (C.view === "focus" && !timer()) renderView(shell()); }, 800); }; setTimeout(w, 500); }
  const timer = () => { try { return typeof focusTimer !== "undefined" ? focusTimer : null; } catch (_) { return null; } };
  /* ---------- 閉關：只剩一盞燈 ---------- */
  const L = { hideAt: 0, nextLine: 0, start: 0 };
  const amb = () => (window.DouluoCalm && window.DouluoCalm.amb) || null;
  function lamp(w) {
    const t = timer(); L.start = Date.now(); L.nextLine = Date.now() + 20 * 60e3;
    const sndOn = amb() && amb().on();
    document.getElementById("calm-ov").classList.add("lamp"); bg(0, "lamp-init");
    w.innerHTML = `<div class="sy-lamp">
      <p class="sy-lline" id="sy-lline"></p>
      <div class="sy-lclk"><p class="sy-dim">${esc(t.subject || "")}${t.goal ? "・" + esc(t.goal) : ""}・${t.mode === "down" ? "倒計時" : "正計時"}</p><p class="sy-clock" id="sy-fclk">--:--</p></div>
      <div class="sy-lui" id="sy-lui"><div class="sy-acts" style="justify-content:center"><button type="button" class="sy-btn" data-c="fpause" id="sy-fp">暫停</button><button type="button" class="sy-btn pri" data-c="fend">出關</button>${amb() ? `<button type="button" class="sy-btn" data-c="snd">${sndOn ? "🔉 聲音開" : "🔈 聲音關"}</button>` : ""}</div>
        <button type="button" class="sy-link" data-v="" style="align-self:center">離開這盞燈（計時繼續）</button></div>
      <p class="sy-tap">碰一下螢幕顯示按鈕</p></div>`;
    if (sndOn) try { amb().start(); } catch (_) {}
    showUi(); focusTick();
  }
  function showUi() { const u = document.getElementById("sy-lui"); if (!u) return; u.classList.add("on"); L.hideAt = Date.now() + 3000; }
  const LINES = ["唐三：「別急。」", "唐三：「有雜念，就看著它走過去。」", "唐三：「我還在這裡。」", "風從修煉場吹過去。", "魂力從丹田緩緩升起，魂環亮了一點。", "呼吸變得很長、很慢。", "遠處傳來學院的鐘聲。", "唐三：「回到眼前這一頁就好。」", "小舞在遠處偷看你們，又跑走了。", "大師站在廊下，看了你一眼，點點頭。"];
  function focusTick() {
    const lampOn = !!document.querySelector("#calm-ov .sy-lamp");
    if (lampOn) { const t = timer();
      if (!t) { const w = shell(); document.getElementById("calm-ov").classList.remove("paused"); w.innerHTML = `<div class="sy-lamp"><p class="sy-open">你睜開眼。</p></div>`; try { amb() && amb().stop(); } catch (_) {} setTimeout(() => { if (C.view === "focus") { C.view = null; render(); } }, 2600); return; }
      const u = document.getElementById("sy-lui"); if (u && Date.now() > L.hideAt) u.classList.remove("on");
      let ms0 = 0; try { ms0 = focusElapsedMs(t); } catch (_) {}
      const lv = Math.min(1, ms0 / (90 * 60000)); bg(lv, `lamp|${place()}|${window.CalmScene ? window.CalmScene.period() : ""}|${myRings().join()}|${lv.toFixed(2)}`);
      document.getElementById("calm-ov").classList.toggle("paused", t.status !== "running");
      if (t.status === "running" && Date.now() >= L.nextLine) { L.nextLine = Date.now() + (18 + Math.random() * 6) * 60e3; const ln = document.getElementById("sy-lline"); if (ln) { ln.innerHTML = (l => { const m = /^(唐三)：「(.+)」$/.exec(l); return m ? `<span class="sy-sp">${pic("tangsan", 30)}<b>唐三</b></span>${esc(m[2])}` : esc(l); })(pick(LINES)); ln.classList.remove("show"); void ln.offsetWidth; ln.classList.add("show"); } }
    }
    focusTick0();
  }
  function focusTick0() {
    if (C.view !== "focus" || !document.getElementById("sy-fclk")) return; const t = timer();
    if (!t) { if (!document.querySelector("#calm-ov .sy-lamp")) renderView(shell()); return; }
    let ms = 0; try { ms = focusElapsedMs(t); } catch (_) {}
    const show = t.mode === "down" ? Math.max(0, t.plannedMinutes * 60000 - ms) : ms, sec = Math.floor(show / 1000);
    document.getElementById("sy-fclk").textContent = `${Math.floor(sec / 3600) ? Math.floor(sec / 3600) + ":" : ""}${String(Math.floor(sec / 60) % 60).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
    const bar = document.getElementById("sy-fbar"); if (bar && t.mode === "down") bar.style.width = Math.min(100, ms / (t.plannedMinutes * 600)) + "%";
    const pb = document.getElementById("sy-fp"); if (pb) pb.textContent = t.status === "running" ? "暫停" : "繼續";
  }
  setInterval(() => { if (C.on && C.view === "focus") focusTick(); }, 1000);

  /* ---------- 完成任務 → 考核 → 下一個 ---------- */
  function say(html, ms) { C.msg = html; render(); return new Promise(ok => setTimeout(ok, ms)); }
  function quiz3() {
    return new Promise(ok => { try { window.PopQuiz.chain(3); } catch (_) { return ok(); }
      let n = 0, gone = 0; const w = () => { gone = document.querySelector(".pq-modal") ? 0 : gone + 1; if ((gone < 4 || n < 3) && n++ < 1800) return setTimeout(w, 500); ok(); }; setTimeout(w, 500); });
  }
  async function complete(opt) {
    const s = cur(); if (!s || C.busy) return; C.busy = true;
    try {
      if (s.t === "focus" && s.ref && !(opt && opt.keep)) await db.from("study_items").update({ done: true, done_at: new Date().toISOString() }).eq("id", s.ref);
      s.done = true; if (opt && opt.skip) s.skip = true;
      const nx = C.r.steps.findIndex(x => !x.done); C.r.idx = nx < 0 ? C.r.steps.length : nx; await save(); C.view = null;
      if (!(opt && opt.skip)) { C.who = "tangsan"; await say(`${pick(["做得好。", "這一關過了。", "魂力又凝實了一點。"])}<br><b>【完成】${esc(s.label)}</b>`, 1700);
        if (nx >= 0 && window.PopQuiz && window.PopQuiz.chain) { C.who = "master"; await say("大師：「別高興太早。考你 3 題。」", 1400); C.msg = null; render(); await quiz3(); } }
      if (nx >= 0) { C.who = "master"; await say(`下一關：<br><b>${esc(C.r.steps[nx].label)}</b>`, 1500); }
      C.msg = null; C.who = null; if (!(opt && opt.skip)) try { const D = window.Douluo; if (D && D.load) D.load(true); } catch (_) {} render();
    } finally { C.busy = false; }
  }
  function askStudy() {
    const s = cur(); if (!s) return;
    C.msg = null; C.view = null; render();
    shell().innerHTML = `<div class="sy-center">${panel("【出關】", `<div class="sy-who">${pic("tangsan", 64)}<small>唐三</small></div><p class="sy-big">${esc(s.label)}</p><p class="sy-dim">這一章參悟完了嗎？</p>
      <div class="sy-acts"><button type="button" class="sy-btn pri" data-c="st-all">參悟完了・推甄項目打勾</button><button type="button" class="sy-btn" data-c="st-keep">還沒讀完・下次繼續</button></div>`, "sy-pop")}</div>`;
  }

  async function onClick(e) {
    const t = e.target; if (!t || !t.closest) return;
    if (t.closest(".sy-lamp") && !t.closest("button")) return showUi();
    const vb = t.closest("[data-v]"); if (vb) { if (document.querySelector("#calm-ov .sy-lamp")) try { amb() && amb().stop(); } catch (_) {} C.view = vb.dataset.v || null; return C.view ? renderView(shell()) : render(); }
    const fe = t.closest("[data-fe]"); if (fe && typeof openFocusEditor === "function") { openFocusEditor(Number(fe.dataset.fe)); return afterEdit(); }
    const fd = t.closest("[data-fd]"); if (fd && typeof deleteFocusSession === "function") { await deleteFocusSession(Number(fd.dataset.fd)); return setTimeout(() => { if (C.view === "focus") renderView(shell()); }, 800); }
    const fa = t.closest("[data-fa]"); if (fa && typeof openFocusEditor === "function") { openFocusEditor(null); setTimeout(() => { const d = document.getElementById("fe-date"); if (d) d.value = fa.dataset.fa; }, 60); return afterEdit(); }
    const qn = t.closest("[data-qn]"); if (qn && window.PopQuiz) return window.PopQuiz.self(Number(qn.dataset.qn));
    const fmo = t.closest("[data-fmode]"); if (fmo) { fmo.parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === fmo)); const d = document.querySelector("#calm-ov .sy-dmin"); if (d) d.style.display = fmo.dataset.fmode === "up" ? "none" : ""; return; }
    const fm = t.closest("[data-fm]"); if (fm) { fm.parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === fm)); return; }
    const b = t.closest("[data-c]"); if (!b) return; const a = b.dataset.c, i = Number(b.dataset.i);
    if (a === "off") return setOn(false);
    if (a === "replan") { C.view = null; C.plan = C.r ? C.r.steps.filter(s => !s.done).map(s => Object.assign({}, s)) : await suggest(); return render(); }
    if (C.plan) {
      const P = C.plan;
      if (a === "up" && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
      if (a === "down" && i < P.length - 1) [P[i + 1], P[i]] = [P[i], P[i + 1]];
      if (a === "del") P.splice(i, 1);
      if (a === "add") { const ty = document.getElementById("sy-add-t").value, l = document.getElementById("sy-add-l").value.trim(), m = Math.max(5, Math.min(180, Number(document.getElementById("sy-add-m").value) || 50));
        if (!l) return document.getElementById("sy-add-l").focus(); P.push({ id: uid(), t: ty, label: l, min: ty === "focus" ? m : undefined }); }
      if (a === "plan-x") { C.plan = null; return render(); }
      if (a === "start") { const done = C.r ? C.r.steps.filter(s => s.done) : []; C.r = { day: today(), steps: [...done, ...P], idx: done.length, out_at: null }; C.plan = null; await save();
        const s = cur(); if (s) { C.who = "master"; await say(`今天的修煉，${C.r.steps.length} 關。<br>一關一關來。`, 1600); await say(`第一關：<br><b>${esc(s.label)}</b>`, 1300); C.msg = null; C.who = null; } }
      return render();
    }
    const s = cur();
    if (a === "out") { C.r.out_at = new Date().toISOString(); C.view = null; await save(); return render(); }
    if (a === "back-in") { C.r.out_at = null; await save(); C.who = "xiaowu"; await say("你回來啦！繼續修煉吧。", 1300); C.msg = null; C.who = null; return render(); }
    if (a === "skip") return complete({ skip: true });
    if (a === "done") return s && s.t === "focus" && s.ref ? askStudy() : complete();
    if (a === "st-all") return complete();
    if (a === "st-keep") return complete({ keep: true });
    if (a === "vow") { const v = (document.getElementById("sy-vow") || {}).value || ""; if (!v.trim()) return;
      try { await db.from("douluo_vows").upsert({ user_id: currentUser.id, day: today(), vow: v.trim(), updated_at: new Date().toISOString() }); } catch (_) {}
      if (window.DouluoCalm && window.DouluoCalm._w) window.DouluoCalm._w.vowDay = null;
      s.label = `心念：「${v.trim()}」`; return complete(); }
    if (a === "task") { try { if (typeof toggleTask === "function") await toggleTask(s.ref, true, null); } catch (_) {} return complete(); }
    if (a === "wrap") { if (window.WrapUp) window.WrapUp.open(); return; }
    if (a === "cpp") { if (window.KB && window.KB.copyPrompt) window.KB.copyPrompt(); return; }
    if (a === "imp") { if (window.KB && window.KB.importFor) window.KB.importFor(); return; }
    if (a === "weak") { if (window.PopQuiz) window.PopQuiz.weak(); return; }
    if (a === "fstart") {
      const sel = document.getElementById("focus-subject"), sub = (document.getElementById("sy-fs") || {}).value, goal = (document.getElementById("sy-fg") || {}).value || "", on = document.querySelector("#calm-ov [data-fm].on"), mins = on ? Number(on.dataset.fm) : 50, md0 = document.querySelector("#calm-ov [data-fmode].on"), mode = md0 ? md0.dataset.fmode : "down";
      if (sel && sub) { sel.value = sub; sel.dispatchEvent(new Event("change", { bubbles: true })); }
      const g = document.getElementById("focus-goal"); if (g) { g.value = goal; g.dispatchEvent(new Event("input", { bubbles: true })); }
      try { if (typeof setFocusMode === "function") setFocusMode(mode); else focusMode = mode; if (mode === "down") { if (typeof setFocusMinutes === "function") setFocusMinutes(mins); else focusPlannedMinutes = mins; } } catch (_) {}
      try { startFocus(); } catch (err) { toast("沒有開始：" + err.message); }
      C.focusSeen = false; setTimeout(() => renderView(shell()), 400); return;
    }
    if (a === "fpause") { const tm = timer(); try { if (tm && tm.status === "running") pauseFocus(); else resumeFocus(); } catch (_) {} return; }
    if (a === "fend") { try { finishFocus("manual"); } catch (_) {} return; }
    if (a === "snd") { const A2 = amb(); if (A2) { A2.set(!A2.on()); b.textContent = A2.on() ? "🔉 聲音開" : "🔈 聲音關"; showUi(); } return; }
    if (a === "froom") { try { window.DouluoCalm.room(); } catch (_) {} return; }
  }
  async function onChange(e) {
    const t = e.target;
    if (t.dataset.ck) { const it = (V.scr || []).flatMap(g => g.items).find(x => x.id === t.dataset.ck); if (it && it.el) it.el.click(); t.closest(".sy-chk").classList.toggle("ok", t.checked); setTimeout(syncCk, 900); return; }
    if (t.dataset.si) { await db.from("study_items").update({ done: t.checked, done_at: t.checked ? new Date().toISOString() : null }).eq("id", Number(t.dataset.si)); t.closest(".sy-chk").classList.toggle("ok", t.checked); return; }
    if (t.dataset.tk) { try { await toggleTask(Number(t.dataset.tk), t.checked, null); } catch (_) {} t.closest(".sy-chk").classList.toggle("ok", t.checked); return; }
  }

  /* 專注結束 → 這一步完成；一鍵收尾按「完成」→ 結算這步完成 */
  setInterval(() => {
    if (!C.on || !C.r) return; const t = timer(), s = cur();
    if (!s || s.t !== "focus") { C.focusSeen = !!t; return; }
    if (t) C.focusSeen = true; else if (C.focusSeen) { C.focusSeen = false;
      let n = 0; const w = () => { if (document.querySelector(".dl-bg, .vg-modal, #dlc-room") && n++ < 600) return setTimeout(w, 1000); if (cur() === s) { if (s.ref) askStudy(); else complete(); } }; setTimeout(w, 2500); }
  }, 1000);
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest('[data-wu="finish"], [data-wu="tomorrow"]'); if (!b || !C.on) return; const s = cur(); if (s && s.t === "wrapup") setTimeout(() => complete(), 600); }, true);

  /* ---------- 開關 ---------- */
  async function setOn(v, silent) {
    C.on = v; try { localStorage.setItem("calmOn", v ? "1" : "0"); } catch (_) {}
    if (!silent && hasDb()) db.from("user_settings").upsert({ user_id: currentUser.id, calm_on: v, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).then(({ error }) => { if (error) toast("沉靜模式同步失敗：" + error.message); });
    C.view = null; C.plan = null; C.msg = null; render(); if (v) await start();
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
    db.from("user_settings").select("calm_on").eq("user_id", currentUser.id).maybeSingle().then(({ data }) => { if (data && data.calm_on !== C.on) { C.on = !!data.calm_on; try { localStorage.setItem("calmOn", C.on ? "1" : "0"); } catch (_) {} } render(); if (C.on) start(); });
  })(0);
  setInterval(() => { if (C.on && C.r && C.r.day !== today()) { C.r = null; C.view = null; start(); } }, 60e3);
  setInterval(() => { toggleBtn(); const h = document.querySelector("#calm-ov .sy-hud span:nth-child(2)"); if (h) h.textContent = `${md(today())}・${clock()}`; }, 15000);
  /* 斗羅的對話泡泡（唐三・一起修煉中、夥伴關心）→ 在系統裡變成場景字幕 */
  function sub(html, ms) {
    const o = document.getElementById("calm-ov"); if (!o) return;
    let ln = o.querySelector(".sy-lamp #sy-lline");
    if (!ln) { ln = o.querySelector(".sy-sub") || Object.assign(document.createElement("p"), { className: "sy-sub" }); o.appendChild(ln); }
    ln.innerHTML = html; ln.classList.remove("show"); void ln.offsetWidth; ln.classList.add("show");
    if (ms) L.nextLine = Math.max(L.nextLine, Date.now() + 8 * 60e3);
  }
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (!C.on || !n.classList || !n.classList.contains("dl-bubble")) return;
    const img = n.querySelector("img, .dl-emo"), who = (n.querySelector("small") || {}).textContent || "唐三", txt = (n.querySelector("p") || {}).textContent || "";
    const body = txt.replace(who, "").trim(); n.remove(); if (!body) return;
    sub(`<span class="sy-sp">${img ? img.outerHTML : ""}<b>${esc(who)}</b></span>${esc(body)}`, 1);
  }))).observe(document.body, { childList: true });
  window.Calm = { on: () => C.on, set: setOn, _c: C };

  const st = document.createElement("style");
  st.textContent = `
  body.calm-lock{overflow:hidden}body.calm-lock .ft,body.calm-lock .ft-mini,body.calm-lock #dl-float{display:none!important}
  #calm-ov{--cy:#f4c96b;--cy2:rgba(244,201,107,.38);position:fixed;inset:0;z-index:9500;background:radial-gradient(ellipse at 50% 25%,#1d1640 0%,#0b0a1f 55%,#040309 100%);color:#efe6cf;font-family:"Noto Sans TC",system-ui,sans-serif;overflow:hidden}
  .sy-grid{position:absolute;inset:0;background-image:radial-gradient(circle at 50% 42%,transparent 118px,rgba(241,196,15,.10) 119px,transparent 121px),radial-gradient(circle at 50% 42%,transparent 170px,rgba(155,89,182,.10) 171px,transparent 173px),radial-gradient(circle at 50% 42%,transparent 226px,rgba(231,76,60,.08) 227px,transparent 229px),radial-gradient(1.5px 1.5px at 20% 30%,rgba(216,255,156,.5),transparent),radial-gradient(1.5px 1.5px at 75% 65%,rgba(216,255,156,.4),transparent),radial-gradient(1px 1px at 40% 80%,rgba(216,255,156,.4),transparent);background-size:auto;opacity:calc(.22 + var(--lit, 0) * .78);filter:brightness(calc(.7 + var(--lit, 0) * 1.6)) saturate(calc(.6 + var(--lit, 0)));transition:opacity 3s,filter 3s;-webkit-mask-image:radial-gradient(ellipse at center,#000 30%,transparent 80%);mask-image:radial-gradient(ellipse at center,#000 30%,transparent 80%);pointer-events:none}
  .sy-scan{position:absolute;inset:auto 0 0 0;height:40%;background:radial-gradient(ellipse at 50% 100%,rgba(60,160,110,.16),transparent 70%);pointer-events:none}@keyframes syRings{50%{opacity:.6}}
  .sy-bg{position:absolute;inset:0}.sy-dim-l{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,5,16,.55),rgba(6,5,16,.35) 40%,rgba(6,5,16,.7));transition:opacity 1.2s;pointer-events:none}
  #calm-ov.lamp .sy-dim-l{opacity:0}#calm-ov.lamp .sy-bg{filter:none}
  .sy-wrap{position:relative;height:100%;display:flex;flex-direction:column;overflow:auto}
  .sy-hud{display:grid;grid-template-columns:1fr auto;gap:4px 10px;padding:14px 18px 6px;font-size:12.5px;letter-spacing:.08em;color:#d9c79a}.sy-hud small{grid-column:1/3;opacity:.7}
  .sy-prog{grid-column:1/3;height:3px;background:rgba(244,201,107,.15);overflow:hidden}.sy-prog i{display:block;height:100%;background:var(--cy);box-shadow:0 0 8px var(--cy)}.sy-prog.big{height:6px;margin:0 0 6px}
  .sy-center{flex:1;display:flex;align-items:center;justify-content:center;padding:14px}
  .sy-panel{position:relative;width:min(520px,100%);border:1px solid var(--cy2);background:linear-gradient(180deg,rgba(40,30,80,.78),rgba(14,10,32,.9));box-shadow:0 0 0 1px rgba(244,201,107,.08) inset,0 0 30px rgba(244,201,107,.15);clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px);animation:syIn .45s ease both}
  .sy-panel.sy-wide{width:min(620px,100%)}.sy-panel.sy-gold{--cy:#ffd479;--cy2:rgba(255,212,121,.4)}
  @keyframes syIn{from{opacity:0;transform:scale(.96);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}
  .sy-ph{padding:10px 16px;border-bottom:1px solid var(--cy2);color:var(--cy);font-weight:700;letter-spacing:.12em;font-size:14px;text-shadow:0 0 8px var(--cy2)}
  .sy-pb{padding:16px;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 230px);overflow:auto}
  .sy-big{font-size:21px;font-weight:700;line-height:1.5;margin:0;color:#fff8e6}.sy-dim{margin:0;font-size:14px;line-height:1.7;color:#cdbf9e}
  .sy-type{font-size:18px;line-height:1.9;letter-spacing:.08em;margin:0;text-align:center}
  .sy-pop .sy-pb{padding:26px 18px}
  .sy-row{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;border-top:1px dashed rgba(244,201,107,.18);padding-top:8px}.sy-row span{color:#c3ae85}.sy-row b{color:#fff6e0;font-weight:600}.sy-row.sm{border:0;padding:0 0 0 8px;font-size:13px}
  .sy-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
  #calm-ov button{font-family:inherit;cursor:pointer}
  .sy-btn{border:1px solid var(--cy2);background:rgba(244,201,107,.06);color:#efe6cf;padding:10px 16px;font-size:14.5px;letter-spacing:.06em;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
  .sy-btn.pri{background:linear-gradient(90deg,rgba(244,201,107,.9),rgba(230,150,60,.9));color:#1d1405;font-weight:700;border-color:transparent;box-shadow:0 0 16px rgba(244,201,107,.45)}.sy-btn:disabled{opacity:.35}
  .sy-link{border:0;background:none;color:#a8946d;font-size:13px;padding:2px 0;text-align:left;text-decoration:underline;text-underline-offset:3px;align-self:flex-start}
  .sy-next{margin:4px 0 0;font-size:12.5px;color:#8c7b5a}
  #calm-ov input[type=text],#calm-ov input[type=number],#calm-ov select{background:rgba(0,10,20,.6);border:1px solid var(--cy2);color:#fff6e0;padding:10px 12px;font-size:15px;font-family:inherit;min-width:0;border-radius:0}
  #sy-vow{flex:1;min-width:200px}
  .sy-list{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14px}.sy-list li{padding:7px 8px;background:rgba(244,201,107,.05);border-left:2px solid var(--cy2)}
  .sy-list em{font-style:normal;font-size:11px;color:var(--cy);border:1px solid var(--cy2);padding:0 5px;margin-right:6px}.sy-list small{color:#a8946d;margin-left:6px}
  .sy-ops{float:right;display:inline-flex;gap:3px}.sy-ops button{border:1px solid var(--cy2);background:none;color:#f1e2bd;padding:0 8px}.sy-ops button:disabled{opacity:.25}
  .sy-add{display:flex;gap:6px;flex-wrap:wrap}.sy-add input[type=text]{flex:1;min-width:120px}.sy-add input[type=number]{width:66px}.sy-add button{border:1px solid var(--cy2);background:none;color:#efe6cf;padding:0 14px}
  .sy-dock{display:flex;gap:4px;justify-content:center;flex-wrap:wrap;padding:6px 10px}.sy-dock button{border:1px solid rgba(244,201,107,.25);background:rgba(6,20,36,.7);color:#d9c79a;padding:8px 12px;font-size:13px;letter-spacing:.1em}.sy-dock button.on{color:#1d1405;background:var(--cy)}
  .sy-foot{display:flex;gap:14px;justify-content:center;padding:4px 10px 18px}.sy-foot button{border:0;background:none;color:#7d6d50;font-size:12.5px;text-decoration:underline;text-underline-offset:3px}
  .sy-back{align-self:flex-start;border:0;background:none;color:var(--cy);font-size:13px;padding:0}
  .sy-h{margin:8px 0 0;font-size:13px;color:var(--cy);letter-spacing:.12em;display:flex;justify-content:space-between}.sy-h small{color:#a8946d}
  .sy-chk{display:grid;grid-template-columns:22px 1fr auto;gap:8px;align-items:center;padding:9px 8px;border:1px solid rgba(244,201,107,.12);background:rgba(244,201,107,.03);font-size:14.5px;cursor:pointer}
  .sy-chk input{appearance:none;-webkit-appearance:none;width:18px;height:18px;border:1.5px solid var(--cy);margin:0;display:grid;place-items:center;cursor:pointer}.sy-chk input:checked{background:var(--cy);box-shadow:0 0 8px var(--cy)}.sy-chk input:checked::after{content:"✓";color:#1d1405;font-size:13px;font-weight:900}
  .sy-chk.ok span{color:#8c7b5a;text-decoration:line-through}.sy-chk small{color:#a8946d;font-size:11.5px}.sy-red{color:#ff8a8a!important}
  .sy-li{margin:0;font-size:13px;color:#dccdab;line-height:1.6}
  .sy-form{display:flex;flex-direction:column;gap:10px}.sy-form label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:#c3ae85;letter-spacing:.08em}
  .sy-mins{display:flex;gap:6px}.sy-mins button{flex:1;border:1px solid var(--cy2);background:none;color:#efe6cf;padding:9px 0}.sy-mins button.on{background:var(--cy);color:#1d1405;font-weight:700}
  .sy-timer{text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center}.sy-clock{font:300 64px/1 ui-monospace,"SF Mono",monospace;letter-spacing:.06em;margin:6px 0;color:#fff8e6;text-shadow:0 0 18px rgba(244,201,107,.6)}
  .sy-ring{width:100%;height:4px;background:rgba(244,201,107,.15)}.sy-ring i{display:block;height:100%;width:0;background:var(--cy);box-shadow:0 0 10px var(--cy);transition:width 1s linear}
  .sy-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}.sy-stat{border:1px solid rgba(244,201,107,.2);padding:10px;display:flex;flex-direction:column;gap:2px}.sy-stat small{color:#c3ae85;font-size:12px}.sy-stat b{font-size:22px;color:#fff8e6}.sy-stat em{font-style:normal;font-size:11.5px;color:#8c7b5a}
  .sy-bars{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;height:130px;align-items:end}.sy-bars div{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:2px}.sy-bars i{width:70%;background:linear-gradient(180deg,var(--cy),rgba(244,201,107,.25));min-height:2px}.sy-bars small{font-size:10.5px;color:#f1e2bd}.sy-bars em{font-style:normal;font-size:10px;color:#8c7b5a}
  .sy-lamp{position:relative;height:100%;cursor:pointer}
  .sy-orb{--lv:0;position:relative;width:180px;height:180px;display:grid;place-items:center}
  .sy-orb::before{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid rgba(244,201,107,calc(.25 + var(--lv)*.6));box-shadow:0 0 calc(10px + var(--lv)*40px) rgba(244,201,107,.5);animation:syBreath 8s ease-in-out infinite}
  .sy-orb i{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle,#fff6d8,#f4c96b 60%,transparent 70%);box-shadow:0 0 calc(20px + var(--lv)*60px) calc(4px + var(--lv)*14px) rgba(244,201,107,.55);animation:syBreath 8s ease-in-out infinite}
  @keyframes syBreath{0%,100%{transform:scale(.88);opacity:.75}50%{transform:scale(1.08);opacity:1}}
  .sy-lamp.paused .sy-orb{filter:grayscale(.8) brightness(.5)}.sy-lamp.paused .sy-orb::before,.sy-lamp.paused .sy-orb i{animation-play-state:paused}
  .sy-ts{position:absolute;right:18px;bottom:22px;opacity:.28;filter:grayscale(1) brightness(.55) contrast(1.2);animation:syBreath 10s ease-in-out infinite}
  .sy-lline{position:absolute;left:16px;right:16px;top:24%;text-align:center;font:15.5px/1.8 "Noto Serif TC",serif;letter-spacing:.12em;color:#fff6e0;opacity:0;margin:0;padding:8px 14px;background:rgba(0,0,0,.45);border-radius:4px;text-shadow:0 1px 4px #000}
  .sy-lline.show{animation:syLine 11s ease forwards}@keyframes syLine{0%{opacity:0}20%{opacity:.85}75%{opacity:.85}100%{opacity:0}}
  .sy-lui{position:absolute;left:0;right:0;bottom:6%;display:flex;flex-direction:column;align-items:center;gap:8px;opacity:0;transition:opacity .8s;pointer-events:none;padding:0 16px}.sy-lui.on{opacity:1;pointer-events:auto}
  .sy-lclk{position:absolute;left:0;right:0;top:7%;text-align:center;text-shadow:0 2px 10px rgba(0,0,0,.8)}.sy-lclk .sy-clock{font-size:46px;opacity:.92}.sy-lclk .sy-dim{color:#fff1d2}
  .sy-tap{position:absolute;bottom:2%;left:0;right:0;text-align:center;font-size:11.5px;color:rgba(255,240,210,.35);margin:0;letter-spacing:.2em}
  .sy-open{font:22px "Noto Serif TC",serif;letter-spacing:.5em;color:#efe6cf;animation:syIn 1.2s ease}
  .sy-sub{position:absolute;left:16px;right:16px;top:22%;z-index:3;text-align:center;font:15px/1.8 "Noto Serif TC",serif;color:#fff6e0;opacity:0;margin:0;padding:8px 14px;background:rgba(0,0,0,.55);border-radius:4px;pointer-events:none}.sy-sub.show{animation:syLine 9s ease forwards}
  .sy-sp{display:flex;align-items:center;justify-content:center;gap:6px;font-size:12px;color:#f4c96b;margin-bottom:2px}.sy-sp img,.sy-sp .dl-emo{width:30px!important;height:30px!important;border-radius:50%;font-size:16px}
  body.calm-lock #modal{z-index:9800!important}
  .sy-log{display:grid;grid-template-columns:auto 1fr auto auto auto;gap:8px;align-items:center;padding:7px 8px;border:1px solid rgba(244,201,107,.12);font-size:13.5px}.sy-log span:first-child{color:#c3ae85;font-variant-numeric:tabular-nums}.sy-log b{color:#fff6e0;font-weight:600}
  .sy-log button{border:0;background:none;font-size:15px;padding:0 2px}
  .sy-imp{border:1px solid var(--cy);background:rgba(244,201,107,.08);padding:10px 12px;display:flex;flex-direction:column;gap:4px}.sy-imp b{color:var(--cy)}.sy-imp small{color:#cdbf9e;font-size:12.5px}
  .sy-rings{display:inline-flex;gap:3px;margin-left:8px;vertical-align:middle}.sy-rings i{width:9px;height:9px;border-radius:50%;border:2px solid var(--c);box-shadow:0 0 6px var(--c)}
  .sy-hunt{color:#9fe0a8!important;opacity:1!important}
  .sy-who{display:flex;flex-direction:column;align-items:center;gap:4px}.sy-who small{color:#d9c79a;font-size:12.5px}.sy-who.sm{flex-direction:row;gap:10px;align-items:center;justify-content:flex-start;padding-bottom:6px;border-bottom:1px dashed rgba(244,201,107,.18)}.sy-who.sm small{font-size:13px;line-height:1.5}
  .sy-who .dl-pic,.sy-who img{border-radius:50%;box-shadow:0 0 14px rgba(244,201,107,.4)}
  .sy-ph{font-family:"Noto Serif TC",serif}.sy-big{font-family:"Noto Serif TC",serif}.sy-type{font-family:"Noto Serif TC",serif}
  body.calm-lock .pq-modal .vg-card{background:linear-gradient(180deg,#281e50,#0e0a20)!important;color:#efe6cf!important;border:1px solid rgba(244,201,107,.4)!important;box-shadow:0 0 30px rgba(244,201,107,.25)!important;border-radius:0!important}
  body.calm-lock .pq-modal .vg-title::before{content:"【大師考核】";color:#f4c96b}
  `;
  document.head.appendChild(st);
})();

/* 📌 今日頁打卡時畫面不要跳：勾選打卡項目後，清單重畫的那一秒內把捲動位置固定住 */
(function () {
  let lock = null;
  function hold() {
    const y = window.scrollY, until = Date.now() + 1200; lock = { y, until };
    const keep = () => { if (!lock || Date.now() > lock.until) { lock = null; return; } if (Math.abs(window.scrollY - lock.y) > 2) window.scrollTo(0, lock.y); requestAnimationFrame(keep); };
    requestAnimationFrame(keep);
  }
  const inCheckin = t => t && t.closest && t.closest("#morning-list, #today-life, #today-checkin, #tw-today, .morning-item, .pj-steps");
  document.addEventListener("pointerdown", e => { if (inCheckin(e.target) && e.target.closest("input, label, button")) hold(); }, true);
  document.addEventListener("change", e => { if (inCheckin(e.target)) hold(); }, true);
  /* 使用者自己滑動就放開，不跟他搶 */
  ["wheel", "touchmove"].forEach(ev => window.addEventListener(ev, () => { lock = null; }, { passive: true }));
})();

/* 🔄 網站有新版本時提醒更新：每 5 分鐘（和切回網站時）抓一次最新的 index.html，比對各檔案的版本號 */
(function () {
  const mine = () => [...document.querySelectorAll("script[src]")].map(s => s.getAttribute("src")).filter(s => /\?v=/.test(s)).sort().join("|");
  const cur = mine(); let shown = false;
  async function check() {
    if (shown || document.hidden) return;
    try {
      const r = await fetch("index.html?_=" + Date.now(), { cache: "no-store" }); if (!r.ok) return;
      const html = await r.text(), latest = [...html.matchAll(/<script src="([^"]+\?v=[^"]+)"/g)].map(m => m[1]).sort().join("|");
      if (latest && cur && latest !== cur) show();
    } catch (_) {}
  }
  function show() {
    shown = true; const b = document.createElement("div"); b.id = "upd-bar";
    b.innerHTML = `🔄 有新版 <button type="button">更新</button>`;
    b.querySelector("button").onclick = () => { location.href = location.pathname + "?r=" + Date.now() + location.hash; };
    document.body.appendChild(b);
    const st = document.createElement("style");
    st.textContent = `#upd-bar{position:fixed;right:12px;bottom:84px;z-index:20000;font-size:13px!important;padding:6px 8px 6px 12px!important;background:#1d1640;color:#fff3d6;padding:8px 10px 8px 14px;border-radius:24px;box-shadow:0 6px 20px rgba(0,0,0,.35);font-size:14px;display:flex;gap:10px;align-items:center}#upd-bar button{border:0;border-radius:16px;background:#f4c96b;color:#1d1405;font-weight:700;padding:6px 12px;cursor:pointer}`;
    document.head.appendChild(st);
  }
  setTimeout(check, 8000); setInterval(check, 5 * 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
})();

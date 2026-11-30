/* 📈 推甄進度（專注 → 📈 進度）：每個科目還剩幾項、完成幾 %
   資料在 study_items；只勾完成，不會自動新增任務
   預計日期只是參考，隨時可以改；「照計畫」= 預計日期已經到了的項目 */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = m => (typeof showToast === "function" ? showToast(m) : console.log(m));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const todayStr = () => (typeof getToday === "function" ? getToday() : new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10));
  const md = d => d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "";
  const ORDER = ["計概", "計概刷題", "MIS", "資料庫", "網路", "AI", "資訊安全", "大補帖", "衝刺"];
  const P = { items: null, err: null, edit: false, open: {}, hideDone: true };
  try { Object.assign(P.open, JSON.parse(localStorage.getItem("progOpen") || "{}")); P.hideDone = localStorage.getItem("progHideDone") !== "0"; } catch (_) {}
  const saveUi = () => { try { localStorage.setItem("progOpen", JSON.stringify(P.open)); localStorage.setItem("progHideDone", P.hideDone ? "1" : "0"); } catch (_) {} };

  function ensurePage() {
    let page = document.querySelector('.page[data-page="progress"]');
    if (!page) { const c = document.querySelector("#app-section > .container"); if (!c) return null;
      page = document.createElement("div"); page.className = "page"; page.dataset.page = "progress";
      page.innerHTML = `<div id="pg-root"><section class="card"><p class="small-note">載入中…</p></section></div>`; c.appendChild(page); }
    if (typeof PAGES !== "undefined" && Array.isArray(PAGES) && !PAGES.includes("progress")) PAGES.push("progress");
    return page;
  }
  async function load() {
    if (!hasDb()) return; ensurePage();
    const { data, error } = await db.from("study_items").select("id, subject, title, plan_date, done, done_at, sort").order("sort").limit(2000);
    if (error) { P.err = error.message; return render(); }
    P.items = data || []; P.err = null; render();
    try { if (window.PopQuiz && window.PopQuiz.weakSummary) { P.weak = await window.PopQuiz.weakSummary(); render(); } } catch (_) {}
  }
  const subjects = () => { const s = [...new Set(P.items.map(i => i.subject))]; return s.sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99)); };
  const bar = (pct, plan) => `<div class="pg-bar"><i style="width:${pct}%"></i>${plan != null ? `<u style="left:${plan}%" title="照計畫應完成 ${plan}%"></u>` : ""}</div>`;
  const pc = (a, b) => (b ? Math.round(a / b * 100) : 0);

  function render() {
    const page = ensurePage(); if (!page) return; const root = page.querySelector("#pg-root");
    if (P.err) { root.innerHTML = `<section class="card"><h2>📈 推甄進度</h2><p class="small-note">讀不到資料：${esc(P.err)}</p></section>`; return; }
    if (!P.items) return;
    const t = todayStr(), all = P.items, done = all.filter(i => i.done).length, due = all.filter(i => i.plan_date && i.plan_date <= t).length;
    const late = all.filter(i => !i.done && i.plan_date && i.plan_date < t);
    const head = `<section class="card"><div class="pg-top"><h2 style="margin:0">📈 推甄進度</h2>
        <div><button type="button" class="chip ${P.hideDone ? "active" : ""}" data-pg="hide">隱藏已完成</button> <button type="button" class="chip ${P.edit ? "active" : ""}" data-pg="edit">✏️ 編輯</button></div></div>
      <div class="pg-big"><b>${pc(done, all.length)}%</b><span>全部完成 ${done}/${all.length}，還剩 ${all.length - done} 項</span></div>
      ${bar(pc(done, all.length), all.length ? pc(due, all.length) : null)}
      <p class="small-note" style="margin:6px 0 0">${due ? `照預計日期，今天應該完成 ${pc(due, all.length)}%（${due} 項）。` : ""}${late.length ? `有 ${late.length} 項過了預計日期還沒勾，日期都可以在編輯裡改。` : due ? "目前沒有落後 👍" : ""}　細線＝照計畫的位置。</p></section>`;
    const body = subjects().map(s => {
      const its = all.filter(i => i.subject === s).sort((a, b) => a.sort - b.sort), d = its.filter(i => i.done).length, du = its.filter(i => i.plan_date && i.plan_date <= t).length;
      const open = P.open[s] !== false, show = its.filter(i => P.edit || !P.hideDone || !i.done);
      const rows = show.map(i => P.edit
        ? `<div class="pg-it"><input class="pg-in" data-pgf="title" data-id="${i.id}" value="${esc(i.title)}"><input type="date" class="pg-dt" data-pgf="plan_date" data-id="${i.id}" value="${i.plan_date || ""}"><button type="button" class="pg-del" data-pg="del" data-id="${i.id}" title="刪除">🗑</button></div>`
        : `<label class="pg-it ${i.done ? "on" : ""} ${!i.done && i.plan_date && i.plan_date < t ? "late" : ""}"><input type="checkbox" data-pg="done" data-id="${i.id}" ${i.done ? "checked" : ""}><span>${esc(i.title)}</span><small>${i.done && i.done_at ? "✓ " + md(new Date(new Date(i.done_at).getTime() + 2 * 3600e3).toISOString().slice(0, 10)) : i.plan_date ? "預計 " + md(i.plan_date) : ""}</small></label>`).join("");
      return `<section class="card pg-sub"><div class="pg-sh" data-pg="fold" data-s="${esc(s)}"><b>${open ? "▾" : "▸"} ${esc(s)}</b>${(() => { const k = s.replace(/刷題$/, ""), n = (P.weak && P.weak.by[k]) || 0; return n && !/刷題$/.test(s) ? `<button type="button" class="pg-weak" data-pqweak="${esc(k)}" title="刷這科的弱點題">🔥 ${n}</button>` : ""; })()}<span>${d}/${its.length}・<b>${pc(d, its.length)}%</b>・剩 ${its.length - d}</span></div>
        ${bar(pc(d, its.length), du ? pc(du, its.length) : null)}
        ${open ? `<div class="pg-list">${rows || `<p class="small-note">這科都完成了 🎉</p>`}
          ${P.edit ? `<div class="pg-it"><input class="pg-in" placeholder="＋ 新增一項（例如 CH7 網路概論）" data-pgnew="${esc(s)}"><input type="date" class="pg-dt" data-pgnewd="${esc(s)}"><button type="button" class="btn btn-small" data-pg="add" data-s="${esc(s)}">加入</button></div>` : ""}</div>` : ""}</section>`;
    }).join("");
    const addSub = P.edit ? `<section class="card"><div class="pg-it"><input class="pg-in" id="pg-newsub" placeholder="＋ 新增科目（例如 作業系統）"><button type="button" class="btn btn-small" data-pg="addsub">新增科目</button></div></section>` : "";
    root.innerHTML = head + body + addSub;
  }

  async function upd(id, patch) {
    const it = P.items.find(i => i.id === id); if (!it) return; const old = { ...it };
    Object.assign(it, patch); render();
    const { error } = await db.from("study_items").update(patch).eq("id", id);
    if (error) { Object.assign(it, old); render(); toast("儲存失敗：" + error.message); }
  }
  async function add(subject, title, plan_date) {
    const sort = Math.max(-1, ...P.items.filter(i => i.subject === subject).map(i => i.sort)) + 1;
    const { data, error } = await db.from("study_items").insert({ subject, title, plan_date: plan_date || null, sort }).select("id, subject, title, plan_date, done, done_at, sort").single();
    if (error) return toast("新增失敗：" + error.message);
    P.items.push(data); P.open[subject] = true; render();
  }

  document.addEventListener("click", async e => {
    if (e.target.closest("[data-pqweak]")) return;
    const b = e.target.closest("[data-pg]"); if (!b || !P.items) return; const a = b.dataset.pg, id = Number(b.dataset.id);
    if (a === "done") { const on = b.checked; await upd(id, { done: on, done_at: on ? new Date().toISOString() : null }); if (on) askImport(P.items.find(i => i.id === id)); return; }
    if (a === "fold") { const s = b.dataset.s; P.open[s] = P.open[s] === false; saveUi(); return render(); }
    if (a === "hide") { P.hideDone = !P.hideDone; saveUi(); return render(); }
    if (a === "edit") { P.edit = !P.edit; return render(); }
    if (a === "del") { const it = P.items.find(i => i.id === id); if (!it || b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "確定？"; return; }
      const { error } = await db.from("study_items").delete().eq("id", id); if (error) return toast("刪除失敗：" + error.message);
      P.items = P.items.filter(i => i.id !== id); return render(); }
    if (a === "add") { const s = b.dataset.s, inp = document.querySelector(`[data-pgnew="${CSS.escape(s)}"]`), dt = document.querySelector(`[data-pgnewd="${CSS.escape(s)}"]`);
      const v = inp && inp.value.trim(); if (!v) return toast("先寫要新增什麼"); return add(s, v, dt && dt.value); }
    if (a === "addsub") { const inp = document.getElementById("pg-newsub"), v = inp && inp.value.trim(); if (!v) return toast("先寫科目名稱");
      if (P.items.some(i => i.subject === v)) return toast("已經有這個科目了"); return add(v, "第一項（改成你要的內容）", null); }
  });
  document.addEventListener("change", e => {
    const f = e.target.closest("[data-pgf]"); if (!f || !P.items) return; const id = Number(f.dataset.id), k = f.dataset.pgf;
    const v = k === "plan_date" ? (f.value || null) : f.value.trim(); if (k === "title" && !v) return render();
    upd(id, { [k]: v });
  });


  /* 讀完一章：問要不要現在把講義導入複習（導入後隨時抽考就會考到，當天就進遺忘曲線） */
  function askImport(it) {
    if (!it || !window.KB || !window.KB.importFor || /刷題|衝刺|錯題|作業|考試|考卷/.test(it.subject + it.title)) return;
    document.querySelector(".pg-ask")?.remove();
    const m = document.createElement("div"); m.className = "vg-modal pg-ask";
    m.innerHTML = `<div class="vg-card"><div class="vg-title">📥 要不要現在導入這章的講義？</div><p class="tr-note">讀完「${esc(it.subject)} ${esc(it.title)}」了。現在把講義或筆記導入「🧠 複習」，今天開始抽考就會考到，照遺忘曲線複習。</p>
      <div class="tr-row"><button type="button" class="btn btn-primary" data-pgimp="1">📥 現在導入</button><button type="button" class="btn" data-pgimp="0">之後再說</button></div></div>`;
    m.addEventListener("click", e => { const b = e.target.closest("[data-pgimp]"); if (e.target === m || b) { m.remove(); if (b && b.dataset.pgimp === "1") window.KB.importFor(it.subject.replace(/刷題$/, ""), `${it.subject} ${it.title}`); } });
    document.body.appendChild(m);
  }

  /* ---------- 今日頁「📈 今天的推甄項目」＋ 跟任務雙向同步 ---------- */
  const T = { items: [], tasks: [] };
  const dayOfTs = ts => ts ? new Date(new Date(ts).getTime() + 2 * 3600e3).toISOString().slice(0, 10) : "";
  /* 任務 → 推甄項目：有 study_item_id 就用它，沒有就看任務標題有沒有包含項目名稱（取最長的） */
  function matchItem(task, items) {
    if (task.study_item_id) return items.find(i => i.id === task.study_item_id) || null;
    const tt = String(task.title || "");
    return items.filter(i => i.title.length >= 4 && tt.includes(i.title)).sort((a, b) => b.title.length - a.title.length)[0] || null;
  }
  function matchTask(item, tasks) {
    return tasks.find(t => t.study_item_id === item.id) || tasks.find(t => !t.study_item_id && matchItem(t, [item]));
  }
  async function loadToday() {
    if (!hasDb()) return; const t = todayStr();
    const [a, b] = await Promise.all([
      db.from("study_items").select("id, subject, title, plan_date, done, done_at, sort").lte("plan_date", t).order("plan_date").limit(500),
      db.from("tasks").select("id, title, completed, task_date, study_item_id").eq("task_date", t).limit(200)]);
    if (a.error) return;
    T.items = (a.data || []).filter(i => !i.done || dayOfTs(i.done_at) === t);
    T.tasks = b.error ? [] : (b.data || []);
    renderToday();
  }
  function renderToday() {
    const tp = document.querySelector('.page[data-page="today"]'); if (!tp) return;
    let box = document.getElementById("pg-today");
    if (!T.items.length) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement("section"); box.className = "card"; box.id = "pg-today";
      const ref = document.getElementById("tasks-card"); ref && ref.parentElement === tp ? ref.before(box) : tp.appendChild(box); }
    const t = todayStr(), done = T.items.filter(i => i.done).length;
    box.innerHTML = `<h2>📈 今天的推甄項目 <small style="font-size:13px;opacity:.7">${done}/${T.items.length}</small></h2>
      <p class="small-note" style="margin:0 0 4px">預計到今天的項目。勾一次，推甄進度和同名的今日任務會一起完成。</p>
      ${T.items.map(i => { const tk = matchTask(i, T.tasks); return `<label class="pg-it ${i.done ? "on" : ""} ${!i.done && i.plan_date < t ? "late" : ""}"><input type="checkbox" data-pgt="${i.id}" ${i.done ? "checked" : ""}>
        <span><b style="font-weight:600;opacity:.7;font-size:12px">${esc(i.subject)}</b> ${esc(i.title)}</span><small>${tk ? "🔗 任務" : i.plan_date < t ? "預計 " + md(i.plan_date) : "今天"}</small></label>`; }).join("")}
      <p style="margin:6px 0 0"><button type="button" class="chip" data-pgt-go="1">看全部進度 →</button></p>`;
  }
  async function setItem(id, on) {
    const patch = { done: on, done_at: on ? new Date().toISOString() : null };
    const { error } = await db.from("study_items").update(patch).eq("id", id);
    if (error) { toast("推甄進度儲存失敗：" + error.message); return false; }
    [T.items, P.items || []].forEach(arr => { const it = arr.find(x => x.id === id); if (it) Object.assign(it, patch); });
    return true;
  }
  /* 勾／取消一個推甄項目，同名的今日任務一起同步（今日卡、一鍵收尾共用） */
  async function syncItem(id, on) {
    if (!T.items.length || !T.items.some(i => i.id === id)) await loadToday();
    const it = T.items.find(i => i.id === id);
    if (!(await setItem(id, on))) return false;
    const tk = it && matchTask(it, T.tasks);
    if (tk && !!tk.completed !== on && window.__pgToggle) { tk.completed = on; await window.__pgToggle(tk.id, on); }
    renderToday(); if (P.items) render();
    toast(on ? `📈 ${it ? it.title : ""} 完成${tk ? "，任務也一起勾了" : ""}` : "已取消完成");
    return true;
  }
  document.addEventListener("change", async e => {
    const c = e.target.closest("[data-pgt]"); if (!c) return;
    const on = c.checked; c.disabled = true;
    if (!(await syncItem(Number(c.dataset.pgt), on))) c.checked = !on;
    else if (on) askImport(T.items.find(i => i.id === Number(c.dataset.pgt)));
    c.disabled = false;
  });
  document.addEventListener("click", e => { if (e.target.closest("[data-pgt-go]") && typeof showPage === "function") showPage("progress"); });

  /* 在任務清單勾任務 → 對應的推甄項目也跟著勾 */
  function hookToggle(n) {
    if (typeof window.toggleTask !== "function") { if (n < 30) setTimeout(() => hookToggle(n + 1), 500); return; }
    if (window.toggleTask.__pg) return;
    const base = window.toggleTask;
    window.__pgToggle = (id, on) => base(id, on);
    const wrapped = async function (taskId, completed, checkbox) {
      const r = await base.apply(this, arguments);
      try {
        const { data: tk } = await db.from("tasks").select("id, title, completed, study_item_id").eq("id", Number(taskId)).maybeSingle();
        if (tk && tk.completed === !!completed) {
          const { data: items } = await db.from("study_items").select("id, subject, title, plan_date, done, done_at, sort").limit(2000);
          const it = matchItem(tk, items || []);
          if (it && it.done !== !!completed) { await setItem(it.id, !!completed); toast(`📈 推甄進度「${it.title}」也${completed ? "勾了" : "取消了"}`); }
        }
      } catch (_) {}
      loadToday(); if (P.items) load();
      return r;
    };
    wrapped.__pg = true; window.toggleTask = wrapped;
  }
  hookToggle(0);

  const st = document.createElement("style");
  st.textContent = `
    .pg-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .pg-big { margin: 10px 0 6px; display: flex; align-items: baseline; gap: 10px; } .pg-big b { font-size: 30px; } .pg-big span { font-size: 13px; opacity: .75; }
    .pg-bar { position: relative; height: 10px; border-radius: 6px; background: rgba(127,127,127,.18); overflow: visible; }
    .pg-bar i { display: block; height: 100%; border-radius: 6px; background: linear-gradient(90deg, #7c5cff, #3fb950); }
    .pg-bar u { position: absolute; top: -3px; width: 2px; height: 16px; background: currentColor; opacity: .55; }
    .pg-sh { display: flex; justify-content: space-between; align-items: center; cursor: pointer; margin-bottom: 8px; gap: 8px; } .pg-sh span { font-size: 13px; opacity: .85; }
    .pg-list { margin-top: 8px; }
    .pg-it { display: flex; align-items: center; gap: 8px; padding: 7px 2px; border-top: 1px solid rgba(127,127,127,.13); font-size: 14px; }
    .pg-it span { flex: 1; } .pg-it small { font-size: 11.5px; opacity: .6; white-space: nowrap; }
    .pg-it.on span { text-decoration: line-through; opacity: .5; } .pg-it.late small { color: #f0883e; opacity: 1; }
    .pg-it input[type=checkbox] { width: 18px; height: 18px; flex: none; }
    .pg-in { flex: 1; min-width: 0; padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(127,127,127,.3); background: transparent; color: inherit; font: inherit; }
    .pg-dt { width: 140px; padding: 5px; border-radius: 8px; border: 1px solid rgba(127,127,127,.3); background: transparent; color: inherit; }
    .pg-weak { border: 0; background: rgba(248,81,73,.15); color: #f85149; border-radius: 999px; padding: 1px 8px; font-size: 12px; cursor: pointer; margin-left: 6px; }
    .pg-del { border: 0; background: transparent; cursor: pointer; font-size: 13px; color: inherit; }`;
  document.head.appendChild(st);
  if (typeof window.applyPage === "function") { const base = window.applyPage; window.applyPage = function (name) { const r = base.apply(this, arguments); if (name === "progress") setTimeout(load, 0); if (name === "today") setTimeout(loadToday, 0); return r; }; }
  (function boot(n) { if (!hasDb()) { if (n < 60) setTimeout(() => boot(n + 1), 1000); return; } ensurePage(); loadToday(); })(0);
  window.StudyProgress = { askImport, load, loadToday, syncItem, todayItems: async () => { await loadToday(); return T.items; }, dueFor: async day => { const { data } = await db.from("study_items").select("id, subject, title, plan_date").eq("done", false).lte("plan_date", day).order("plan_date").order("sort").limit(60); return data || []; } };
})();

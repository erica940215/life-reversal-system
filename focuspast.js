/* ⏱️ 前兩天的專注紀錄：在「今天的專注紀錄」下面多一區，可以切「昨天／前天」，每筆都能 ✏️ 改或 🗑️ 刪，也能補記到那天
   沿用 script.js 的 openFocusEditor／deleteFocusSession（它們會從 window.__focusPast 找這兩天的紀錄）
   改少收回、改多或補記補給 EXP／金幣（sync_focus_reward） */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const addDay = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const fmt = s => { const m = Math.round((s || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分` : `${m} 分`; };
  const tm = iso => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
  const F = { back: 1, rows: [] };
  window.__focusPast = [];

  async function render() {
    if (!hasDb() || typeof getToday !== "function") return;
    const log = document.getElementById("focus-log"); if (!log) return;
    let box = document.getElementById("focus-past");
    if (!box) { box = document.createElement("div"); box.id = "focus-past"; log.after(box); }
    const day = addDay(getToday(), -F.back);
    const { data, error } = await db.from("focus_sessions").select("*").eq("user_id", currentUser.id).eq("session_date", day).order("started_at");
    if (error) { box.innerHTML = ""; return; }
    F.rows = data || []; window.__focusPast = F.rows;
    const total = F.rows.reduce((a, r) => a + (r.duration_seconds || 0), 0);
    box.innerHTML = `<div class="fp-head"><b>📅 前兩天的紀錄</b><div>${[1, 2].map(n => `<button type="button" class="chip ${F.back === n ? "active" : ""}" data-fp="${n}">${n === 1 ? "昨天" : "前天"} ${md(addDay(getToday(), -n))}</button>`).join(" ")}</div></div>
      <p class="small-note" style="margin:4px 0">${md(day)} 共 ${fmt(total)}・${F.rows.length} 筆。可以改時間、分鐘數，或補記忘了開計時器的那段。改少收回獎勵，改多或補記會補給。</p>
      ${F.rows.length ? `<table class="fp-table"><tbody>${F.rows.map(r => `<tr><td>${tm(r.started_at)}</td><td>${esc(r.subject)}${r.note ? `<div class="small-note">📝 ${esc(r.note)}</div>` : ""}</td><td class="num">${fmt(r.duration_seconds)}</td>
        <td class="num nowrap"><button class="icon-btn" title="修改這筆" onclick="openFocusEditor(${Number(r.id)})">✏️</button><button class="icon-btn" title="刪除這筆" onclick="deleteFocusSession(${Number(r.id)})">🗑️</button></td></tr>`).join("")}</tbody></table>` : `<p class="small-note">這天沒有專注紀錄。</p>`}
      <button type="button" class="btn btn-small" data-fp-add="${day}">＋ 補記到 ${md(day)}</button>`;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-fp]"); if (b) { F.back = Number(b.dataset.fp); return render(); }
    const a = e.target.closest("[data-fp-add]");
    if (a && typeof openFocusEditor === "function") { openFocusEditor(null); setTimeout(() => { const d = document.getElementById("fe-date"); if (d) d.value = a.dataset.fpAdd; }, 50); }
  });
  /* 今天的紀錄每次重新載入（含改完、刪完）就順便更新這一區 */
  (function hook(n) {
    if (typeof window.loadFocus !== "function") { if (n < 40) setTimeout(() => hook(n + 1), 500); return; }
    if (window.loadFocus.__fp) return;
    const base = window.loadFocus;
    window.loadFocus = async function () { const r = await base.apply(this, arguments); try { await render(); } catch (_) {} return r; };
    window.loadFocus.__fp = true;
    render();
  })(0);
  const st = document.createElement("style");
  st.textContent = `#focus-past { margin-top: 14px; padding-top: 10px; border-top: 1px dashed rgba(127,127,127,.3); }
    .fp-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; } .fp-table { width: 100%; border-collapse: collapse; font-size: 13.5px; margin: 4px 0 8px; } .fp-table td { padding: 5px 4px; border-top: 1px solid rgba(127,127,127,.13); }
    .fp-inl { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 8px 0; padding: 8px 10px; border-radius: 10px; background: rgba(127,127,127,.12); font-size: 13.5px; } .fp-inl span { flex: 1; min-width: 160px; }`;
  document.head.appendChild(st);
})();

/* ✅ 每次專注結束，再問一次時間對不對（可以直接改）；改完／刪除前幾天的紀錄後，斗羅魂力也跟著重算 */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tm = iso => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
  const douluo = () => { try { if (window.Douluo && window.Douluo.isOn && window.Douluo.isOn()) window.Douluo.load(true); } catch (_) {} };
  function ask(s) {
    const busy = () => document.querySelector(".dl-bg, .vg-modal, .modal-backdrop, .modal.open");
    /* 斗羅的「修煉結束」開著：直接把時間確認放進那個畫面，不另外跳視窗 */
    const merge = () => { const box = [...document.querySelectorAll(".dl-bg .dl-box")].find(x => /修煉結束/.test((x.querySelector(".dl-head b") || {}).textContent || "")); if (!box || box.querySelector(".fp-inl")) return !!box;
      const min = Math.round(s.duration_seconds / 60), row = document.createElement("div"); row.className = "fp-inl";
      row.innerHTML = `<span>⏱️ ${tm(s.started_at)} 起・${min} 分鐘，時間對嗎？</span><button type="button" class="btn btn-small" data-fpi="ok">對</button><button type="button" class="btn btn-small" data-fpi="edit">修改</button>`;
      row.addEventListener("click", e => { const b = e.target.closest("[data-fpi]"); if (!b) return; if (b.dataset.fpi === "edit" && typeof openFocusEditor === "function") { document.querySelectorAll(".dl-bg").forEach(x => x.remove()); openFocusEditor(Number(s.id)); } else row.innerHTML = "<span>✅ 時間確認了</span>"; });
      const r = box.querySelector(".dl-row"); r ? r.before(row) : box.appendChild(row); return true; };
    const dlOn = () => { try { return window.Douluo && window.Douluo.isOn && window.Douluo.isOn(); } catch (_) { return false; } };
    let n = 0; const wait = () => { if (merge()) return; if ((busy() || (dlOn() && n < 6)) && n++ < 600) return setTimeout(wait, 1000); show(); }; setTimeout(wait, 1500);
    function show() {
      const m = document.createElement("div"); m.className = "vg-modal fp-ask"; const min = Math.round(s.duration_seconds / 60);
      m.innerHTML = `<div class="vg-card"><div class="vg-title">⏱️ 這次的時間對嗎？</div>
        <p style="text-align:center;font-size:15px;margin:8px 0">${esc(s.subject)}・<b>${min} 分鐘</b><br><small class="small-note">${tm(s.started_at)}～${tm(s.ended_at || new Date(new Date(s.started_at).getTime() + s.duration_seconds * 1000).toISOString())}</small></p>
        <p class="small-note" style="text-align:center">中間有離開、忘了按暫停、或忘了按結束，都可以改。</p>
        <div class="tr-row" style="justify-content:center"><button type="button" class="btn btn-primary" data-fpa="ok">✅ 正確</button><button type="button" class="btn" data-fpa="edit">✏️ 修改時間</button></div></div>`;
      m.addEventListener("click", e => { const b = e.target.closest("[data-fpa]"); if (!b && e.target !== m) return; m.remove(); if (b && b.dataset.fpa === "edit" && typeof openFocusEditor === "function") openFocusEditor(Number(s.id)); });
      document.body.appendChild(m);
    }
  }
  (function hook(k) {
    if (typeof window.finishFocus !== "function" || typeof window.saveFocusEditor !== "function") { if (k < 40) setTimeout(() => hook(k + 1), 500); return; }
    if (window.finishFocus.__fpa) return;
    const f0 = window.finishFocus;
    const wf = async function () {
      const before = new Set((typeof focusSessions !== "undefined" ? focusSessions : []).map(r => r.id));
      const r = await f0.apply(this, arguments);
      try { const s = (focusSessions || []).filter(x => !before.has(x.id)).sort((a, b) => b.id - a.id)[0]; if (s) ask(s); } catch (_) {}
      return r;
    };
    Object.keys(f0).forEach(x => { wf[x] = f0[x]; }); wf.__fpa = true; window.finishFocus = wf;
    const sv = window.saveFocusEditor;
    window.saveFocusEditor = async function () { const r = await sv.apply(this, arguments); if (r !== false) douluo(); return r; };
    const dl = window.deleteFocusSession;
    window.deleteFocusSession = async function () { const r = await dl.apply(this, arguments); douluo(); return r; };
  })(0);
})();

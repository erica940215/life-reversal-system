/* 🔤 英文術語總表（專注 → 🔤 術語）：複習系統裡所有「英→中」專有名詞集中一頁
   可以依科目篩選、只看不熟的、遮住中文自己考；資料來自 kb_cards（data.lang = "vocab"），不新增資料表 */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const T = { rows: null, err: null, subj: "全部", weakOnly: false, hide: false, q: "", open: {} };
  try { Object.assign(T, JSON.parse(localStorage.getItem("termsUi") || "{}"), { rows: null, open: {} }); } catch (_) {}
  const saveUi = () => { try { localStorage.setItem("termsUi", JSON.stringify({ subj: T.subj, weakOnly: T.weakOnly, hide: T.hide })); } catch (_) {} };

  function ensurePage() {
    let page = document.querySelector('.page[data-page="terms"]');
    if (!page) { const c = document.querySelector("#app-section > .container"); if (!c) return null;
      page = document.createElement("div"); page.className = "page"; page.dataset.page = "terms"; page.innerHTML = `<div id="tm-root"><section class="card"><p class="tr-note">載入中…</p></section></div>`; c.appendChild(page); }
    if (typeof PAGES !== "undefined" && Array.isArray(PAGES) && !PAGES.includes("terms")) PAGES.push("terms");
    return page;
  }
  async function load() {
    if (!hasDb()) return; ensurePage();
    const [kc, ks] = await Promise.all([
      db.from("kb_cards").select("id, source_id, data, reps, lapses, due, suspended").eq("type", "flash").limit(5000),
      db.from("kb_sources").select("id, subject, title").limit(500)]);
    if (kc.error) { T.err = kc.error.message; return render(); }
    const src = {}; (ks.data || []).forEach(s => { src[s.id] = s; });
    const norm = window.PopQuiz && window.PopQuiz.normSubj ? window.PopQuiz.normSubj : (x => x);
    T.rows = (kc.data || []).filter(c => c.data && c.data.lang === "vocab" && !c.suspended).map(c => {
      const [zh, ...def] = String(c.data.a || "").split("\n");
      return { id: c.id, en: c.data.q, zh, def: def.join(" "), subj: norm((src[c.source_id] || {}).subject || ""), from: (src[c.source_id] || {}).title || "", reps: c.reps || 0, lapses: c.lapses || 0 };
    }).sort((a, b) => a.en.localeCompare(b.en));
    T.err = null; render();
  }
  /* 熟練度：沒考過 / 不熟（錯過且答對不到 2 次）/ 還在練 / 熟了 */
  const lv = r => r.reps === 0 ? ["⚪", "還沒考", 0] : r.lapses > 0 && r.reps < 3 ? ["🔴", "不熟", 1] : r.reps < 3 ? ["🟡", "還在練", 2] : ["🟢", "熟了", 3];
  function render() {
    const page = ensurePage(); if (!page) return; const root = page.querySelector("#tm-root");
    if (T.err) { root.innerHTML = `<section class="card"><h2>🔤 英文術語</h2><p class="tr-note">讀不到資料：${esc(T.err)}</p></section>`; return; }
    if (!T.rows) return;
    const subs = ["全部", ...new Set(T.rows.map(r => r.subj).filter(Boolean))];
    const q = T.q.trim().toLowerCase();
    const list = T.rows.filter(r => (T.subj === "全部" || r.subj === T.subj) && (!T.weakOnly || lv(r)[2] <= 1) && (!q || (r.en + r.zh).toLowerCase().includes(q)));
    const cnt = k => T.rows.filter(r => lv(r)[2] === k).length;
    root.innerHTML = `<section class="card"><h2>🔤 英文術語總表</h2>
      <p class="tr-note">複習系統裡所有「英→中」專有名詞都在這裡。共 ${T.rows.length} 個：🟢 熟了 ${cnt(3)}・🟡 還在練 ${cnt(2)}・🔴 不熟 ${cnt(1)}・⚪ 還沒考 ${cnt(0)}</p>
      ${T.rows.length ? `<div class="tr-row tm-f">${subs.map(s => `<button type="button" class="tr-chip sm ${T.subj === s ? "on" : ""}" data-tm="subj" data-v="${esc(s)}">${esc(s)}</button>`).join("")}</div>
      <div class="tr-row tm-f"><input type="search" id="tm-q" placeholder="搜尋英文或中文" value="${esc(T.q)}"><label><input type="checkbox" data-tm="weak" ${T.weakOnly ? "checked" : ""}> 只看不熟／還沒考</label><label><input type="checkbox" data-tm="hide" ${T.hide ? "checked" : ""}> 遮住中文（點一下看答案）</label></div>
      <div class="tm-list">${list.map(r => { const L = lv(r), show = !T.hide || T.open[r.id];
        return `<div class="tm-row" data-tm="flip" data-v="${r.id}"><span class="tm-l" title="${L[1]}">${L[0]}</span><b>${esc(r.en)}</b><span class="tm-zh">${show ? esc(r.zh) : "＿＿＿"}</span>${show && r.def ? `<small>${esc(r.def)}</small>` : ""}<em>${esc(r.subj)}</em></div>`; }).join("") || `<p class="tr-note">沒有符合的術語。</p>`}</div>`
      : `<p class="tr-note">還沒有英文術語。到「🧠 複習」→「＋ 導入資料」→ 複製 AI 提示詞，貼給 AI 聊天連同講義，它會把專有名詞整理成「詞彙：English = 中文」，貼回來就會出現在這裡。</p>`}</section>`;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-tm]"); if (!b || !T.rows) return; const a = b.dataset.tm;
    if (a === "subj") { T.subj = b.dataset.v; saveUi(); return render(); }
    if (a === "flip" && T.hide) { const id = Number(b.dataset.v); T.open[id] = !T.open[id]; return render(); }
  });
  document.addEventListener("change", e => {
    const b = e.target.closest("[data-tm]"); if (!b) return;
    if (b.dataset.tm === "weak") { T.weakOnly = b.checked; saveUi(); render(); }
    if (b.dataset.tm === "hide") { T.hide = b.checked; T.open = {}; saveUi(); render(); }
  });
  document.addEventListener("input", e => { if (e.target.id === "tm-q") { T.q = e.target.value; const pos = e.target.selectionStart; render(); const i = document.getElementById("tm-q"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } });
  const st = document.createElement("style");
  st.textContent = `
    .tm-f { flex-wrap: wrap; gap: 6px 12px; margin: 6px 0; font-size: 13px; align-items: center; } .tm-f input[type=search] { flex: 1; min-width: 140px; padding: 6px 9px; border-radius: 8px; border: 1px solid rgba(127,127,127,.35); background: transparent; color: inherit; }
    .tm-row { display: grid; grid-template-columns: 22px 1fr 1fr auto; gap: 2px 8px; align-items: baseline; padding: 7px 2px; border-top: 1px solid rgba(127,127,127,.13); cursor: pointer; }
    .tm-row b { font-size: 14.5px; } .tm-zh { font-size: 14px; } .tm-row small { grid-column: 2 / 5; font-size: 12px; opacity: .65; } .tm-row em { font-style: normal; font-size: 11px; opacity: .55; }`;
  document.head.appendChild(st);
  if (typeof window.applyPage === "function") { const base = window.applyPage; window.applyPage = function (name) { const r = base.apply(this, arguments); if (name === "terms") setTimeout(load, 0); return r; }; }
  (function boot(n) { if (!hasDb()) { if (n < 60) setTimeout(() => boot(n + 1), 1000); return; } ensurePage(); })(0);
  window.Terms = { load };
})();

/* 📊 數據：原本 5 個看數據的地方合成一個入口，上方 4 個分頁
   今天 → 原「🌿 生活 → 紀錄」（今日統計、等級、習慣、數據中心）
   本週 → 原「今日 → 📊 數據」7 天圖表＋右上角「📊 週回顧」
   讀書 → 原「⏱️ 專注 → 📊 儀表板」
   長期 → 同一份圖表看 30 天＋專注 DNA／人生博物館／收藏總表
   只搬入口，資料和原本的畫面都不動。要在 nav.js、mini.js、overview.js 之後載入 */
(function () {
  const TABS = [["today", "今天", "records"], ["week", "本週", "stats"], ["study", "讀書", "dash"], ["long", "長期", "stats"]];
  const HUB_PAGES = ["records", "stats", "dash"];
  let cur = "week", fromGo = false;
  try { cur = sessionStorage.getItem("dhTab") || "week"; } catch (_) {}

  const st = document.createElement("style");
  st.textContent = `
    .subnav button[data-sub="records"], .subnav button[data-sub="dash"] { display: none !important; }
    #ov-open { display: none !important; }
    .dh-tabs { display: flex; gap: 6px; margin: 0 0 12px; }
    .dh-tabs button { flex: 1; border: 1px solid rgba(127,127,127,.3); background: transparent; color: inherit; font: inherit; font-size: 14px; padding: 8px 4px; border-radius: 10px; cursor: pointer; }
    .dh-tabs button.on { background: #7c5cff; border-color: #7c5cff; color: #fff; font-weight: 600; }
    .dh-more { display: flex; gap: 6px; flex-wrap: wrap; margin: 0 0 12px; }
    .dh-more button { flex: 1 1 30%; }`;
  document.head.appendChild(st);

  /* 這三頁都屬於「今日」分組，子分頁只顯示一個「📊 數據」 */
  function markSubnav(name) {
    const page = document.querySelector(`.page[data-page="${name}"]`); if (!page) return;
    const b = page.querySelector(':scope > .subnav button[data-sub="stats"]'); if (b) b.classList.add("on");
  }

  function paint(name) {
    if (!HUB_PAGES.includes(name)) return;
    const page = document.querySelector(`.page[data-page="${name}"]`); if (!page) return;
    if (name === "records") cur = "today"; else if (name === "dash") cur = "study"; else if (!fromGo) cur = "week";
    fromGo = false;
    try { sessionStorage.setItem("dhTab", cur); } catch (_) {}
    let bar = page.querySelector(":scope > .dh-tabs");
    if (!bar) {
      bar = document.createElement("div"); bar.className = "dh-tabs";
      const sub = page.querySelector(":scope > .subnav"); sub ? sub.after(bar) : page.prepend(bar);
    }
    bar.innerHTML = TABS.map(([k, n]) => `<button type="button" data-dh="${k}" class="${k === cur ? "on" : ""}">${n}</button>`).join("");
    let more = page.querySelector(":scope > .dh-more");
    if (name === "stats") {
      if (!more) { more = document.createElement("div"); more.className = "dh-more"; bar.after(more); }
      more.innerHTML = cur === "week"
        ? `<button type="button" class="btn btn-small" data-dho="week">📅 週回顧（跟上週比）</button>`
        : `<button type="button" class="btn btn-small" data-dho="dna">🧬 專注 DNA</button><button type="button" class="btn btn-small" data-dho="museum">🏛️ 人生博物館</button><button type="button" class="btn btn-small" data-dho="coll">🏆 收藏總表</button>`;
    } else if (more) more.remove();
    markSubnav(name);
  }

  /* 本週＝7 天、長期＝30 天：借用原本圖表上的天數按鈕 */
  function setRange(n) {
    const tmp = document.createElement("button"); tmp.dataset.stRange = String(n); tmp.style.display = "none";
    document.body.appendChild(tmp); tmp.click(); tmp.remove();
  }

  function go(k) {
    cur = k; fromGo = true; try { sessionStorage.setItem("dhTab", k); } catch (_) {}
    const t = TABS.find(x => x[0] === k); if (!t || typeof showPage !== "function") return;
    const name = (typeof currentPageFromHash === "function" && currentPageFromHash()) || "";
    if (name === t[2]) paint(name); else showPage(t[2]);
    if (t[2] === "stats") setTimeout(() => setRange(k === "long" ? 30 : 7), 30);
  }

  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-dh]"); if (b) return go(b.dataset.dh);
    const o = e.target.closest && e.target.closest("[data-dho]"); if (!o) return;
    const O = window.OverviewGame; if (!O) return;
    if (o.dataset.dho === "week") return O.openWeek();
    O.state.tab = o.dataset.dho; O.open();
  });

  if (typeof window.applyPage === "function") {
    const base = window.applyPage;
    window.applyPage = function (name) { const r = base.apply(this, arguments); setTimeout(() => paint(name), 0); return r; };
  }
  window.DataHub = { go };
})();

/* 🧠 複習：今日課表、章節熟練度地圖、題型專練、講給唐三聽、考前倒數
   放在 🧠 複習頁最上面（kb.js 的 hubHtml 會呼叫 ReviewPlan.html()）
   用到：KB（kb.js）、PopQuiz.drill/counts/status（popquiz.js）、KBPlan（dash.js）、edge function kb 的 feynman */
(function () {
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const toast = m => (typeof showToast === "function" ? showToast(m) : console.log(m));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => (typeof getToday === "function" ? getToday() : new Date().toISOString().slice(0, 10));
  const EXAM_RE = /計概|計算機|MIS|管理資訊|資管|資訊管理/i;
  const SCHOOLS = ["中央", "東吳", "雲科", "彰師"];
  const R = { at: 0, busy: false, q: null, weak: null, cnt: null };

  /* 今天做過哪幾步（本機記，換日清掉） */
  const LS = () => "rvDone:" + today();
  const done = () => { try { return JSON.parse(localStorage.getItem(LS()) || "{}"); } catch (_) { return {}; } };
  const mark = k => { const d = done(); d[k] = 1; try { localStorage.setItem(LS(), JSON.stringify(d)); } catch (_) {} };

  async function load(force) {
    if (!hasDb() || R.busy || (!force && Date.now() - R.at < 60e3)) return;
    R.busy = true;
    try {
      const P = window.PopQuiz;
      const [q, w, c] = await Promise.all([
        P && P.status ? P.status().catch(() => null) : null,
        db.rpc("kb_weak_report", { p_days: 7 }).then(r => r.data || null, () => null),
        P && P.counts ? P.counts().catch(() => null) : null]);
      Object.assign(R, { q, weak: w, cnt: c, at: Date.now() });
    } finally { R.busy = false; }
    paint();
  }
  function paint() { const el = document.getElementById("rv-root"); if (el) el.innerHTML = inner(); }

  /* ---------- 今日課表 ---------- */
  function steps() {
    const K = window.KB, d = done(), c = R.cnt || { type: {}, sec: {} };
    const dueNew = K && K.dueN ? K.dueN() + K.newN() : 0;
    const wrongN = c.type.錯題 || 0, shortN = c.type.簡答 || 0;
    const weak = R.weak && R.weak.weak && R.weak.weak[0];
    const left = R.q ? Math.max(0, R.q.g - R.q.n) : 0;
    const S = [];
    S.push({ k: "due", ic: "🔁", t: "到期卡＋新卡", sub: dueNew ? `${dueNew} 張，照遺忘曲線排好的` : "今天沒有到期的卡", n: dueNew, ok: d.due || !dueNew });
    S.push({ k: "wrong", ic: "🔥", t: "昨天、今天答錯的題", sub: wrongN ? `${wrongN} 題，24 小時內再碰一次最記得住` : "沒有新的錯題", n: wrongN, ok: d.wrong || !wrongN });
    S.push({ k: "weak", ic: "🎯", t: weak ? `弱點章節：${weak.sec}` : "弱點章節", sub: weak ? `最近 7 天錯誤率最高，練 10 題` : "最近 7 天還看不出弱點", n: weak ? 10 : 0, ok: d.weak || !weak, sec: weak && weak.sec });
    S.push({ k: "short", ic: "✍️", t: "手寫／計算／程式題", sub: shortN ? "做 3 題，先在紙上寫再翻答案" : "題庫裡還沒有，下次導入就會有", n: shortN ? 3 : 0, ok: d.short || !shortN });
    S.push({ k: "feyn", ic: "🗣️", t: "講給唐三聽", sub: "挑 1 個觀念，用自己的話解釋", n: 1, ok: d.feyn || !(K && K.K && K.K.points.length) });
    S.push({ k: "quiz", ic: "📊", t: "抽考補到今天的目標", sub: R.q ? (left ? `今天 ${R.q.n}／${R.q.g} 題，還差 ${left} 題` : `今天 ${R.q.n}／${R.q.g} 題 ✅`) : "", n: Math.min(20, left), ok: d.quiz || !left });
    return S;
  }
  function run(k) {
    const S = steps(), s = S.find(x => x.k === k); if (!s) return;
    const then = () => { mark(k); R.at = 0; load(true); nextBar(k); };
    const P = window.PopQuiz, K = window.KB;
    if (k === "due") return K && K.review ? K.review(null, then) : null;
    if (k === "wrong") return P.drill({ type: "錯題", n: Math.min(15, s.n || 10), title: "🔥 錯題再碰一次", then });
    if (k === "weak") return P.drill({ sec: s.sec, n: 10, title: `🎯 ${s.sec}`, then });
    if (k === "short") return P.drill({ type: "簡答", n: 3, title: "✍️ 手寫／計算／程式", then });
    if (k === "feyn") return feynman(then);
    if (k === "quiz") return P.drill({ type: "考科", n: Math.max(5, s.n || 10), title: "📊 抽考補題數（計概＋MIS）", then });
  }
  /* 做完一步：底部出現「下一步」 */
  function nextBar(prev) {
    document.querySelector(".rv-next")?.remove();
    const nx = steps().find(x => !x.ok && x.k !== prev);
    const b = document.createElement("div"); b.className = "rv-next";
    b.innerHTML = nx ? `<span>✅ 這步完成！下一步：${nx.ic} ${esc(nx.t)}</span><button type="button" class="btn btn-primary btn-small" data-rvgo="${nx.k}">開始</button><button type="button" class="btn btn-small" data-rvx="1">等等</button>`
      : `<span>🎉 今天的複習課表全部完成！</span><button type="button" class="btn btn-small" data-rvx="1">好</button>`;
    document.body.appendChild(b); setTimeout(() => b.remove(), 60000);
  }

  /* ---------- 章節熟練度地圖 ---------- */
  const cardM = c => c.reps ? Math.min(1, Math.max(0.15, c.ivl / 14)) : 0;
  function mapHtml() {
    const K = window.KB && window.KB.K; if (!K || !K.points.length) return "";
    const by = {}; K.cards.forEach(c => { if (!c.suspended) (by[c.point_id] = by[c.point_id] || []).push(c); });
    const src = {}; K.sources.filter(s => EXAM_RE.test(s.subject)).forEach(s => { src[s.id] = s; });
    const groups = {};
    K.points.filter(p => src[p.source_id]).forEach(p => {
      const sec = p.section || p.title || "未分章", g = (groups[p.source_id] = groups[p.source_id] || {}), x = (g[sec] = g[sec] || { cards: [], pts: 0 });
      x.pts++; x.cards.push(...(by[p.id] || []));
    });
    const color = x => {
      const cs = x.cards, touched = cs.filter(c => c.reps), reps = cs.reduce((a, c) => a + (c.reps || 0), 0), lap = cs.reduce((a, c) => a + (c.lapses || 0), 0);
      if (!touched.length) return ["gray", "⚪", "還沒碰"];
      const m = cs.reduce((a, c) => a + cardM(c), 0) / cs.length, wr = reps ? lap / reps : 0;
      if (wr >= 0.35 || (m < 0.25 && touched.length / cs.length > 0.5)) return ["red", "🔴", "弱"];
      if (m >= 0.6 && wr < 0.15) return ["green", "🟢", "熟"];
      return ["yellow", "🟡", "模糊"];
    };
    const ids = Object.keys(groups); if (!ids.length) return "";
    const tally = { "⚪": 0, "🔴": 0, "🟡": 0, "🟢": 0 };
    const body = ids.map(id => `<div class="rv-mg"><small>${esc(src[id].title)}</small><div class="rv-chips">${Object.entries(groups[id]).map(([sec, x]) => {
      const [cl, ic, lb] = color(x); tally[ic]++;
      return `<button type="button" class="rv-sec ${cl}" data-rvsec="${esc(sec)}" title="${lb}・${x.pts} 個知識點・${x.cards.length} 張卡">${ic} ${esc(sec)}</button>`; }).join("")}</div></div>`).join("");
    return `<details class="rv-sub"><summary>🗺️ 章節熟練度地圖 <small>🟢 ${tally["🟢"]}・🟡 ${tally["🟡"]}・🔴 ${tally["🔴"]}・⚪ ${tally["⚪"]}</small></summary>
      <p class="tr-note">🟢 熟　🟡 模糊　🔴 弱　⚪ 還沒碰。點一章直接練那章 10 題。</p>${body}</details>`;
  }

  /* ---------- 題型專練 ---------- */
  function typeHtml() {
    const c = (R.cnt && R.cnt.type) || {};
    const T = [["手寫", "✍️ 手寫"], ["計算", "🧮 計算"], ["程式", "💻 程式"], ["英文", "🇬🇧 英文選擇"], ["詞彙", "🔤 專有名詞"], ["錯題", "🔥 近期錯題"]];
    return `<details class="rv-sub"><summary>🎛️ 題型專練</summary><div class="rv-chips">${T.map(([k, n]) =>
      `<button type="button" class="tr-chip sm" data-rvtype="${k}" ${c[k] ? "" : "disabled"}>${n}（${c[k] || 0}）</button>`).join("")}</div>
      <p class="tr-note">每次 10 題（題目不夠就全部）。手寫題先在紙上寫，中英文專有名詞都寫，再翻答案對照。</p></details>`;
  }

  /* ---------- 考前倒數 ---------- */
  function examHtml() {
    const KP = window.KBPlan, D = KP && KP.D; if (!D || !D.loaded) return "";
    const t = today(), dd = d => Math.round((new Date(d) - new Date(t)) / 864e5);
    const plans = (D.plans || []).filter(p => SCHOOLS.some(s => p.name.includes(s)) && dd(p.exam_date) >= 0).sort((a, b) => a.exam_date < b.exam_date ? -1 : 1);
    if (!plans.length) return `<div class="rv-exam"><span>🏫 還沒設定四間學校的考試日期</span><button type="button" class="btn btn-small" data-rvexam="1">設定</button></div>`;
    const first = plans[0], c = KP.planCalc(first);
    /* 今天該讀哪幾章：照順序拿接下來 perDay 個還沒學的知識點 */
    const K = window.KB && window.KB.K, srcIds = c.ids;
    const pts = K ? K.points.filter(p => srcIds.includes(p.source_id) && !p.learned_at) : [];
    const secs = [...new Set(pts.slice(0, Math.max(0, c.perDay - c.todayN)).map(p => p.section || p.title))];
    return `<div class="rv-exam"><div class="rv-chips">${plans.map(p => `<span class="rv-cd"><b>${esc(p.name)}</b> ${dd(p.exam_date)} 天</span>`).join("")}<button type="button" class="btn btn-small" data-rvexam="1">改日期</button></div>
      ${c.left ? `<small>離 ${esc(first.name)} 還有 ${c.days} 天，還有 ${c.left} 個知識點沒學：今天學 <b>${c.perDay}</b> 個（已學 ${c.todayN}）${secs.length ? `・讀：${secs.map(esc).join("、")}` : " ✅"}</small>`
        : c.total ? `<small>🎉 導入的知識點都學過了，考前每天清到期卡＋練弱點</small>` : `<small>還沒有導入計概／MIS 的資料</small>`}
      ${c.next && c.left && c.todayN < c.perDay ? `<button type="button" class="btn btn-primary btn-small" data-rvlearn="${c.next}" style="margin-top:6px">📖 學今天的新進度</button>` : ""}</div>`;
  }
  function examModal() {
    const D = window.KBPlan && window.KBPlan.D; if (!D) return;
    const cur = n => ((D.plans || []).find(p => p.name.includes(n)) || {}).exam_date || "";
    const m = document.createElement("div"); m.className = "vg-modal";
    m.innerHTML = `<div class="vg-card"><div class="vg-title">🏫 考試日期</div>
      ${SCHOOLS.map(n => `<label class="tw-lab">${n}<input type="date" data-sch="${n}" value="${cur(n)}" min="${today()}"></label>`).join("")}
      <p class="tr-note">會自動用你所有計概／MIS 的資料排進度，之後新導入的也會算進去。不知道的先空著。</p>
      <button type="button" class="btn btn-primary" data-ok="1" style="width:100%">儲存</button><button type="button" class="btn" data-x="1" style="width:100%;margin-top:6px">取消</button></div>`;
    m.addEventListener("click", async e => {
      if (e.target === m || e.target.closest("[data-x]")) return m.remove();
      if (!e.target.closest("[data-ok]")) return;
      for (const inp of m.querySelectorAll("[data-sch]")) {
        const n = inp.dataset.sch, v = inp.value, ex = (D.plans || []).find(p => p.name.includes(n));
        if (ex && !v) await db.from("kb_plans").delete().eq("id", ex.id);
        else if (ex && v !== ex.exam_date) await db.from("kb_plans").update({ exam_date: v }).eq("id", ex.id);
        else if (!ex && v) { const { error } = await db.from("kb_plans").insert({ name: n + " 碩士考試", exam_date: v, source_ids: [] }); if (error) return toast(error.message); }
      }
      m.remove(); await window.KBPlan.reload(); paint(); toast("🏫 考試日期存好了");
    });
    document.body.appendChild(m);
  }

  /* ---------- 🗣️ 講給唐三聽 ---------- */
  function pickPoint() {
    const K = window.KB && window.KB.K; if (!K) return null;
    const src = new Set(K.sources.filter(s => EXAM_RE.test(s.subject)).map(s => s.id));
    let ps = K.points.filter(p => src.has(p.source_id)); if (!ps.length) ps = K.points.slice();
    const weakSecs = new Set(((R.weak && R.weak.weak) || []).map(w => w.sec));
    const learned = ps.filter(p => p.learned_at), weak = learned.filter(p => weakSecs.has(p.section || p.title));
    const from = weak.length && Math.random() < 0.6 ? weak : learned.length ? learned : ps;
    return from[Math.floor(Math.random() * from.length)] || null;
  }
  function feynman(then) {
    let p = pickPoint(); if (!p) return toast("先到 🧠 複習導入資料");
    const m = document.createElement("div"); m.className = "vg-modal rv-fm";
    const draw = (res, busy) => {
      m.innerHTML = `<div class="vg-card" style="max-height:88vh;overflow:auto">
        <div class="rv-ts"><img src="img/douluo/tangsan.jpg" alt=""><div><b>唐三</b><p>${res ? "我聽完了，來看看——" : `「${esc(p.title)}」……你講給我聽好嗎？就當我完全不懂。`}</p></div></div>
        <small class="tr-note">${esc(p.section || "")}</small>
        ${res ? `<div class="rv-fres"><div class="rv-score ${res.score >= 80 ? "ok" : res.score >= 60 ? "mid" : "low"}">${res.score} 分</div>
            <p>👍 ${esc(res.good)}</p>
            ${(res.wrong || []).length ? `<p><b>❌ 講錯的</b></p><ul>${res.wrong.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            ${(res.missing || []).length ? `<p><b>🧩 漏掉的</b></p><ul>${res.missing.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            <p><b>💡 底層邏輯</b><br>${esc(res.why)}</p>
            <p><b>✍️ 考場可以這樣寫</b><br>${esc(res.write)}</p></div>
            <div class="tr-row"><button type="button" class="btn btn-primary" data-fm="again">再講一個</button><button type="button" class="btn" data-fm="close">完成</button></div>`
        : `<p class="tr-note">用自己的話講：它是什麼？為什麼要這樣設計？跟什麼容易搞混？（不用寫得很正式，講到原理最重要）</p>
            <textarea class="rv-ta" rows="7" placeholder="我覺得它就像……" ${busy ? "disabled" : ""}></textarea>
            <div class="tr-row"><button type="button" class="btn btn-primary" data-fm="send" ${busy ? "disabled" : ""}>${busy ? "唐三在聽……" : "講完了"}</button><button type="button" class="btn" data-fm="skip" ${busy ? "disabled" : ""}>換一個</button><button type="button" class="btn" data-fm="close">先不要</button></div>`}
        </div>`;
    };
    let txt = "", gotOne = false;
    m.addEventListener("click", async e => {
      const b = e.target.closest("[data-fm]"); if (!b) return; const a = b.dataset.fm;
      if (a === "close") { m.remove(); if (gotOne && then) then(); return; }
      if (a === "skip" || a === "again") { p = pickPoint() || p; txt = ""; return draw(); }
      if (a === "send") {
        txt = (m.querySelector(".rv-ta") || {}).value || ""; if (txt.trim().length < 15) return toast("多講一點，至少一兩句");
        draw(null, true); m.querySelector(".rv-ta").value = txt;
        const { data, error } = await db.functions.invoke("kb", { body: { action: "feynman", title: p.title, summary: p.summary, terms: p.key_terms, excerpt: p.excerpt, answer: txt } });
        if (error || !data || data.error) { draw(); m.querySelector(".rv-ta").value = txt; return toast("😵 " + ((data && data.error) || "AI 沒回應，等一下再試")); }
        gotOne = true; draw(data);
      }
    });
    draw(); document.body.appendChild(m);
  }

  /* ---------- 畫面 ---------- */
  function inner() {
    const S = steps(), n = S.filter(s => s.ok).length, nx = S.find(s => !s.ok);
    return `<section class="card rv-card"><h2 style="margin:0 0 6px">📅 今日複習課表 <small class="nb-prog">${n}／${S.length}</small></h2>
      ${examHtml()}
      <ol class="rv-steps">${S.map(s => `<li class="${s.ok ? "ok" : ""}"><span class="rv-ic">${s.ok ? "✅" : s.ic}</span><div><b>${esc(s.t)}</b><small>${esc(s.sub)}</small></div>${s.ok || !s.n ? "" : `<button type="button" class="btn btn-small" data-rvgo="${s.k}">開始</button>`}</li>`).join("")}</ol>
      ${nx ? `<button type="button" class="btn btn-primary" data-rvgo="${nx.k}" style="width:100%">▶️ ${n ? "繼續" : "開始"}今天的複習（${nx.ic} ${esc(nx.t)}）</button>` : `<p class="tr-note" style="text-align:center">🎉 今天的課表都完成了，想多練就用下面的專練</p>`}
      ${typeHtml()}${mapHtml()}</section>`;
  }
  function html() { setTimeout(() => load(), 0); return `<div id="rv-root">${inner()}</div>`; }

  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-rvgo],[data-rvx],[data-rvtype],[data-rvsec],[data-rvexam],[data-rvlearn]"); if (!t) return;
    if (t.dataset.rvx) return t.closest(".rv-next")?.remove();
    if (t.dataset.rvgo) { t.closest(".rv-next")?.remove(); return run(t.dataset.rvgo); }
    if (t.dataset.rvtype) return window.PopQuiz.drill({ type: t.dataset.rvtype, n: 10, title: t.textContent.replace(/（\d+）/, "") });
    if (t.dataset.rvsec) return window.PopQuiz.drill({ sec: t.dataset.rvsec, n: 10, title: "🗺️ " + t.dataset.rvsec });
    if (t.dataset.rvexam) return examModal();
    if (t.dataset.rvlearn) return window.KB && window.KB.learn(Number(t.dataset.rvlearn));
  });

  const st = document.createElement("style");
  st.textContent = `
    .rv-card .rv-steps { list-style: none; padding: 0; margin: 8px 0 10px; }
    .rv-steps li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid rgba(127,127,127,.15); }
    .rv-steps li > div { flex: 1; min-width: 0; } .rv-steps li b { display: block; font-size: 14.5px; } .rv-steps li small { opacity: .7; font-size: 12.5px; }
    .rv-steps li.ok { opacity: .55; } .rv-ic { font-size: 20px; width: 26px; text-align: center; }
    .rv-sub { margin-top: 10px; border-top: 1px solid rgba(127,127,127,.15); padding-top: 8px; } .rv-sub summary { cursor: pointer; font-weight: 600; }
    .rv-sub summary small { font-weight: 400; opacity: .7; margin-left: 6px; }
    .rv-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; align-items: center; }
    .rv-mg { margin: 8px 0; } .rv-mg > small { opacity: .7; }
    .rv-sec { border: 1px solid rgba(127,127,127,.3); border-radius: 999px; padding: 5px 10px; font: inherit; font-size: 13px; background: transparent; color: inherit; cursor: pointer; }
    .rv-sec.red { background: rgba(255,90,90,.15); border-color: rgba(255,90,90,.5); } .rv-sec.yellow { background: rgba(255,200,60,.14); border-color: rgba(255,200,60,.5); }
    .rv-sec.green { background: rgba(60,200,120,.14); border-color: rgba(60,200,120,.5); } .rv-sec.gray { opacity: .75; }
    .rv-exam { background: rgba(124,92,255,.1); border-radius: 10px; padding: 8px 10px; margin: 4px 0 6px; display: flex; flex-direction: column; gap: 2px; }
    .rv-exam > span { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .rv-cd { background: rgba(124,92,255,.18); border-radius: 8px; padding: 3px 8px; font-size: 13px; }
    .rv-next { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(76px + env(safe-area-inset-bottom)); z-index: 9700; background: var(--card-bg, #1c1c24); color: inherit; border: 1px solid rgba(124,92,255,.6);
      border-radius: 14px; padding: 10px 12px; display: flex; gap: 8px; align-items: center; box-shadow: 0 8px 30px rgba(0,0,0,.35); width: min(480px, calc(100% - 24px)); font-size: 14px; }
    .rv-next span { flex: 1; }
    .rv-ts { display: flex; gap: 10px; align-items: center; margin-bottom: 6px; } .rv-ts img { width: 52px; height: 52px; border-radius: 50%; object-fit: cover; flex: none; }
    .rv-ts p { margin: 2px 0 0; font-size: 14px; }
    .rv-ta { width: 100%; box-sizing: border-box; font: inherit; font-size: 15px; padding: 10px; border-radius: 10px; border: 1px solid rgba(127,127,127,.35); background: transparent; color: inherit; margin: 6px 0; }
    .rv-score { font-size: 28px; font-weight: 700; } .rv-score.ok { color: #3fb950; } .rv-score.mid { color: #e3b341; } .rv-score.low { color: #ff7a59; }
    .rv-fres ul { margin: 2px 0 8px; padding-left: 20px; } .rv-fres p { margin: 6px 0; }`;
  document.head.appendChild(st);

  window.ReviewPlan = { html, refresh: () => { R.at = 0; load(true); }, feynman: () => feynman(), examModal };
})();

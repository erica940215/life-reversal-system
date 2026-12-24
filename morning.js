/* 🌅 晨間儀式＋彈窗排隊
   ① 晨間儀式：每天第一次打開網站，只跳這一個視窗，一步一步走：
      簽到（遊戲模式開著才有，自動簽）→ 今天的精力 → 今天的心念 → 今天的任務（斗羅開著時附大師建議）→ 抽考 3 題
      取代原本各自跳出的：簽到彈窗、☀️ 今天要完成什麼、⚡ 今日精力、斗羅早安、打開網站的抽考
      每一步都能跳過；關掉就算今天做過了，不會再跳
   ② 彈窗排隊：自動跳出的視窗同時只顯示一個，其他等前一個關掉再出來；專注中、修煉室裡先不跳
      （你自己點開的視窗不受影響）
   ③ 專注結束：🧭 遠征結果併進斗羅「修煉結束」的畫面，不另外跳 */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const today = () => (typeof getToday === "function" ? getToday() : new Date(Date.now() - 6 * 3600e3).toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" }));
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
  const toast = m => { try { if (typeof showToast === "function") showToast(m); } catch (_) {} };
  const key = () => "ritual:" + (hasDb() ? currentUser.id.slice(0, 8) : "x") + ":" + today();
  const dl = () => { try { return window.Douluo && window.Douluo.isOn && window.Douluo.isOn() ? window.Douluo.ctx() : null; } catch (_) { return null; } };
  const R = { steps: [], i: 0, m: null, started: false };

  /* ---------- ① 晨間儀式 ---------- */
  async function buildSteps() {
    const t = today(), S = [];
    if (typeof gameIsOn === "function" && gameIsOn() && typeof gameCheckinSummary === "function") {
      let done = false; try { done = !!gameCheckinSummary().todayRow; } catch (_) {}
      if (!done) S.push("checkin");
    }
    if (window.Energy && !window.Energy.has()) S.push("energy");
    let vow = null; try { const { data } = await db.from("douluo_vows").select("vow").eq("user_id", currentUser.id).eq("day", t).maybeSingle(); vow = data && data.vow; } catch (_) {}
    if (!vow) S.push("vow");
    S.push("tasks");
    if (window.PopQuiz && window.PopQuiz.chain && window.PopQuiz.auto()) S.push("quiz");
    return S;
  }
  const TITLE = { checkin: "📅 簽到", energy: "⚡ 今天的精力", vow: "🌅 今天的心念", tasks: "📝 今天要做的事", quiz: "⚡ 暖身 3 題" };
  function say(t) { const x = dl(); return x ? `<div class="mr-say">${x.pic("master", 40, "📜")}<p><small>大師</small>${esc(t)}</p></div>` : `<p class="mr-lead">${esc(t)}</p>`; }
  async function body(s) {
    if (s === "checkin") {
      try { await gameCheckin(); } catch (_) {}
      let r = null; try { r = gameCheckinSummary().todayRow; } catch (_) {}
      return say("新的一天，先簽到。") + `<p class="mr-big">${r ? `✅ 已簽到・連續 ${r.streak} 天<br><small>+${r.exp} EXP・+${r.gold} 金幣${r.crit ? "・爆擊 ×2！" : ""}</small>` : "✅ 已簽到"}</p>`;
    }
    if (s === "energy") {
      const LV = window.Energy.LV;
      return say("今天的狀態怎麼樣？我依這個建議你的強度。") + `<div class="mr-pick">${Object.entries(LV).map(([k, v]) => `<button type="button" data-mr-en="${k}" style="--c:${v[2]}">${v[0]}<br>${v[1]}</button>`).join("")}</div>`;
    }
    if (s === "vow") return say("說一句今天的心念，晚上一起回頭看。") + `<input type="text" id="mr-vow" maxlength="60" placeholder="例如：把 CH3 死結讀完，手機放遠一點"><div class="mr-acts"><button type="button" class="btn btn-primary" data-mr="vow">立下</button></div>`;
    if (s === "tasks") {
      const { data } = await db.from("tasks").select("title, completed").eq("user_id", currentUser.id).eq("task_date", today()).limit(40);
      const L = data || [], x = dl(); let adv = "";
      if (x && x.advice) { try { const a = x.advice(); R.todo = a.todo || []; adv = (a.say || []).slice(0, 2).join(" "); } catch (_) {} }
      return say(adv || (L.length ? "今天的事都在這裡，一件一件來。" : "今天還沒列要做的事，先花兩分鐘列一下。")) +
        (L.length ? `<ul class="mr-list">${L.slice(0, 8).map(t => `<li class="${t.completed ? "ok" : ""}">${esc(t.title)}</li>`).join("")}${L.length > 8 ? `<li>…還有 ${L.length - 8} 件</li>` : ""}</ul>` : "") +
        ((R.todo || []).length ? `<div class="mr-sub">大師建議先做</div>${R.todo.map((t, i) => `<div class="mr-todo"><span>${esc(t.t)}<small>${esc(t.why || "")}</small></span><button type="button" class="btn btn-small" data-mr-td="${i}">＋ 加入</button></div>`).join("")}` : "") +
        `<div class="mr-acts">${window.DayPlan ? `<button type="button" class="btn ${L.length ? "" : "btn-primary"}" data-mr="plan">📝 ${L.length ? "調整" : "列"}今天的任務</button>` : ""}</div>`;
    }
    if (s === "quiz") return say("最後，暖身 3 題。") + `<div class="mr-acts"><button type="button" class="btn btn-primary" data-mr="quiz">開始</button></div>`;
    return "";
  }
  async function draw() {
    const s = R.steps[R.i], m = R.m; if (!m) return;
    m.querySelector(".mr-dots").innerHTML = R.steps.map((x, j) => `<i class="${j < R.i ? "ok" : j === R.i ? "now" : ""}"></i>`).join("");
    m.querySelector(".mr-t").textContent = TITLE[s] || "";
    const b = m.querySelector(".mr-b"); b.innerHTML = `<p class="mr-lead">…</p>`;
    b.innerHTML = await body(s);
    const last = R.i === R.steps.length - 1;
    m.querySelector(".mr-next").textContent = s === "quiz" ? "今天先不考" : last ? "完成" : s === "checkin" || s === "tasks" ? "下一步" : "跳過";
    if (s === "vow") setTimeout(() => { const i = document.getElementById("mr-vow"); if (i) i.focus(); }, 50);
  }
  function next() { R.i++; if (R.i >= R.steps.length) return finish(); draw(); }
  function finish(then) { ls.set(key(), "1"); if (R.m) R.m.remove(); R.m = null; if (then) setTimeout(then, 250); else drain(); }
  async function start() {
    if (R.started || ls.get(key())) return; R.started = true;
    R.steps = await buildSteps(); R.i = 0;
    const m = document.createElement("div"); m.className = "vg-modal mr-modal"; m.dataset.mrq = "own";
    m.innerHTML = `<div class="vg-card"><div class="mr-dots"></div><div class="vg-title mr-t"></div><div class="mr-b"></div><button type="button" class="btn mr-next" style="width:100%;margin-top:10px"></button><button type="button" class="mr-skip">今天先跳過晨間儀式</button></div>`;
    m.addEventListener("click", async e => {
      const t = e.target;
      if (t.closest(".mr-next")) return next();
      if (t.closest(".mr-skip")) return finish();
      const en = t.closest("[data-mr-en]"); if (en) { try { await window.Energy.save(en.dataset.mrEn); } catch (_) {} return next(); }
      const td = t.closest("[data-mr-td]"); if (td) { const x = dl(); try { await x.addTodo(R.todo[Number(td.dataset.mrTd)]); } catch (_) {} td.disabled = true; td.textContent = "已加入"; return; }
      const a = t.closest("[data-mr]"); if (!a) return;
      if (a.dataset.mr === "vow") { const v = (document.getElementById("mr-vow") || {}).value || ""; if (!v.trim()) return;
        try { await db.from("douluo_vows").upsert({ user_id: currentUser.id, day: today(), vow: v.trim(), updated_at: new Date().toISOString() }); } catch (_) {}
        try { if (window.DouluoCalm && window.DouluoCalm._w) window.DouluoCalm._w.vowDay = null; } catch (_) {} toast("🌅 心念記下了"); return next(); }
      if (a.dataset.mr === "plan") { const rest = R.steps.slice(R.i + 1); finish(() => { window.DayPlan.open(today()); if (rest.includes("quiz")) waitClose(".dp-modal, .vg-modal", () => window.PopQuiz.chain(3)); }); return; }
      if (a.dataset.mr === "quiz") return finish(() => window.PopQuiz.chain(3));
    });
    m.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "mr-vow") m.querySelector('[data-mr="vow"]').click(); });
    R.m = m; document.body.appendChild(m); draw();
  }
  function waitClose(sel, fn) { let n = 0; const w = () => { if (document.querySelector(sel) && n++ < 1200) return setTimeout(w, 700); fn(); }; setTimeout(w, 900); }
  (function boot(n) {
    if (!hasDb() || typeof getToday !== "function") { if (n < 90) setTimeout(() => boot(n + 1), 1000); return; }
    if (ls.get(key())) return;
    /* 等資料載好、斗羅的章節開場（如果有）結束後再開始 */
    let k = 0; const w = () => { if ((document.querySelector(".dl-bg, .vg-modal, #game-ck-popup, .dp-modal") || !window.Energy) && k++ < 40) return setTimeout(w, 1500); start(); }; setTimeout(w, 3500);
  })(0);
  /* 過了早上 6 點換日：如果網站一直開著，下一次切回網站時再走一次 */
  document.addEventListener("visibilitychange", () => { if (!document.hidden && hasDb() && !ls.get(key()) && !R.m) { R.started = false; setTimeout(start, 1500); } });

  /* ---------- ② 彈窗排隊 ---------- */
  const SEL = ".vg-modal, .dl-bg, .ev-modal, .pq-modal, .ln-popq, #game-ck-popup, .dp-modal, .tc-modal";
  const visible = el => el.isConnected && el.style.display !== "none" && !el.dataset.mrHeld;
  let lastClick = 0; document.addEventListener("pointerdown", () => { lastClick = Date.now(); }, true);
  const focusing = () => { try { return (typeof focusTimer !== "undefined" && focusTimer) || document.getElementById("dlc-room"); } catch (_) { return false; } };
  const Q = [];
  function hold(el) { el.dataset.mrHeld = "1"; el.style.display = "none"; Q.push(el); }
  function drain() {
    if (Q.some(x => !x.isConnected)) for (let i = Q.length - 1; i >= 0; i--) if (!Q[i].isConnected) Q.splice(i, 1);
    if (!Q.length || focusing()) return;
    const open = [...document.querySelectorAll(SEL)].some(visible); if (open) return;
    const el = Q.shift(); delete el.dataset.mrHeld; el.style.display = "";
  }
  new MutationObserver(ms => {
    let removed = false;
    ms.forEach(m => {
      if (m.removedNodes.length) removed = true;
      m.addedNodes.forEach(n => {
        if (n.nodeType !== 1 || !n.matches || !n.matches(SEL) || n.dataset.mrq === "own") return;
        if (Date.now() - lastClick < 1500) return;                      /* 你自己點開的，不排隊 */
        if (n.classList.contains("ev-modal") && mergeExp(n)) return;    /* ③ 遠征結果併進修煉結束 */
        const others = [...document.querySelectorAll(SEL)].filter(x => x !== n && visible(x));
        const quiet = focusing() && !/修煉結束|魂環吸收/.test(n.textContent || "");   /* 專注中：抽考、夥伴來訪等先不跳（修煉結束、吸收魂環照常） */
        if (others.length || quiet) hold(n);
      });
    });
    if (removed) setTimeout(drain, 400);
  }).observe(document.body, { childList: true });
  setInterval(drain, 3000);

  /* ---------- ③ 遠征結果併進「修煉結束」 ---------- */
  function mergeExp(ev) {
    const box = [...document.querySelectorAll(".dl-bg .dl-box")].find(x => /修煉結束/.test((x.querySelector(".dl-head b") || {}).textContent || ""));
    if (!box) return false;
    const card = ev.querySelector(".ev-modal-card"); if (!card) return false;
    const h = (card.querySelector("h3") || {}).textContent || "🧭 遠征歸來", loot = card.querySelector(".ev-loot"), story = card.querySelector(".ev-story");
    const sec = document.createElement("div"); sec.className = "mr-exp";
    sec.innerHTML = `<b>${esc(h)}</b>${story ? `<small>${esc(story.textContent)}</small>` : ""}${loot ? `<div class="ev-loot">${loot.innerHTML}</div>` : ""}`;
    const r = box.querySelector(".dl-row"); r ? r.before(sec) : box.appendChild(sec);
    ev.remove(); return true;
  }

  window.MorningRitual = { pending: () => hasDb() && !ls.get(key()), start: () => { ls.set(key(), ""); try { localStorage.removeItem(key()); } catch (_) {} R.started = false; start(); } };

  const st = document.createElement("style");
  st.textContent = `
  .mr-modal .vg-card{max-width:440px}.mr-dots{display:flex;gap:6px;justify-content:center;margin-bottom:6px}.mr-dots i{width:8px;height:8px;border-radius:50%;background:rgba(127,127,127,.3)}.mr-dots i.ok{background:#3fb950}.mr-dots i.now{background:#f39c12;box-shadow:0 0 6px #f39c12}
  .mr-say{display:flex;gap:10px;align-items:flex-start;margin:6px 0 10px}.mr-say p{margin:0;font-size:14.5px;line-height:1.6}.mr-say small{display:block;font-size:11.5px;opacity:.6}
  .mr-lead{font-size:14.5px;line-height:1.6;margin:6px 0 10px}.mr-big{text-align:center;font-size:17px;line-height:1.6;margin:10px 0}.mr-big small{font-size:13px;opacity:.75}
  .mr-pick{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.mr-pick button{border:2px solid var(--c);background:transparent;color:inherit;border-radius:14px;padding:12px 4px;font:inherit;font-size:15px;cursor:pointer}
  #mr-vow{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;font:inherit}
  .mr-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.mr-list{margin:6px 0;padding-left:20px;font-size:14px;line-height:1.7}.mr-list li.ok{opacity:.5;text-decoration:line-through}
  .mr-sub{font-size:12.5px;opacity:.7;margin:8px 0 4px}.mr-todo{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0;border-top:1px solid rgba(127,127,127,.15);font-size:14px}.mr-todo small{display:block;font-size:12px;opacity:.6}
  .mr-skip{display:block;margin:8px auto 0;border:0;background:none;color:inherit;opacity:.5;font-size:12.5px;text-decoration:underline;cursor:pointer}
  .mr-exp{margin:8px 0;padding:8px 10px;border-radius:10px;background:rgba(127,127,127,.12);font-size:13.5px;display:flex;flex-direction:column;gap:4px}.mr-exp small{opacity:.75}`;
  document.head.appendChild(st);
})();

/* 🌙 斗羅沉靜感
   ③ 入場轉場：打開斗羅先黑一下、淡入「史萊克學院・亥時・微雨」，場景跟真實時間／天氣變；關閉時「你離開了學院」
   ④ 晨修／夜修：早上寫一句今天的心念；一鍵收尾後夜修，大師看完今天回你一句（douluo_vows）
   ⑤ 世界有痕跡：三天沒來落滿葉子＋小舞問你去哪了；昨晚熬夜隔天唐三遞粥；專注特別多的那天修煉場留下裂痕（douluo_world）
   ⑥ 獵魂是一段路：獵魂期間場景換成星斗大森林，每段專注往深處走、偶爾看到魂獸影子；吸收時長按、魂環成形、鐘鳴
   ⑦ 修煉室：專注時可切全螢幕，只有你和唐三靜坐，魂環慢慢轉、光越來越亮，很久才浮出一行字，結束時「你睜開眼」
   只是畫面與文字，不改任何獎勵、任務或連續紀錄 */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const DL = () => window.Douluo;
  const on = () => { try { return !!(DL() && DL().isOn && DL().isOn()); } catch (_) { return false; } };
  const X = () => { try { return DL().ctx(); } catch (_) { return null; } };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const ls = { get: k => { try { return localStorage.getItem("dlc:" + k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem("dlc:" + k, v); } catch (_) {} } };
  const twHour = () => Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", hour12: false })) % 24;
  const appDay = t => new Date(new Date(t).getTime() - 6 * 3600e3).toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });
  const dayDiff = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 864e5);
  const hm = t => new Date(t).toLocaleTimeString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
  const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)} 小時${m % 60 ? ` ${m % 60} 分` : ""}` : `${m} 分鐘`;
  const W = { world: null, weather: null, vow: null, vowDay: null };

  /* ===== 場景：時辰、天氣、地點 ===== */
  const SHI = ["子", "丑", "丑", "寅", "寅", "卯", "卯", "辰", "辰", "巳", "巳", "午", "午", "未", "未", "申", "申", "酉", "酉", "戌", "戌", "亥", "亥", "子"];
  const period = h => h >= 5 && h < 9 ? "dawn" : h >= 9 && h < 16 ? "day" : h >= 16 && h < 19 ? "dusk" : "night";
  const hunting = () => { const c = X(); return !!(c && c.d && c.d.state && c.d.state.hunt); };
  function weatherWord(code) {
    if (code == null) return null;
    if (code >= 95) return ["雷雨", "rain"]; if (code >= 80) return ["陣雨", "rain"]; if (code >= 61) return ["下雨", "rain"]; if (code >= 51) return ["微雨", "rain"];
    if (code >= 45) return ["起霧", "fog"]; if (code >= 2) return ["多雲", ""]; return [period(twHour()) === "night" ? "星夜" : "晴", ""];
  }
  async function loadWeather() {
    try { const c = JSON.parse(ls.get("wx") || "null"); if (c && Date.now() - c.t < 30 * 60e3) { W.weather = c.code; return; } } catch (_) {}
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 5000);
      const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=25.03&longitude=121.56&current=weather_code&timezone=Asia%2FTaipei", { signal: ctl.signal });
      const j = await r.json(); W.weather = j && j.current ? j.current.weather_code : null; ls.set("wx", JSON.stringify({ t: Date.now(), code: W.weather }));
    } catch (_) {}
  }
  function scene() {
    const h = twHour(), p = period(h), wx = weatherWord(W.weather), forest = hunting();
    return { p, forest, rain: wx && wx[1] === "rain", fog: (wx && wx[1] === "fog") || p === "dawn",
      place: forest ? "星斗大森林" : "史萊克學院", cap: `${forest ? "星斗大森林" : "史萊克學院"}・${SHI[h]}時${wx ? "・" + wx[0] : ""}` };
  }
  const sceneCls = s => `dlc-${s.forest ? "forest" : s.p}${s.rain ? " dlc-rain" : ""}${s.fog ? " dlc-fog" : ""}`;

  /* ===== 聲音（預設關，自己開；用合成的，不載入檔案） ===== */
  const A = { ctx: null, nodes: [], on: ls.get("snd") === "1" };
  function actx() { try { if (!A.ctx) A.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (A.ctx.state === "suspended") A.ctx.resume(); return A.ctx; } catch (_) { return null; } }
  function noise(c) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s; }
  function ambientStart() {
    if (!A.on || A.nodes.length) return; const c = actx(); if (!c) return; const s = scene();
    const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(s.rain ? 0.09 : 0.05, c.currentTime + 2.5); g.connect(c.destination);
    const n = noise(c), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = s.rain ? 1400 : s.forest ? 450 : 600; n.connect(f); f.connect(g); n.start();
    A.nodes = [n, g];
    if (s.p === "night" || s.forest) { /* 蟲鳴：很小聲、斷斷續續 */
      const o = c.createOscillator(), og = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      o.frequency.value = 4300; og.gain.value = 0; lfo.frequency.value = 0.6; lg.gain.value = 0.006; lfo.connect(lg); lg.connect(og.gain); o.connect(og); og.connect(g); o.start(); lfo.start(); A.nodes.push(o, lfo);
    }
  }
  function ambientStop() { const c = A.ctx; if (!c || !A.nodes.length) return; const [n, g, ...rest] = A.nodes; A.nodes = []; try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + 1.2); setTimeout(() => { try { n.stop(); rest.forEach(x => x.stop()); g.disconnect(); } catch (_) {} }, 1400); } catch (_) {} }
  function bell(vol) {
    const c = actx(); if (!c) return; const t = c.currentTime;
    [[220, 1], [440, .5], [661, .35], [880, .2], [1180, .12]].forEach(([f, a]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((vol || .25) * a, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 6); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 6.2); });
  }
  function setSound(v) { A.on = v; ls.set("snd", v ? "1" : "0"); if (v) ambientStart(); else ambientStop(); document.querySelectorAll("[data-dlc=snd]").forEach(b => { b.textContent = v ? "🔉" : "🔈"; b.title = v ? "關掉環境音" : "打開環境音"; }); }

  /* ===== ⑤ 世界的痕跡 ===== */
  async function loadWorld() {
    if (!hasDb() || W.world) return;
    try { const { data, error } = await db.rpc("douluo_world"); if (error) return;
      const c = X(), today = (c && c.d && c.d.stats.today) || data.today; let away = 0;
      if (data.prev_open) away = Math.max(0, dayDiff(appDay(data.prev_open), today));
      const k = "away:" + today; if (away >= 2) ls.set(k, String(away)); else away = Number(ls.get(k) || 0); /* 當天都看得到落葉，直到掃掉 */
      W.world = { away, late: data.late_at, today };
    } catch (_) {}
  }
  function traces() {
    const c = X(), out = []; if (!c || !c.d || !W.world) return out; const s = c.d.stats, h = twHour(), today = s.today;
    if (W.world.away >= 3 && ls.get("swept") !== today) out.push({ k: "leaves", who: "xiaowu", ic: "🐰", n: "小舞", t: pick([`你去哪了？${W.world.away} 天都沒回來，院子的葉子都沒人掃。`, `你終於回來了！我還以為你不要我們了……院子落了 ${W.world.away} 天的葉子。`]) });
    if (W.world.late && h >= 6 && h < 15) out.push({ k: "porridge", who: "tangsan", n: "唐三", t: `昨晚你到 ${hm(W.world.late)} 才睡吧。先把這碗粥喝了，今天別太勉強自己。` });
    if (s.focus_today >= 240) out.push({ k: "crack", t: `今天修煉了 ${fmtMin(s.focus_today)}，修煉場的地上又裂開了一道。` });
    else if (s.focus_yday >= 240) out.push({ k: "crack", t: `昨天那 ${fmtMin(s.focus_yday)}，在修煉場地上留下的裂痕還在。` });
    return out;
  }

  /* ===== ⑥ 獵魂之路：深度 ===== */
  const NX = [null, null, { focus: 240, tasks: 4, hard: 0 }, { focus: 420, tasks: 6, hard: 1 }, { focus: 600, tasks: 8, hard: 2 }];
  function depth() {
    const c = X(); if (!c || !c.d || !c.d.state.hunt) return null;
    const hc = c.hc || {}, p = hc.prog || { focus: 0, tasks: 0, hard: 0 }, f = c.d.state.hunt.herb ? 0.7 : 1, cur = Math.max(1, hc.tier || 1);
    if (cur >= 4) return { pct: 100, cur, p };
    const n = NX[cur + 1], r = k => n[k] ? Math.min(1, p[k] / Math.ceil(n[k] * f)) : 1;
    const ratio = (r("focus") * 2 + r("tasks") + (n.hard ? r("hard") : r("tasks"))) / 4;
    return { pct: Math.round(((cur - 1) + ratio) / 3 * 100), cur, p };
  }
  const ZONES = ["外圍", "中層", "深處", "核心"];
  function pathHtml() {
    const dp = depth(); if (!dp) return ""; const c = X(), T = c.TIER || [];
    const left = Math.max(0, new Date(c.d.state.hunt.until) - Date.now()), hl = Math.ceil(left / 36e5);
    return `<div class="dlc-path"><div class="dlc-road"><i style="width:${dp.pct}%"></i><span class="dlc-me" style="left:${dp.pct}%">🧍</span>${ZONES.map((z, i) => `<em style="left:${i / 3 * 100}%">${z}</em>`).join("")}</div>
      <small>你走到了森林的${ZONES[Math.min(3, Math.floor(dp.pct / 100 * 3 + 0.0001))]}・目前感應到 <b style="color:${(T[dp.cur] || {}).c || "#fff"}">${(T[dp.cur] || {}).n || ""}魂獸</b>・${hl >= 24 ? `還有 ${Math.floor(hl / 24)} 天 ${hl % 24} 小時` : `還有 ${hl} 小時`}</small></div>`;
  }

  /* ===== ④ 心念 ===== */
  async function loadVow(force) {
    const c = X(); if (!hasDb() || !c || !c.d) return; const day = c.d.stats.today;
    if (!force && W.vowDay === day) return;
    const { data } = await db.from("douluo_vows").select("*").eq("user_id", currentUser.id).eq("day", day).maybeSingle();
    W.vow = data || null; W.vowDay = day;
  }
  async function saveVow(patch) {
    const c = X(); if (!c || !c.d) return false; const day = c.d.stats.today;
    const { data, error } = await db.from("douluo_vows").upsert({ user_id: currentUser.id, day, ...(W.vow ? { vow: W.vow.vow, eve: W.vow.eve, reply: W.vow.reply } : {}), ...patch, updated_at: new Date().toISOString() }).select().maybeSingle();
    if (error) { if (typeof showToast === "function") showToast("沒存到：" + error.message); return false; }
    W.vow = data; W.vowDay = day; return true;
  }
  const vowFormHtml = () => `<div class="dlc-vow" data-dlc-vowbox><small>🌅 晨修</small><p>先靜一下。寫一句今天的心念，晚上大師會陪你回頭看。</p>
    <div class="dlc-vrow"><input type="text" maxlength="60" data-dlc-vowin placeholder="例如：把計概 CH2 讀完，讀書時手機放遠一點"><button type="button" class="btn" data-dlc="vow">立下</button></div></div>`;
  const vowShowHtml = () => W.vow && W.vow.vow ? `<div class="dlc-vow done"><small>今日心念</small><p>「${esc(W.vow.vow)}」</p></div>` : "";

  /* ===== ④ 夜修 ===== */
  function masterReply(s, vow, eve) {
    const f = s.focus_today || 0, n = s.done_today || 0, m = s.tasks_today || 0, out = [];
    out.push(f >= 300 ? `${fmtMin(f)}。今天的你，配得上「專注」兩個字。` : f >= 180 ? `${fmtMin(f)}，很踏實。` : f >= 90 ? `${fmtMin(f)}，不算多，但每一分鐘都算數。` : f > 0 ? `今天只修煉了 ${fmtMin(f)}。沒關係，重點是明天怎麼開始。` : "今天沒有修煉。休息也是修煉的一部分，只是別讓它連成兩天。");
    if (m) out.push(n >= m ? "清單上的事全做完了。" : n / m >= 0.6 ? `做完 ${n} 件，剩下的明天接著。` : `清單完成 ${n}／${m}。也許列得太滿了，明天少列一點、做深一點。`);
    if (vow) out.push(`你早上說「${vow}」。${f >= 120 || (m && n / m >= 0.6) ? "看起來，你守住了。" : "做到幾分，你自己心裡清楚。誠實面對它，就是進步。"}`);
    if (eve) out.push(`你說「${eve.length > 24 ? eve.slice(0, 24) + "…" : eve}」，我聽到了。`);
    const last = Object.entries(s.subj_last || {}).filter(([k, d]) => /計概|MIS|資料|網路|資管/.test(k) && dayDiff(d, s.today) <= 30).map(([k, d]) => [k, dayDiff(d, s.today)]).sort((a, b) => b[1] - a[1])[0];
    if (last && last[1] >= 3) out.push(`明天，${last[0]} 已經 ${last[1]} 天沒碰了。`);
    out.push(pick(["睡吧。魂力會在夢裡沉澱。", "早點休息，明天的你會接住今天的你。", "修煉不是比誰快，是比誰不停。去睡吧。"]));
    return out.join("");
  }
  async function nightRitual() {
    if (!on()) return; const D0 = DL(); try { await D0.load(true); } catch (_) {} await loadVow(true);
    const c = X(); if (!c || !c.d) return; const s = c.d.stats;
    const bg = c.modal(`<div class="dl-head"><b>🌙 夜修</b><button class="dl-x" data-dl-x>✕</button></div>
      <p class="dlc-quiet">燈點上了。坐下來，看看今天。</p>
      ${vowShowHtml() || `<p class="dl-meta">今天早上沒有寫心念。</p>`}
      <p class="dlc-quiet">今天修煉了 ${fmtMin(s.focus_today || 0)}${s.tasks_today ? `，完成 ${s.done_today}／${s.tasks_today} 件事` : ""}。</p>
      <div data-dlc-night>${W.vow && W.vow.reply ? `<div class="dl-say m">${c.pic("master", 52)}<div><small>大師</small><p>${esc(W.vow.reply)}</p></div></div><div class="dl-row"><button class="btn" data-dl-x>晚安</button></div>`
        : `<textarea data-dlc-evein rows="2" maxlength="200" placeholder="今天怎麼樣？想說什麼都可以，也可以不寫。">${esc((W.vow && W.vow.eve) || "")}</textarea><div class="dl-row"><button class="btn" data-dlc="eve">請大師看看</button></div>`}</div>`);
    bg.addEventListener("click", async e => {
      if (!e.target.closest("[data-dlc=eve]")) return; const ta = bg.querySelector("[data-dlc-evein]"), eve = ta ? ta.value.trim() : "";
      const reply = masterReply(s, W.vow && W.vow.vow, eve);
      if (!(await saveVow({ eve: eve || null, reply }))) return;
      bg.querySelector("[data-dlc-night]").innerHTML = `<div class="dl-say m dlc-fadein">${c.pic("master", 52)}<div><small>大師</small><p>${esc(reply)}</p></div></div><div class="dl-row"><button class="btn" data-dl-x>晚安</button></div>`;
    });
  }
  /* 一鍵收尾按「完成」或「列明天」後，等畫面清空再夜修 */
  document.addEventListener("click", e => {
    const b = e.target.closest('[data-wu="finish"], [data-wu="tomorrow"]'); if (!b || !on()) return;
    let n = 0; const wait = () => { if (document.querySelector(".vg-modal, .dl-bg, .modal-backdrop, .modal.open") && n++ < 900) return setTimeout(wait, 1000); nightRitual(); };
    setTimeout(wait, 1200);
  }, true);

  /* ===== 面板上方的場景條 ===== */
  function stripHtml() {
    const s = scene(), c = X(), tr = traces(), h = twHour(); if (!c || !c.d) return "";
    const leaves = tr.find(t => t.k === "leaves"), crack = tr.find(t => t.k === "crack"), por = tr.find(t => t.k === "porridge");
    const ritual = W.vow && W.vow.reply ? "" : h >= 18 || h < 4 ? `<button type="button" class="dlc-chip" data-dlc="night">🌙 夜修</button>` : !(W.vow && W.vow.vow) ? `<button type="button" class="dlc-chip" data-dlc="morn">🌅 晨修</button>` : "";
    return `<div class="dlc-strip ${sceneCls(s)}">
      <div class="dlc-art">${leaves ? `<span class="dlc-leaves">${Array.from({ length: 9 }, (_, i) => `<i style="left:${6 + i * 10.5}%;transform:rotate(${(i * 47) % 360}deg)">🍂</i>`).join("")}</span>` : ""}${crack ? `<svg class="dlc-crack" viewBox="0 0 120 30"><polyline points="0,22 18,18 26,24 40,14 52,19 63,9 76,16 90,11 104,17 120,13" /><polyline points="40,14 44,4" /><polyline points="76,16 80,27" /></svg>` : ""}${por ? `<span class="dlc-bowl">🍲</span>` : ""}${s.forest ? `<span class="dlc-trees">🌲🌲<b>🌲</b>🌲🌲🌲<b>🌲</b>🌲</span>` : ""}</div>
      <div class="dlc-cap"><span>${esc(s.cap)}</span><span>${ritual}<button type="button" class="dlc-chip" data-dlc="snd" title="${A.on ? "關掉環境音" : "打開環境音"}">${A.on ? "🔉" : "🔈"}</button></span></div>
      ${vowShowHtml()}
      ${tr.map(t => t.who ? `<div class="dl-say dlc-trace">${c.pic(t.who, 36, t.ic)}<div><small>${t.n}</small><p>${esc(t.t)}</p>${t.k === "leaves" ? `<button type="button" class="dlc-chip" data-dlc="sweep">🧹 一起掃落葉</button>` : ""}</div></div>` : `<p class="dlc-quiet">${esc(t.t)}</p>`).join("")}
      ${pathHtml()}</div>`;
  }
  function decorate(bg) {
    if (!bg || !bg.isConnected) return; const s = scene();
    bg.classList.remove("dlc-dawn", "dlc-day", "dlc-dusk", "dlc-night", "dlc-forest", "dlc-rain", "dlc-fog"); sceneCls(s).split(" ").forEach(k => bg.classList.add(k));
    const box = bg.querySelector(".dl-box"); if (!box) return;
    if (box.querySelector(".dl-tabs") && !box.querySelector(".dlc-strip")) { const head = box.querySelector(".dl-head"); const w = document.createElement("div"); w.innerHTML = stripHtml(); if (w.firstElementChild) { if (head) head.after(w.firstElementChild); else box.prepend(w.firstElementChild); } }
    const hd = (box.querySelector(".dl-head b") || {}).textContent || "";
    if (hd.includes("早安") && !box.querySelector("[data-dlc-m]")) { /* 晨修 + 痕跡 放進早上的對話 */
      const w = document.createElement("div"); w.dataset.dlcM = "1"; const c = X();
      w.innerHTML = (W.vow && W.vow.vow ? vowShowHtml() : vowFormHtml()) + traces().filter(t => t.who).map(t => `<div class="dl-say dlc-trace">${c.pic(t.who, 36, t.ic)}<div><small>${t.n}</small><p>${esc(t.t)}</p></div></div>`).join("");
      box.querySelector(".dl-head").after(w);
    }
    if (hd.includes("今天辛苦了") && !box.querySelector("[data-dlc=night]") && !(W.vow && W.vow.reply)) { const r = box.querySelector(".dl-row"); if (r) r.insertAdjacentHTML("afterbegin", `<button class="btn" data-dlc="night">🌙 夜修</button>`); }
    if (hd.includes("修煉結束") && hunting() && !box.querySelector(".dlc-fstep")) { /* 獵魂中：這段專注往森林深處走 */
      const w = document.createElement("div"); w.className = "dlc-fstep";
      w.innerHTML = `<p class="dlc-quiet">🌲 你在星斗大森林又往深處走了一段。${Math.random() < 0.45 ? "<br>" + pick(["遠處的樹影裡，有一雙眼睛在看你。", "一道巨大的影子從樹梢掠過，又消失了。", "地上有新鮮的爪痕，牠就在附近。", "霧裡傳來低沉的吼聲，地面跟著震了一下。", "你聞到一股野獸的氣味，很近。"]) : ""}</p>${pathHtml()}`;
      const say = box.querySelector(".dl-say"); (say || box.querySelector(".dl-row")).before(w);
    }
    if (hd.includes("魂環吸收成功") && !bg.dataset.dlcRitual) { bg.dataset.dlcRitual = "1"; ritual(bg); }
  }

  /* ===== ③ 轉場 ===== */
  const T = { lastGone: 0, lastVeil: 0 };
  const wantsVeil = bg => { const b = bg.querySelector(".dl-box"); if (!b) return false; const hd = (b.querySelector(".dl-head b") || {}).textContent || ""; return !!b.querySelector(".dl-tabs") || /早安|辛苦了|夜修|第 \d+ 章/.test(hd); };
  function veil() {
    T.lastVeil = Date.now(); const s = scene(); document.querySelector(".dlc-veil")?.remove();
    const v = document.createElement("div"); v.className = "dlc-veil"; v.innerHTML = `<p>${esc(s.cap)}</p>`;
    v.addEventListener("click", () => v.classList.add("go"));
    document.body.appendChild(v); setTimeout(() => v.classList.add("go"), 1700); setTimeout(() => v.remove(), 2600);
  }
  function leaveLine(forest) {
    const v = document.createElement("div"); v.className = "dlc-leave"; v.textContent = forest ? "你走出了星斗大森林。" : pick(["你離開了學院。", "你離開了學院。身後的燈還亮著。", "你離開了學院。風把門輕輕帶上。"]);
    document.body.appendChild(v); setTimeout(() => v.remove(), 2300);
  }
  const mo = new MutationObserver(muts => {
    let gonePanel = false, added = [];
    muts.forEach(m => { m.removedNodes.forEach(n => { if (n.classList && n.classList.contains("dl-bg")) { T.lastGone = Date.now(); if (n.querySelector(".dl-tabs")) gonePanel = true; } });
      m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains("dl-bg")) added.push(n); }); });
    if (!on()) return;
    added.forEach(bg => { const quick = muts.some(m => [...m.removedNodes].some(n => n.classList && n.classList.contains("dl-bg"))) || Date.now() - T.lastVeil < 4000;
      if (!quick && wantsVeil(bg)) veil(); decorate(bg); if (A.on) ambientStart(); });
    if (gonePanel) { const f = hunting(); setTimeout(() => { if (!document.querySelector(".dl-bg")) { leaveLine(f); if (!document.getElementById("dlc-room")) ambientStop(); } }, 450); }
    else if (!added.length && muts.some(m => m.removedNodes.length) && !document.querySelector(".dl-bg") && !document.getElementById("dlc-room")) ambientStop();
  });
  mo.observe(document.body, { childList: true });
  /* 面板裡面換分頁、重繪時，場景條補回來 */
  setInterval(() => { const bg = document.querySelector(".dl-bg"); if (bg && on()) { const box = bg.querySelector(".dl-box"); if (box && box.querySelector(".dl-tabs") && !box.querySelector(".dlc-strip")) decorate(bg); } }, 700);

  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-dlc]"); if (!b) return; const a = b.dataset.dlc;
    if (a === "snd") return setSound(!A.on);
    if (a === "sweep") { const c = X(); ls.set("swept", c.d.stats.today); const box = b.closest(".dl-box"); box && box.querySelectorAll(".dlc-leaves i").forEach((i, k) => { i.style.transition = `transform 1.2s ease ${k * 60}ms, opacity 1.2s ease ${k * 60}ms`; i.style.transform = `translate(${120 + k * 10}px,-30px) rotate(400deg)`; i.style.opacity = "0"; });
      const p = b.closest(".dlc-trace"); if (p) p.querySelector("p").textContent = pick(["這才像話嘛！以後別再丟下我們這麼久了。", "掃乾淨了！我就知道你會回來。"]); b.remove(); return; }
    if (a === "morn") { const box = b.closest(".dl-box"); const s = box && box.querySelector(".dlc-strip"); if (s && !s.querySelector("[data-dlc-vowbox]")) { s.insertAdjacentHTML("beforeend", vowFormHtml()); s.querySelector("[data-dlc-vowin]").focus(); } return; }
    if (a === "night") { const c = X(); c && c.close(); return setTimeout(nightRitual, 350); }
    if (a === "vow") { const box = b.closest("[data-dlc-vowbox]"), inp = box && box.querySelector("[data-dlc-vowin]"), v = inp ? inp.value.trim() : ""; if (!v) { inp && inp.focus(); return; }
      b.disabled = true; if (!(await saveVow({ vow: v }))) { b.disabled = false; return; }
      const c = X(); box.outerHTML = `${vowShowHtml()}<div class="dl-say dlc-fadein">${c.pic("tangsan", 36)}<div><small>唐三</small><p>${esc(pick(["我記住了。晚上我們一起看看。", "好。今天就照這句話走。", "說出口了，就是承諾。我陪你。"]))}</p></div></div>`;
      document.querySelectorAll(".dlc-chip[data-dlc=morn]").forEach(x => x.remove()); return; }
    if (a === "room") return enterRoom(true);
  });
  document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches && e.target.matches("[data-dlc-vowin]")) { const b = e.target.closest("[data-dlc-vowbox]").querySelector("[data-dlc=vow]"); b && b.click(); } });

  /* ===== ⑥ 吸收儀式：長按 ===== */
  function ritual(bg) {
    const ringEl = bg.querySelector(".dl-ring-big"), col = ringEl ? getComputedStyle(ringEl).getPropertyValue("--c").trim() || "#f1c40f" : "#f1c40f";
    bg.style.visibility = "hidden"; const saved = (bg.querySelector(".dl-box") || {}).innerHTML || "";
    /* 吸收完再把魂環畫面拿出來；如果中途被別的視窗換掉，等畫面空了再補上 */
    const reveal = () => { if (bg.isConnected) { bg.style.visibility = ""; return; } let k = 0; const w = () => { if (document.querySelector(".dl-bg") && k++ < 600) return setTimeout(w, 800); const c = X(); if (c && saved) { const nb = c.modal(saved); nb.dataset.dlcRitual = "1"; } }; w(); };
    const r = document.createElement("div"); r.className = "dlc-ritual"; const C = 2 * Math.PI * 80;
    r.innerHTML = `<p class="dlc-rt">魂環就在你面前。</p><div class="dlc-hold" style="--c:${col}"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="80" class="bgc"/><circle cx="100" cy="100" r="80" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg><span>按住</span></div><p class="dlc-rs">按住不放，吸收它。</p>`;
    document.body.appendChild(r);
    const fg = r.querySelector(".fg"), hold = r.querySelector(".dlc-hold"); let v = 0, down = false, last = performance.now(), done = false;
    const press = e => { e.preventDefault(); down = true; hold.classList.add("on"); actx(); }, lift = () => { down = false; hold.classList.remove("on"); };
    hold.addEventListener("pointerdown", press); window.addEventListener("pointerup", lift); hold.addEventListener("pointerleave", lift); hold.addEventListener("contextmenu", e => e.preventDefault());
    (function tick(t) {
      const dt = (t - last) / 1000; last = t; if (done || !r.isConnected) return;
      v = Math.max(0, Math.min(1, v + (down ? dt / 3.2 : -dt / 2.2)));
      fg.setAttribute("stroke-dashoffset", String(C * (1 - v))); hold.style.setProperty("--v", v.toFixed(3)); r.classList.toggle("shake", down && v > 0.55);
      r.querySelector(".dlc-rs").textContent = v === 0 ? "按住不放，吸收它。" : v < 0.5 ? "魂環在抗拒……別放開。" : v < 0.9 ? "它開始融進你的身體了。" : "就快了——";
      if (v >= 1) { done = true; bell(0.3); r.classList.remove("shake"); r.classList.add("flash"); r.querySelector(".dlc-rt").textContent = "魂環融入了你的身體。"; r.querySelector(".dlc-rs").textContent = "";
        window.removeEventListener("pointerup", lift); setTimeout(() => { r.classList.add("go"); reveal(); }, 1900); setTimeout(() => r.remove(), 2700); return; }
      requestAnimationFrame(tick);
    })(last);
  }

  /* ===== ⑦ 修煉室 ===== */
  const R = { el: null, nextLine: 0, wake: null, prevTimer: false, showClock: ls.get("clock") === "1" };
  const timerNow = () => { try { return typeof focusTimer !== "undefined" ? focusTimer : null; } catch (_) { return null; } };
  const elapsedMs = t => { try { return focusElapsedMs(t); } catch (_) { return 0; } };
  function roomLines(min) {
    const s = scene(), L = ["魂力從丹田緩緩升起。", "呼吸變得很長、很慢。", "唐三：「別急。」", "唐三：「有雜念，就看著它走過去。」", "唐三：「我還在這裡。」", "遠處傳來學院的鐘聲。", `已經 ${min} 分鐘了。魂環轉得更穩了。`, "什麼都不用想，只要回到眼前這一頁。"];
    if (s.rain) L.push("窗外的雨聲變小了。", "雨打在屋簷上，一聲一聲。"); if (s.p === "night") L.push("燈芯輕輕跳了一下。", "夜很深了，只剩下你們兩個的呼吸。");
    if (s.p === "dawn") L.push("霧慢慢散了。"); if (s.p === "day") L.push("陽光移到了你的膝前。"); if (s.p === "dusk") L.push("天色暗了一點，影子拉長了。");
    if (s.forest) L.push("森林很安靜。你知道，魂獸也在等。", "樹葉沙沙地響了一陣，又停了。");
    if (W.vow && W.vow.vow) L.push(`你想起早上寫的那句話：「${W.vow.vow}」`);
    return L;
  }
  function enterRoom(byClick) {
    if (R.el || !timerNow() || !on()) return; const c = X(); if (!c || !c.d) return; const s = scene();
    const rings = (c.d.state.rings || []), T = c.TIER || [];
    const ringHtml = (rings.length ? rings : [{ tier: 0 }]).map((r, i) => `<i style="--c:${r.tier ? (T[r.tier] || {}).c : "rgba(120,170,255,.5)"};--s:${170 + i * 34}px;--d:${38 + i * 9}s;${i % 2 ? "animation-direction:reverse;" : ""}"></i>`).join("");
    const el = document.createElement("div"); el.id = "dlc-room"; el.className = sceneCls(s);
    el.innerHTML = `<div class="dlc-rvow">${W.vow && W.vow.vow ? `「${esc(W.vow.vow)}」` : ""}</div>
      <div class="dlc-rc"><div class="dlc-rglow"></div><div class="dlc-rrings">${ringHtml}</div><div class="dlc-sit">${c.pic("tangsan", 76)}<span class="dlc-you">🧘</span></div></div>
      <div class="dlc-rline"></div><div class="dlc-rclock ${R.showClock ? "" : "dim"}" data-dlcr="clock"></div>
      <div class="dlc-rctl"><button type="button" data-dlcr="pause"></button><button type="button" data-dlcr="end">結束修煉</button><button type="button" data-dlcr="out">離開修煉室</button><button type="button" data-dlc="snd">${A.on ? "🔉" : "🔈"}</button></div>`;
    el.addEventListener("click", e => { const b = e.target.closest("[data-dlcr]"); if (!b) { el.classList.toggle("ui"); return; } const a = b.dataset.dlcr;
      if (a === "clock") { R.showClock = !R.showClock; ls.set("clock", R.showClock ? "1" : "0"); b.classList.toggle("dim", !R.showClock); }
      if (a === "pause") { const t = timerNow(); if (t && t.status === "running" && typeof pauseFocus === "function") pauseFocus(); else if (typeof resumeFocus === "function") resumeFocus(); }
      if (a === "end" && typeof finishFocus === "function") finishFocus("manual");
      if (a === "out") leaveRoom(); });
    document.body.appendChild(el); R.el = el; document.body.classList.add("dlc-in-room"); R.nextLine = Date.now() + 3 * 60e3;
    requestAnimationFrame(() => el.classList.add("in"));
    if (byClick) { try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); } catch (_) {} }
    try { navigator.wakeLock && navigator.wakeLock.request("screen").then(w => { R.wake = w; }).catch(() => {}); } catch (_) {}
    if (A.on) ambientStart(); tickRoom();
  }
  function leaveRoom(wake) {
    const el = R.el; if (!el) return; R.el = null; document.body.classList.remove("dlc-in-room");
    try { R.wake && R.wake.release(); } catch (_) {} R.wake = null;
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (_) {}
    if (wake) { el.querySelector(".dlc-rline").innerHTML = ""; el.classList.add("wake"); el.insertAdjacentHTML("beforeend", `<p class="dlc-open">你睜開眼。</p>`); setTimeout(() => el.classList.add("go"), 2200); setTimeout(() => el.remove(), 3400); }
    else { el.classList.add("go"); setTimeout(() => el.remove(), 900); }
    if (!document.querySelector(".dl-bg")) setTimeout(ambientStop, 400);
  }
  function tickRoom() {
    const el = R.el; if (!el) return; const t = timerNow();
    if (!t) return leaveRoom(true);
    const ms = elapsedMs(t), min = Math.floor(ms / 60000), show = t.mode === "down" ? Math.max(0, t.plannedMinutes * 60000 - ms) : ms;
    const sec = Math.floor(show / 1000), hh = Math.floor(sec / 3600), mm = Math.floor(sec / 60) % 60, ss = sec % 60;
    el.querySelector(".dlc-rclock").textContent = `${hh ? hh + ":" : ""}${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    const lvl = Math.min(1, ms / (90 * 60000)); el.style.setProperty("--lv", lvl.toFixed(3));
    const paused = t.status !== "running"; el.classList.toggle("paused", paused); el.querySelector("[data-dlcr=pause]").textContent = paused ? "繼續" : "暫停";
    if (!paused && Date.now() >= R.nextLine) { R.nextLine = Date.now() + (15 + Math.random() * 8) * 60e3; const ln = el.querySelector(".dlc-rline"); ln.textContent = pick(roomLines(min)); ln.classList.remove("show"); void ln.offsetWidth; ln.classList.add("show"); }
    setTimeout(tickRoom, 1000);
  }
  /* 專注卡片上的入口，＋「開始專注時自動進入」 */
  setInterval(() => {
    const t = timerNow(), fb = document.getElementById("focus-buttons");
    if (t && !R.prevTimer && on() && ls.get("auto") === "1") setTimeout(() => enterRoom(false), 2500);
    R.prevTimer = !!t;
    if (!fb) return; let box = document.getElementById("dlc-entry");
    if (!on()) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement("div"); box.id = "dlc-entry"; fb.after(box);
      box.addEventListener("change", e => { if (e.target.matches("[data-dlc-auto]")) ls.set("auto", e.target.checked ? "1" : "0"); }); }
    const want = t ? "run" : "idle"; if (box.dataset.st === want) return; box.dataset.st = want;
    box.innerHTML = `${t ? `<button type="button" class="btn" data-dlc="room">🧘 進入修煉室</button>` : ""}<label class="small-note"><input type="checkbox" data-dlc-auto ${ls.get("auto") === "1" ? "checked" : ""}> 開始專注時自動進入修煉室</label>`;
  }, 1000);

  /* ===== 開機 ===== */
  (function boot(n) {
    if (!hasDb() || !DL() || !X() || !X().d) { if (n < 90) setTimeout(() => boot(n + 1), 1000); return; }
    if (!on()) return setTimeout(() => boot(0), 5000);
    loadWeather(); loadWorld(); loadVow();
  })(0);
  setInterval(() => { if (on()) { loadVow(); if (W.world && X() && X().d && X().d.stats.today !== W.world.today) { W.world = null; loadWorld(); } } }, 10 * 60e3);
  window.DouluoCalm = { night: nightRitual, room: () => enterRoom(true), scene, _w: W, amb: { start: ambientStart, stop: ambientStop, set: setSound, on: () => A.on } };

  const st = document.createElement("style");
  st.textContent = `
  .dl-bg>.dl-box{position:relative;z-index:1}
  .dl-bg.dlc-dawn{background:linear-gradient(180deg,#56637a,#232a3a)}.dl-bg.dlc-day{background:linear-gradient(180deg,#365c86,#17243b)}
  .dl-bg.dlc-dusk{background:linear-gradient(180deg,#7c4a35,#2b1a2b)}.dl-bg.dlc-night{background:linear-gradient(180deg,#0c1128,#04060e)}.dl-bg.dlc-forest{background:linear-gradient(180deg,#123222,#040b07)}
  .dl-bg::before,.dl-bg::after,#dlc-room::before,#dlc-room::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:0}
  .dlc-day::before{background:radial-gradient(circle at 85% 0%,rgba(255,226,150,.45),transparent 45%)}
  .dlc-dusk::before{background:radial-gradient(ellipse at 50% 100%,rgba(255,140,60,.35),transparent 60%)}
  .dlc-night::before{background:radial-gradient(circle at 12% 88%,rgba(255,170,80,.32),transparent 30%);animation:dlcFlick 3.2s ease-in-out infinite}
  .dlc-forest::before{background-image:radial-gradient(2px 2px at 20% 30%,#d8ff9c,transparent),radial-gradient(2px 2px at 70% 60%,#d8ff9c,transparent),radial-gradient(1.5px 1.5px at 40% 80%,#d8ff9c,transparent),radial-gradient(2px 2px at 85% 25%,#d8ff9c,transparent),radial-gradient(1.5px 1.5px at 10% 65%,#d8ff9c,transparent);animation:dlcFly 7s ease-in-out infinite alternate}
  .dlc-fog::after{background:radial-gradient(ellipse at 30% 70%,rgba(220,230,240,.18),transparent 55%),radial-gradient(ellipse at 75% 40%,rgba(220,230,240,.14),transparent 50%);animation:dlcFog 18s ease-in-out infinite alternate}
  .dlc-rain::after{background:repeating-linear-gradient(105deg,transparent 0 14px,rgba(190,210,255,.10) 14px 15px);background-size:100% 120px;animation:dlcRain .6s linear infinite}
  @keyframes dlcFlick{50%{opacity:.7}}@keyframes dlcFly{to{transform:translate(12px,-18px)}}@keyframes dlcFog{to{transform:translateX(40px)}}@keyframes dlcRain{to{background-position:0 120px}}
  .dlc-veil{position:fixed;inset:0;z-index:10050;background:#000;display:grid;place-items:center;transition:opacity .9s ease;cursor:pointer}
  .dlc-veil p{color:#e9e3d0;font:500 18px/1.6 "Noto Serif TC","Songti TC",serif;letter-spacing:.35em;opacity:0;animation:dlcTxt 1.1s ease .35s forwards;text-align:center;padding:0 20px}
  .dlc-veil.go{opacity:0;pointer-events:none}@keyframes dlcTxt{to{opacity:1}}
  .dlc-leave{position:fixed;left:50%;top:44%;transform:translateX(-50%);z-index:10050;pointer-events:none;color:#efe9d6;background:rgba(0,0,0,.55);padding:10px 22px;border-radius:30px;font:15px "Noto Serif TC",serif;letter-spacing:.2em;animation:dlcLeave 2.3s ease forwards}
  @keyframes dlcLeave{0%{opacity:0}25%{opacity:1}70%{opacity:1}100%{opacity:0}}
  .dlc-strip{position:relative;border-radius:14px;padding:10px 12px 8px;margin:0 0 10px;overflow:hidden;background:linear-gradient(180deg,#22304f,#151d33);border:1px solid rgba(255,255,255,.07)}
  .dlc-strip.dlc-dawn{background:linear-gradient(180deg,#5a677d,#2a3244)}.dlc-strip.dlc-day{background:linear-gradient(180deg,#3d6895,#1d2c47)}.dlc-strip.dlc-dusk{background:linear-gradient(180deg,#8a5238,#33202f)}.dlc-strip.dlc-night{background:linear-gradient(180deg,#141b3a,#090c19)}.dlc-strip.dlc-forest{background:linear-gradient(180deg,#1b4630,#0a1810)}
  .dlc-strip>*{position:relative;z-index:1}.dlc-strip::before,.dlc-strip::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:0}
  .dlc-art{position:absolute!important;inset:auto 0 0 0;height:34px;z-index:0!important;pointer-events:none;opacity:.9}
  .dlc-leaves i{position:absolute;bottom:2px;font-style:normal;font-size:15px}.dlc-crack{position:absolute;left:8%;bottom:4px;width:60%;height:24px}.dlc-crack polyline{fill:none;stroke:rgba(0,0,0,.55);stroke-width:1.6;stroke-linejoin:round}
  .dlc-bowl{position:absolute;right:14px;bottom:4px;font-size:20px;filter:drop-shadow(0 -4px 6px rgba(255,255,255,.25))}
  .dlc-trees{position:absolute;bottom:-2px;left:0;right:0;font-size:22px;letter-spacing:-4px;opacity:.55;white-space:nowrap;overflow:hidden}.dlc-trees b{font-size:30px;font-weight:400}
  .dlc-cap{display:flex;justify-content:space-between;align-items:center;gap:8px;font:13px "Noto Serif TC",serif;letter-spacing:.18em;color:#efe9d6}
  .dlc-chip{border:0;background:rgba(255,255,255,.12);color:#eef;border-radius:20px;padding:3px 10px;font:12.5px inherit;letter-spacing:0;cursor:pointer;margin-left:4px}
  .dlc-quiet{font:13.5px/1.8 "Noto Serif TC",serif;color:#e6e0cc;opacity:.9;margin:6px 0}
  .dlc-trace{margin:6px 0;padding:7px 9px;background:rgba(0,0,0,.22)!important}.dlc-trace p{font-size:13.5px!important}
  .dlc-vow{margin:6px 0;padding:8px 10px;border-radius:12px;background:rgba(255,236,190,.08);border:1px solid rgba(255,236,190,.22)}.dlc-vow small{font-size:11.5px;opacity:.7;letter-spacing:.15em}
  .dlc-vow p{margin:3px 0;font:14px/1.7 "Noto Serif TC",serif;color:#f2ead2}.dlc-vow.done p{font-size:14.5px}
  .dlc-vrow{display:flex;gap:6px}.dlc-vrow input{flex:1;min-width:0;padding:7px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.25);color:#eef;font:inherit}
  [data-dlc-night] textarea{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.25);color:#eef;font:inherit;margin-top:6px}
  .dlc-fadein{animation:dlcTxt .9s ease both;opacity:0}
  .dlc-path{margin:8px 0 26px}.dlc-path small{display:block;font-size:12px;opacity:.85;margin-top:16px}
  .dlc-road{position:relative;height:6px;border-radius:3px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.18) 0 6px,transparent 6px 10px);margin:16px 6px 0}
  .dlc-road i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:linear-gradient(90deg,#6fcf7f,#d8ff9c)}
  .dlc-me{position:absolute;top:-21px;transform:translateX(-50%);font-size:17px;transition:left 1s}.dlc-road em{position:absolute;top:9px;transform:translateX(-50%);font-style:normal;font-size:10.5px;opacity:.65;white-space:nowrap}
  .dlc-road em:first-of-type{transform:none}.dlc-road em:last-of-type{transform:translateX(-100%)}
  .dlc-fstep{margin:6px 0;padding:6px 10px;border-radius:12px;background:rgba(40,110,60,.18)}
  .dlc-ritual{position:fixed;inset:0;z-index:10040;background:radial-gradient(circle,#10162c,#000);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;color:#efe9d6;transition:opacity .8s;user-select:none;-webkit-user-select:none;touch-action:none}
  .dlc-ritual.go{opacity:0}.dlc-rt{font:18px "Noto Serif TC",serif;letter-spacing:.3em;margin:0}.dlc-rs{font-size:13.5px;opacity:.8;min-height:1.4em;margin:0}
  .dlc-hold{--v:0;position:relative;width:200px;height:200px;cursor:pointer;filter:drop-shadow(0 0 calc(8px + var(--v)*40px) var(--c))}
  .dlc-hold svg{width:100%;height:100%;transform:rotate(-90deg)}.dlc-hold .bgc{fill:none;stroke:rgba(255,255,255,.1);stroke-width:12}.dlc-hold .fg{fill:none;stroke:var(--c);stroke-width:12;stroke-linecap:round}
  .dlc-hold span{position:absolute;inset:0;display:grid;place-items:center;font-size:14px;opacity:calc(.8 - var(--v)*.8);letter-spacing:.3em}
  .dlc-hold.on{transform:scale(.97)}.dlc-ritual.shake .dlc-hold{animation:dlcShake .12s linear infinite}
  .dlc-ritual.flash{animation:dlcFlash 1.4s ease}@keyframes dlcShake{25%{transform:translate(1.5px,-1px)}75%{transform:translate(-1.5px,1px)}}@keyframes dlcFlash{0%{background:#fff}100%{background:radial-gradient(circle,#10162c,#000)}}
  body.dlc-in-room .ft,body.dlc-in-room .ft-mini,body.dlc-in-room #dl-float,body.dlc-in-room .dl-bubble{display:none!important}
  #dlc-entry{display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;margin:8px 0}
  #dlc-room{--lv:0;position:fixed;inset:0;z-index:9995;color:#efe9d6;opacity:0;transition:opacity 1.4s ease;overflow:hidden;background:#05070f}
  #dlc-room.in{opacity:1}#dlc-room.go{opacity:0}#dlc-room.dlc-dawn{background:linear-gradient(180deg,#3a4458,#12151f)}#dlc-room.dlc-day{background:linear-gradient(180deg,#203650,#0b111d)}#dlc-room.dlc-dusk{background:linear-gradient(180deg,#4a2c22,#140c14)}#dlc-room.dlc-night{background:linear-gradient(180deg,#0a0e22,#020308)}#dlc-room.dlc-forest{background:linear-gradient(180deg,#0e2618,#020604)}
  #dlc-room>*{position:relative;z-index:1}
  .dlc-rvow{position:absolute!important;top:7vh;left:0;right:0;text-align:center;font:14px "Noto Serif TC",serif;letter-spacing:.2em;opacity:.38;padding:0 24px}
  .dlc-rc{position:absolute!important;left:50%;top:47%;transform:translate(-50%,-50%);width:1px;height:1px}
  .dlc-rglow{position:absolute;left:50%;top:50%;width:420px;height:420px;transform:translate(-50%,-50%) scale(calc(.6 + var(--lv)*.6));border-radius:50%;background:radial-gradient(circle,rgba(150,190,255,calc(.08 + var(--lv)*.42)),transparent 62%);transition:transform 4s,background 4s}
  .dlc-rrings i{position:absolute;left:50%;top:50%;width:var(--s);height:var(--s);margin:calc(var(--s)/-2) 0 0 calc(var(--s)/-2);border-radius:50%;border:2px solid var(--c);border-top-color:transparent;opacity:calc(.25 + var(--lv)*.6);box-shadow:0 0 calc(6px + var(--lv)*22px) var(--c);animation:dlcSpin var(--d) linear infinite}
  @keyframes dlcSpin{to{transform:rotate(360deg)}}
  .dlc-sit{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:flex-end;gap:22px}.dlc-sit .dl-pic,.dlc-sit .dl-emo{opacity:.85;filter:saturate(.7) brightness(calc(.6 + var(--lv)*.5));animation:dlcBreath 6s ease-in-out infinite}
  .dlc-you{font-size:58px;filter:grayscale(1) brightness(calc(.5 + var(--lv)*.6)) drop-shadow(0 0 12px rgba(150,190,255,.5));animation:dlcBreath 6s ease-in-out infinite 3s}
  @keyframes dlcBreath{50%{transform:scale(1.035)}}
  .dlc-rline{position:absolute!important;left:0;right:0;bottom:24vh;text-align:center;font:16px/1.8 "Noto Serif TC",serif;letter-spacing:.15em;padding:0 28px;opacity:0}
  .dlc-rline.show{animation:dlcLine 10s ease forwards}@keyframes dlcLine{0%{opacity:0}18%{opacity:.9}75%{opacity:.9}100%{opacity:0}}
  .dlc-rclock{position:absolute!important;left:0;right:0;bottom:14vh;text-align:center;font:300 26px ui-monospace,monospace;letter-spacing:.12em;opacity:.45;cursor:pointer}.dlc-rclock.dim{opacity:.07}
  .dlc-rctl{position:absolute!important;left:0;right:0;bottom:4vh;display:flex;gap:8px;justify-content:center;opacity:.12;transition:opacity .6s}#dlc-room.ui .dlc-rctl,.dlc-rctl:hover{opacity:.9}
  .dlc-rctl button{border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.3);color:#eee;border-radius:20px;padding:7px 14px;font:13px inherit;cursor:pointer}
  #dlc-room.paused .dlc-rrings i{animation-play-state:paused}#dlc-room.paused .dlc-rc{filter:grayscale(.7) brightness(.6)}
  #dlc-room.wake .dlc-rc,#dlc-room.wake .dlc-rctl,#dlc-room.wake .dlc-rclock,#dlc-room.wake .dlc-rvow{opacity:0;transition:opacity 1.5s}
  .dlc-open{position:absolute!important;left:0;right:0;top:44%;text-align:center;font:22px "Noto Serif TC",serif;letter-spacing:.5em;opacity:0;animation:dlcTxt 1.2s ease .3s forwards;margin:0}
  `;
  document.head.appendChild(st);
})();

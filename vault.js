/* 💰 獎勵金庫：去閱覽室才拿得到的真錢獎勵（總額 500 元，銀行利息）
   到閱覽室打卡（手機定位，離閱覽室 150 公尺內）+15、⭐ 做完 +5，一天最多 20；存起來想花再花
   資料：vault_log（vault_earn / vault_spend RPC）、user_settings.vault_place */
(function () {
  const CAP = 500;
  const hasDb = () => typeof db !== "undefined" && db && typeof currentUser !== "undefined" && currentUser;
  const toast = m => (typeof showToast === "function" ? showToast(m) : alert(m));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => (typeof getToday === "function" ? getToday() : new Date().toISOString().slice(0, 10));
  const V = { log: [], place: null, loaded: false, busy: false };

  async function load() {
    if (!hasDb()) return;
    const [l, s] = await Promise.all([
      db.from("vault_log").select("id, day, kind, amount, note, dist, created_at").order("created_at", { ascending: false }).limit(500),
      db.from("user_settings").select("vault_place").eq("user_id", currentUser.id).maybeSingle()]);
    V.log = l.data || []; V.place = (s.data && s.data.vault_place) || null; V.loaded = true; paint();
  }
  const sum = f => V.log.filter(f).reduce((a, r) => a + r.amount, 0);
  const earned = () => sum(r => r.kind !== "spend"), spent = () => sum(r => r.kind === "spend");
  const has = k => V.log.some(r => r.day === today() && r.kind === k);
  const days = () => new Set(V.log.filter(r => r.kind === "arrive").map(r => r.day)).size;

  function dist(a, b) {
    const R = 6371000, t = x => x * Math.PI / 180, dLa = t(b.lat - a.lat), dLo = t(b.lng - a.lng);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLo / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(h)));
  }
  function locate() {
    return new Promise((ok, no) => {
      if (!navigator.geolocation) return no(new Error("這個瀏覽器不能定位"));
      navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) }),
        e => no(new Error(e.code === 1 ? "請允許網站使用定位（瀏覽器設定 → 位置）" : "抓不到位置，到窗邊或戶外再試一次")),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
  }

  async function arrive() {
    if (V.busy) return; V.busy = true; paint();
    try {
      const p = await locate();
      if (!V.place) { V.busy = false; paint(); return setPlace(p); }
      const d = dist(p, V.place), lim = (V.place.r || 150) + Math.min(p.acc || 0, 100);
      if (d > lim) { toast(`📍 你離閱覽室還有 ${d} 公尺，到了再按`); return; }
      const { data, error } = await db.rpc("vault_earn", { p_kind: "arrive", p_lat: p.lat, p_lng: p.lng, p_dist: d });
      if (error) throw error;
      if (!data.ok) toast(data.msg); else toast(`💰 到閱覽室了！+${data.amount} 元存進金庫`);
      await load();
    } catch (e) { toast("😵 " + (e.message || e)); }
    finally { V.busy = false; paint(); }
  }
  function setPlace(p) {
    if (!confirm(`還沒設定閱覽室的位置。\n\n你現在人在閱覽室嗎？按「確定」就把這裡設成閱覽室（誤差約 ${p.acc} 公尺）。`)) return;
    db.from("user_settings").upsert({ user_id: currentUser.id, vault_place: { lat: p.lat, lng: p.lng, r: 150, at: new Date().toISOString() } }, { onConflict: "user_id" })
      .then(({ error }) => { if (error) return toast(error.message); toast("📍 閱覽室位置記好了，再按一次「我到了」領錢"); load(); });
  }
  async function star() {
    const { data, error } = await db.rpc("vault_earn", { p_kind: "star" });
    if (error) return toast(error.message);
    toast(data.ok ? `⭐ 做完了！+${data.amount} 元` : data.msg); load();
  }
  async function spend() {
    const bal = earned() - spent(); if (bal <= 0) return toast("金庫裡還沒有存到錢");
    const a = Number(prompt(`要花多少？（現在有 ${bal} 元）`, String(Math.min(bal, 50)))); if (!a) return;
    const n = prompt("買了什麼？", "") || "";
    const { data, error } = await db.rpc("vault_spend", { p_amount: Math.round(a), p_note: n });
    if (error) return toast(error.message);
    toast(data.ok ? `💸 花了 ${a} 元：${n || "獎勵"}，好好享受` : data.msg); load();
  }
  async function resetPlace() {
    if (!confirm("重新設定閱覽室位置？下次在閱覽室按「我到了」時會重新記錄。")) return;
    await db.from("user_settings").update({ vault_place: null }).eq("user_id", currentUser.id); load();
  }

  function html() {
    const e = earned(), s = spent(), bal = e - s, locked = Math.max(0, CAP - e), a = has("arrive"), st = has("star");
    const hist = V.log.slice(0, 8).map(r => `<li><span>${r.day.slice(5).replace("-", "/")}</span><span>${r.kind === "arrive" ? "📍 到閱覽室" : r.kind === "star" ? "⭐ 做完" : "💸 " + esc(r.note || "花掉")}</span><b class="${r.kind === "spend" ? "neg" : ""}">${r.kind === "spend" ? "−" : "+"}${r.amount}</b></li>`).join("");
    return `<div class="vt-top"><b>💰 獎勵金庫</b><small>去閱覽室才拿得到・已去 ${days()} 天</small></div>
      <div class="vt-num"><div><small>可以花</small><b>${bal}</b><small>元</small></div><div><small>已存到</small><b>${e}</b><small>／${CAP}</small></div><div><small>還鎖著</small><b>${locked}</b><small>元</small></div></div>
      <div class="vt-bar"><i style="width:${Math.min(100, e / CAP * 100)}%"></i></div>
      <div class="vt-btns">
        <button type="button" class="btn ${a ? "" : "btn-primary"}" data-vt="arrive" ${a || V.busy ? "disabled" : ""}>${a ? "✅ 今天到了 +15" : V.busy ? "📍 定位中…" : V.place ? "📍 我到閱覽室了 +15" : "📍 在閱覽室設定位置"}</button>
        <button type="button" class="btn ${a && !st ? "btn-primary" : ""}" data-vt="star" ${!a || st ? "disabled" : ""}>${st ? "✅ ⭐ 做完 +5" : "⭐ 做完了 +5"}</button>
      </div>
      ${a ? "" : `<p class="vt-note">今天還沒到閱覽室。出門的那一步最難，到了就先領 15 元。</p>`}
      <details class="vt-more"><summary>紀錄・花掉</summary>
        <button type="button" class="btn btn-small" data-vt="spend" ${bal > 0 ? "" : "disabled"}>💸 花掉一筆</button>
        <button type="button" class="btn btn-small" data-vt="place">📍 重設閱覽室位置</button>
        ${hist ? `<ul class="vt-hist">${hist}</ul>` : `<p class="vt-note">還沒有紀錄</p>`}</details>`;
  }
  function paint() {
    const page = document.querySelector('.page[data-page="today"]'); if (!page || !V.loaded) return;
    let c = document.getElementById("vault-card");
    if (!c) { c = document.createElement("section"); c.id = "vault-card"; c.className = "card"; const sub = page.querySelector(":scope > .subnav"); sub ? sub.after(c) : page.prepend(c); }
    c.innerHTML = html();
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-vt]"); if (!b) return;
    const k = b.dataset.vt;
    if (k === "arrive") arrive(); else if (k === "star") star(); else if (k === "spend") spend(); else if (k === "place") resetPlace();
  });
  const st = document.createElement("style");
  st.textContent = `
    #vault-card { border: 1px solid rgba(255,196,0,.45); background: linear-gradient(135deg, rgba(255,196,0,.10), rgba(255,140,0,.04)); }
    .vt-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; } .vt-top b { font-size: 16px; } .vt-top small { opacity: .7; }
    .vt-num { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0 8px; text-align: center; }
    .vt-num div { background: rgba(127,127,127,.08); border-radius: 10px; padding: 6px 2px; } .vt-num b { display: block; font-size: 22px; color: #e8a400; } .vt-num small { opacity: .7; font-size: 12px; }
    .vt-bar { height: 8px; border-radius: 99px; background: rgba(127,127,127,.18); overflow: hidden; } .vt-bar i { display: block; height: 100%; background: linear-gradient(90deg, #ffc400, #ff8a00); }
    .vt-btns { display: grid; grid-template-columns: 2fr 1fr; gap: 8px; margin-top: 10px; } .vt-btns .btn { padding: 12px 6px; font-size: 15px; }
    .vt-note { font-size: 13px; opacity: .75; margin: 8px 0 0; }
    .vt-more { margin-top: 8px; } .vt-more summary { cursor: pointer; font-size: 13px; opacity: .8; } .vt-more .btn { margin: 6px 6px 0 0; }
    .vt-hist { list-style: none; padding: 0; margin: 8px 0 0; font-size: 13px; } .vt-hist li { display: grid; grid-template-columns: 48px 1fr auto; gap: 6px; padding: 3px 0; border-top: 1px solid rgba(127,127,127,.12); }
    .vt-hist b { color: #3fb950; } .vt-hist b.neg { color: #ff7a59; }`;
  document.head.appendChild(st);
  if (typeof window.applyPage === "function") { const base = window.applyPage; window.applyPage = function (n) { const r = base.apply(this, arguments); if (n === "today") setTimeout(paint, 0); return r; }; }
  let tries = 0; const boot = setInterval(() => { if (hasDb()) { clearInterval(boot); load(); } else if (++tries > 120) clearInterval(boot); }, 1000);
  window.Vault = { load };
})();

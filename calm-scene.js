/* 🎨 沉靜模式的場景（手繪 SVG，動漫風）：史萊克學院修煉場（清晨／白天／黃昏／夜晚）、星斗大森林
   修煉場上有兩個剪影：你和唐三盤腿打坐。你的魂環（照真實資料）圍著你緩緩升降，閉關越久光越亮。
   CalmScene.html({ place, period, rings:[顏色], lv:0~1, people:true }) → 一段 HTML（SVG＋粒子） */
(function () {
  const SKY = {
    dawn: ["#2c3557", "#7d7a9e", "#e9b9a0", "#f6d9b8"], day: ["#3f79b8", "#6fa6d6", "#b9dcef", "#e7f2f5"],
    dusk: ["#2a1d48", "#7a3d5e", "#e0794d", "#f6c27a"], night: ["#05071a", "#0d1433", "#1b2450", "#2a3160"]
  };
  const TONE = { dawn: { far: "#6e6f94", mid: "#4a4b6e", near: "#26263f", glow: "#ffd9b0" }, day: { far: "#7fa3c4", mid: "#4f7396", near: "#24384f", glow: "#fff3c8" },
    dusk: { far: "#7b4f70", mid: "#4f2f4f", near: "#24162a", glow: "#ffb070" }, night: { far: "#1e2650", mid: "#141a3a", near: "#080b1c", glow: "#9fb4ff" } };
  /* 盤腿打坐的剪影（原點在臀部中央） */
  const SIT = `M-15,-47 Q0,-52 15,-47 Q19,-40 19,-30 L17,-16 Q19,-8 27,-3 Q38,2 40,7 Q36,12 22,12 L-22,12 Q-36,12 -40,7 Q-38,2 -27,-3 Q-19,-8 -17,-16 L-19,-30 Q-19,-40 -15,-47 Z`;
  const ARMS = `M-17,-36 Q-26,-22 -24,-6 Q-20,-2 -12,-2 M17,-36 Q26,-22 24,-6 Q20,-2 12,-2`;
  function person(x, y, s, who, fill) {
    const hair = who === "ts" ? `<path d="M-9,-66 Q-12,-74 -4,-78 Q4,-80 9,-74 Q12,-68 9,-63 Q14,-58 18,-46 Q12,-52 8,-58" fill="${fill}"/>`
      : `<path d="M-10,-64 L-12,-73 L-6,-69 L-4,-78 L1,-71 L6,-77 L7,-69 L12,-72 L10,-63 Z" fill="${fill}"/>`;
    return `<g transform="translate(${x},${y}) scale(${s})"><ellipse cx="0" cy="12" rx="46" ry="6" fill="#000" opacity=".35"/><path d="${SIT}" fill="${fill}"/><path d="${ARMS}" stroke="${fill}" stroke-width="7" stroke-linecap="round" fill="none"/><circle cx="0" cy="-60" r="10.5" fill="${fill}"/>${hair}</g>`;
  }
  function rings(x, y, s, cols, cls, half) {
    return cols.map((c, i) => { const cy = y - (8 + i * 19) * s, rx = 46 * s, ry = 9 * s;
      const d = half === "back" ? `M${x - rx},${cy} A${rx},${ry} 0 0 1 ${x + rx},${cy}` : `M${x - rx},${cy} A${rx},${ry} 0 0 0 ${x + rx},${cy}`;
      return `<g class="cs-ring ${cls || ""}" style="--d:${5 + i * 1.3}s;--dl:${-i * .9}s"><path d="${d}" fill="none" stroke="${c}" stroke-width="${2.4 * s}" stroke-linecap="round" filter="url(#csGlow)" opacity="${half === "back" ? .55 : .95}"/></g>`; }).join("");
  }
  function academy(p) {
    const T = TONE[p];
    return `
      <path d="M0,330 L40,300 L85,318 L140,270 L190,305 L240,262 L300,300 L350,276 L400,298 L400,420 L0,420Z" fill="${T.far}" opacity=".75"/>
      <path d="M0,365 L60,340 L110,352 L170,325 L230,348 L290,330 L340,350 L400,338 L400,440 L0,440Z" fill="${T.mid}" opacity=".85"/>
      <g fill="${T.mid}" opacity=".95">
        <rect x="236" y="300" width="38" height="44"/><path d="M226,304 Q255,284 284,304 L278,300 Q255,292 232,300Z"/><path d="M230,286 Q255,268 280,286 L274,284 Q255,276 236,284Z"/><rect x="250" y="270" width="10" height="16"/>
        <rect x="292" y="318" width="40" height="30"/><path d="M284,322 Q312,306 340,322 L334,318 Q312,312 290,318Z"/>
        <rect x="190" y="322" width="34" height="26"/><path d="M183,326 Q207,312 231,326 L226,322 Q207,316 188,322Z"/>
      </g>
      <g fill="${p === "night" ? "#ffcf7a" : "none"}" opacity=".85"><rect x="250" y="316" width="4" height="6"/><rect x="304" y="330" width="4" height="5"/><rect x="200" y="333" width="4" height="5"/></g>
      <path d="M0,520 Q90,470 200,480 Q310,470 400,505 L400,700 L0,700Z" fill="${T.near}"/>
      <ellipse cx="200" cy="560" rx="150" ry="26" fill="#000" opacity=".22"/><ellipse cx="200" cy="556" rx="140" ry="22" fill="none" stroke="${T.glow}" stroke-opacity=".22" stroke-width="1.5"/>
      <g fill="${T.near}"><path d="M34,520 L40,410 L48,410 L54,520Z"/><circle cx="44" cy="392" r="42"/><circle cx="14" cy="420" r="30"/><circle cx="76" cy="414" r="32"/><circle cx="46" cy="362" r="28"/></g>
      <g fill="${T.near}"><path d="M360,525 L364,445 L370,445 L374,525Z"/><circle cx="368" cy="430" r="30"/><circle cx="392" cy="452" r="24"/><circle cx="344" cy="450" r="22"/></g>`;
  }
  function forest() {
    let t = ""; for (let i = 0; i < 9; i++) { const x = i * 50 - 10 + (i % 2) * 14, h = 260 + (i % 3) * 40; t += `<path d="M${x},${560 - h} L${x - 34},${560 - h + 120} L${x - 18},${560 - h + 116} L${x - 44},${560 - h + 220} L${x - 20},${560 - h + 214} L${x - 50},560 L${x + 50},560 L${x + 20},${560 - h + 214} L${x + 44},${560 - h + 220} L${x + 18},${560 - h + 116} L${x + 34},${560 - h + 120}Z" fill="#0c1f17" opacity="${.5 + (i % 3) * .15}"/>`; }
    return `<path d="M0,380 L400,380 L400,700 L0,700Z" fill="#0a1a13"/>${t}
      <path d="M170,0 L230,0 L300,560 L100,560Z" fill="url(#csBeam)" opacity=".35"/>
      <path d="M0,540 Q100,520 200,530 Q300,520 400,540 L400,700 L0,700Z" fill="#050d09"/>
      <ellipse cx="200" cy="560" rx="120" ry="18" fill="#7ad9a0" opacity=".06"/>
      <g fill="#0c1f17"><circle cx="30" cy="520" r="40"/><circle cx="380" cy="515" r="45"/></g>`;
  }
  function html(o) {
    const p = o.period || "night", forestOn = o.place === "forest", S = forestOn ? ["#02060a", "#06140e", "#0b2418", "#0f2a1c"] : SKY[p], T = TONE[p];
    const lv = Math.max(0, Math.min(1, o.lv || 0)), people = o.people !== false;
    const me = o.rings && o.rings.length ? o.rings : [], tsR = ["#f1c40f", "#f1c40f", "#9b59b6", "#9b59b6"];
    const stars = p === "night" || forestOn ? Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 260}" r="${(i % 3) * .4 + .5}" fill="#fff" opacity="${.3 + (i % 4) * .15}" class="cs-tw" style="--d:${3 + (i % 5)}s"/>`).join("") : "";
    const orb = p === "night" ? `<circle cx="300" cy="110" r="22" fill="#f4f1de"/><circle cx="300" cy="110" r="60" fill="url(#csSun)" opacity=".5"/>`
      : p === "day" ? `<circle cx="320" cy="90" r="30" fill="#fff7d6"/><circle cx="320" cy="90" r="120" fill="url(#csSun)" opacity=".7"/>`
      : `<circle cx="${p === "dawn" ? 90 : 300}" cy="300" r="34" fill="${p === "dawn" ? "#ffe2c2" : "#ffb36b"}"/><circle cx="${p === "dawn" ? 90 : 300}" cy="300" r="150" fill="url(#csSun)" opacity=".6"/>`;
    const fill = forestOn ? "#020604" : "#06060e";
    const ppl = people ? `
      <circle cx="160" cy="520" r="${70 + lv * 60}" fill="url(#csAura)" opacity="${.25 + lv * .6}" class="cs-aura"/>
      <circle cx="252" cy="524" r="70" fill="url(#csAuraB)" opacity=".35" class="cs-aura"/>
      ${rings(252, 555, .8, tsR, "ts", "back")}${o.tsImg ? `<g class="cs-tsimg"><image href="${o.tsImg}" x="197" y="440" width="110" height="128" preserveAspectRatio="xMidYMin slice" mask="url(#csFade)"/></g>` : person(252, 555, .8, "ts", fill)}${rings(252, 555, .8, tsR, "ts", "front")}
      ${rings(160, 552, .95, me, "me", "back")}${person(160, 552, .95, "me", fill)}${rings(160, 552, .95, me, "me", "front")}` : "";
    return `<div class="cs-wrap" style="--lv:${lv.toFixed(3)}"><svg class="cs-svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="csSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${S[0]}"/><stop offset=".45" stop-color="${S[1]}"/><stop offset=".75" stop-color="${S[2]}"/><stop offset="1" stop-color="${S[3]}"/></linearGradient>
        <radialGradient id="csSun"><stop offset="0" stop-color="${T.glow}" stop-opacity=".9"/><stop offset="1" stop-color="${T.glow}" stop-opacity="0"/></radialGradient>
        <radialGradient id="csAura"><stop offset="0" stop-color="#fff2c0" stop-opacity=".9"/><stop offset=".4" stop-color="#f4c96b" stop-opacity=".45"/><stop offset="1" stop-color="#f4c96b" stop-opacity="0"/></radialGradient>
        <radialGradient id="csAuraB"><stop offset="0" stop-color="#bfe9ff" stop-opacity=".7"/><stop offset="1" stop-color="#5fb0ff" stop-opacity="0"/></radialGradient>
        <linearGradient id="csBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9f7ff" stop-opacity=".5"/><stop offset="1" stop-color="#d9f7ff" stop-opacity="0"/></linearGradient>
        <radialGradient id="csFadeG" cx=".5" cy=".4" r=".5"><stop offset=".35" stop-color="#fff"/><stop offset=".75" stop-color="#555"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="csFade" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#csFadeG)"/></mask>
        <filter id="csGlow" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <rect width="400" height="700" fill="url(#csSky)"/>${stars}${forestOn ? "" : orb}
      ${forestOn ? forest() : academy(p)}
      <g class="cs-mist"><ellipse cx="120" cy="${forestOn ? 470 : 380}" rx="180" ry="18" fill="#fff" opacity="${p === "dawn" || forestOn ? .14 : .06}"/><ellipse cx="320" cy="${forestOn ? 500 : 410}" rx="160" ry="14" fill="#fff" opacity="${p === "dawn" || forestOn ? .12 : .05}"/></g>
      ${ppl}
    </svg><div class="cs-motes">${Array.from({ length: 14 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--d:${9 + (i % 5) * 3}s;--dl:${-(i * 1.7)}s;--c:${forestOn || p === "night" ? "#d8ff9c" : p === "day" ? "#fff6d0" : "#ffd2a8"}"></i>`).join("")}</div></div>`;
  }
  const st = document.createElement("style");
  st.textContent = `
  .cs-wrap{position:absolute;inset:0;overflow:hidden}.cs-svg{position:absolute;inset:0;width:100%;height:100%}
  .cs-tw{animation:csTw var(--d) ease-in-out infinite}@keyframes csTw{50%{opacity:.15}}
  .cs-mist{animation:csMist 26s ease-in-out infinite alternate}@keyframes csMist{to{transform:translateX(30px)}}
  .cs-ring{animation:csRing var(--d) ease-in-out var(--dl) infinite;transform-box:fill-box;transform-origin:center}.cs-ring.ts{opacity:.6}.cs-tsimg{animation:csBreath 8s ease-in-out infinite;transform-box:fill-box;transform-origin:center bottom}.paused .cs-tsimg{animation-play-state:paused}
  .cs-ring.me path{opacity:calc(.45 + var(--lv)*.55)}
  @keyframes csRing{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
  .cs-aura{animation:csBreath 8s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes csBreath{50%{transform:scale(1.08)}}
  .cs-motes i{position:absolute;bottom:-10px;width:3px;height:3px;border-radius:50%;background:var(--c);box-shadow:0 0 6px var(--c);opacity:.0;animation:csMote var(--d) linear var(--dl) infinite}
  @keyframes csMote{0%{transform:translateY(0);opacity:0}15%{opacity:.8}100%{transform:translate(20px,-90vh);opacity:0}}
  .paused .cs-ring,.paused .cs-aura,.paused .cs-motes i{animation-play-state:paused}.paused .cs-svg{filter:saturate(.4) brightness(.7)}
  `;
  document.head.appendChild(st);
  const period = () => { const h = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", hour12: false })) % 24; return h >= 5 && h < 9 ? "dawn" : h >= 9 && h < 16 ? "day" : h >= 16 && h < 19 ? "dusk" : "night"; };
  window.CalmScene = { html, period };
})();

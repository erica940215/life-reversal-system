/* 📖 序光書閣的圖：書靈、家具、房間，全部用 SVG 畫。之後有自己的素材，把 ART.img[key] 設成圖片路徑就會換掉 */
window.ART = (() => {
  const ITEMS = {
    f_globe: ["地球儀", "普"], f_oil: ["煤油燈", "普"], f_cup: ["熱可可", "普"], f_plant: ["窗邊盆栽", "普"], f_chair: ["閱讀椅", "普"], f_gramo: ["留聲機", "普"],
    s_cat: ["墨墨貓", "珍", "打翻過三次墨水，堅持是故意的。"], s_owl: ["夜讀鴞", "珍", "越晚越有精神，但會催你睡覺。"], s_fox: ["紙頁狐", "珍", "尾巴是一張張書籤摺成的。"],
    s_bunny: ["燭光兔", "珍", "耳朵尖總是暖的。"], s_bear: ["字典熊", "珍", "抱著一本比自己還重的字典。"], s_worm: ["小書龍", "珍", "本來是書蟲，讀太多就長角了。"],
    s_deer: ["月讀鹿", "華", "角上掛著還沒讀完的句子。"], s_whale: ["琉璃鯨", "華", "在字裡行間游泳。"], s_phoenix: ["標點鳳", "華", "每根羽毛都是一個逗號。"], s_turtle: ["時光龜", "華", "慢慢來，它一定會到。"],
    s_dragon: ["萬卷龍", "仙", "守著書閣最高那層的門。"], s_baize: ["序光白澤", "仙", "通曉萬語，只對天天點燈的人開口。"],
    r_star: ["星象閣樓", "華", "窗外是整片星圖。"], r_green: ["玻璃溫室", "華", "書架邊長滿藤蔓。"], r_sea: ["海底書室", "華", "窗外偶爾有魚游過。"], r_aurora: ["極光書閣", "仙", "極光整夜不散。"], r_dawn: ["破曉書閣", "仙", "天快亮了，燈還沒熄。"]
  };
  const ROOMS = { base: ["#163C46", "#0B2430", "#12313B"], r_star: ["#2A2F63", "#0E1233", "#23284F"], r_green: ["#2F6B57", "#123B33", "#1C4A3F"], r_sea: ["#12708A", "#073248", "#0E4257"], r_aurora: ["#1B6B6A", "#1B1C4B", "#1D2E50"], r_dawn: ["#F0A27A", "#4B3A63", "#5A4560"] };
  const S = { /* 身體色, 肚子色, 耳型, 裝飾 */
    s_cat: ["#39424E", "#E9E2D4", "cat"], s_owl: ["#8A6A4B", "#F0DDBB", "owl"], s_fox: ["#D9783F", "#FFF1DD", "fox"], s_bunny: ["#EFE3D6", "#FFFFFF", "bunny"], s_bear: ["#7B5136", "#D9B48B", "bear"], s_worm: ["#76A86A", "#E6F0C4", "horn"],
    s_deer: ["#B98A5E", "#F6E7CF", "antler"], s_whale: ["#4E8FC0", "#DDF1FA", "whale"], s_phoenix: ["#E0604C", "#FFD98A", "crest"], s_turtle: ["#5C8F7B", "#E8DDB0", "shell"], s_dragon: ["#B5453A", "#FFD27A", "dragon"], s_baize: ["#F4F1EA", "#FFE7A8", "baize"]
  };
  const EAR = {
    cat: c => `<path d="M24 36 26 14 42 26ZM76 36 74 14 58 26Z" fill="${c}"/>`,
    fox: c => `<path d="M20 38 22 8 44 26ZM80 38 78 8 56 26Z" fill="${c}"/><path d="M26 28 27 17 35 25ZM74 28 73 17 65 25Z" fill="#4A2A1B"/><path d="M78 80q22-4 16-30-14 6-20 18Z" fill="${c}"/><path d="M94 50q-7 4-10 9 7 2 11 3Z" fill="#FFF1DD"/>`,
    owl: c => `<path d="M24 34 22 16 42 25ZM76 34 78 16 58 25Z" fill="${c}"/><path d="M18 50q-8 18 4 32ZM82 50q8 18-4 32Z" fill="#6B4F36"/>`,
    bunny: c => `<ellipse cx="38" cy="14" rx="8" ry="20" fill="${c}"/><ellipse cx="62" cy="14" rx="8" ry="20" fill="${c}"/><ellipse cx="38" cy="14" rx="4" ry="13" fill="#F3B79B"/><ellipse cx="62" cy="14" rx="4" ry="13" fill="#F3B79B"/>`,
    bear: c => `<circle cx="28" cy="26" r="10" fill="${c}"/><circle cx="72" cy="26" r="10" fill="${c}"/><circle cx="28" cy="26" r="5" fill="#D9B48B"/><circle cx="72" cy="26" r="5" fill="#D9B48B"/>`,
    horn: c => `<path d="M36 26 32 10 44 23ZM64 26 68 10 56 23Z" fill="#F2C46D"/><path d="M18 56Q0 44 6 66q8 2 14 2ZM82 56q18-12 12 10-8 2-14 2Z" fill="${c}"/>`,
    antler: () => `<path d="M36 26Q28 16 30 2M31 14 20 8M64 26q8-10 6-24M69 14 80 8" stroke="#E9C88F" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="20" cy="9" r="3" fill="#FFF2B8"/><circle cx="80" cy="9" r="3" fill="#FFF2B8"/>`,
    whale: c => `<path d="M80 66q20 2 18-18-8 2-10 8-6-6-12-4Z" fill="${c}"/><path d="M50 22V10M50 12q-10-8-14 2M50 12q10-8 14 2" stroke="#BFE7F7" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    crest: c => `<path d="M50 26Q40 14 46 2q8 8 4 24ZM50 26Q60 16 64 6q2 12-14 20ZM50 26Q34 20 32 8q12 2 18 18Z" fill="#F2B84B"/><path d="M18 52Q-2 50 4 78q14-2 18-10ZM82 52q20-2 14 26-14-2-18-10Z" fill="${c}"/>`,
    shell: () => `<path d="M12 72q2-44 38-46 36 2 38 46Z" fill="#8A6B3E"/><path d="M30 34 40 50 26 66M70 34 60 50 74 66M40 50h20" stroke="#5F4827" stroke-width="3" fill="none"/>`,
    dragon: c => `<path d="M34 26Q22 16 26 2q10 8 16 20ZM66 26Q78 16 74 2 64 10 58 22Z" fill="#F2C46D"/><path d="M16 60Q-6 34 4 26q12 6 22 22ZM84 60q22-26 12-34-12 6-22 22Z" fill="${c}"/>`,
    baize: () => `<path d="M50 26 46 2Q54 8 54 26Z" fill="#F2C46D"/><path d="M24 34Q10 22 14 10q12 6 20 14ZM76 34q14-12 10-24-12 6-20 14Z" fill="#DDE7EC"/><path d="M18 62Q2 60 4 78q10 4 18-2ZM82 62q16-2 14 16-10 4-18-2Z" fill="#CFE3EA"/>`
  };
  /* 樓主造型：圖還沒到之前，用樓主原圖加上光環和冠冕星芒。圖到了把 SKIN 加上代號 */
  Object.entries(GACHA.skin).forEach(([k, [n, d]]) => { ITEMS["n_" + k] = [n, "仙", d]; });
  const skinArt = k => { const c = GACHA.skin[k][2]; return ART.img["n_" + k] ? `<image href="${ART.img["n_" + k]}" width="100" height="100"/>` : `${Array.from({ length: 12 }, (_, i) => `<path d="M50 50 46 3 54 3Z" fill="${c}" opacity="${i % 2 ? .28 : .6}" transform="rotate(${i * 30} 50 50)"/>`).join("")}<circle cx="50" cy="50" r="38" fill="none" stroke="${c}" stroke-width="1.6" opacity=".9"/><circle cx="50" cy="50" r="33" fill="${c}" opacity=".22"/><image href="${ART.img["k_" + k]}" x="7" y="8" width="86" height="86"/>${[[14, 22], [86, 24], [20, 80], [82, 78]].map(([x, y]) => `<path d="m${x} ${y - 6} 1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8Z" fill="#FFF6D8"/>`).join("")}`; };
  const worn = k => k[0] === "n" ? k.slice(2) : k[0] === "k" && ART.worn.includes(k.slice(2)) ? k.slice(2) : null;
  const pic = k => ART.img[k] ? `<image href="${ART.img[k]}" width="100" height="100"/>` : "";
  function spirit(k) {
    const [c, b, e] = S[k], big = e === "owl";
    const crown = k[0] === "k" ? `<path d="M34 25 30 8l11 8 9-13 9 13 11-8-4 17Z" fill="#F2C46D" stroke="#A8661A" stroke-width="1.5" stroke-linejoin="round"/><circle cx="50" cy="18" r="3" fill="#C8402F"/>` : "";
    return `${EAR[e](c)}<ellipse cx="50" cy="56" rx="33" ry="33" fill="${c}"/><ellipse cx="50" cy="68" rx="20" ry="18" fill="${b}"/>
      ${big ? `<circle cx="38" cy="48" r="12" fill="${b}"/><circle cx="62" cy="48" r="12" fill="${b}"/>` : ""}
      <circle cx="38" cy="49" r="5.5" fill="${k === "s_cat" ? "#F2C46D" : "#1D2B30"}"/><circle cx="62" cy="49" r="5.5" fill="${k === "s_cat" ? "#F2C46D" : "#1D2B30"}"/><circle cx="40" cy="47" r="1.8" fill="#fff"/><circle cx="64" cy="47" r="1.8" fill="#fff"/>
      ${big ? `<path d="m46 54 4 7 4-7Z" fill="#E59A3C"/>` : `<path d="M46 57q4 4 8 0" stroke="${k === "s_cat" ? "#E9E2D4" : "#1D2B30"}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`}
      ${crown}<path d="M16 84q18-8 34 0 16-8 34 0v12q-18-7-34 0-16-7-34 0Z" fill="#FBF3E2"/><path d="M50 84v12" stroke="#C9B892" stroke-width="2"/>${badge[k] ? glyph(badge[k], "#A63D26", 24, 82, .13) + glyph(badge[k], "#A63D26", 63, 82, .13) : `<path d="M22 88q12-4 22 0M56 88q12-4 22 0" stroke="#C9B892" stroke-width="1.5" fill="none"/>`}`;
  }
  const F = {
    f_globe: `<path d="M28 92h44M50 92V80" stroke="#A87B43" stroke-width="7" stroke-linecap="round"/><path d="M76 24q16 40-26 56" stroke="#A87B43" stroke-width="5" fill="none"/><circle cx="48" cy="46" r="28" fill="#5FA3B5"/><path d="M34 30q14-8 18 4-4 10-14 8-2 12-8 6-4-10 4-18ZM58 48q12-4 14 4-4 16-14 14-6-10 0-18Z" fill="#8FBF83"/>`,
    f_oil: `<ellipse cx="50" cy="50" rx="36" ry="38" fill="#FFD98A" opacity=".25"/><path d="M34 92h32l-5-14H39Z" fill="#A34A36"/><path d="M38 78q-12-26 4-46h16q16 20 4 46Z" fill="#FFF3CF" opacity=".85"/><path d="M50 72q-12-10 0-28 12 18 0 28Z" fill="#F2953D"/><path d="M40 32q10-24 20 0Z" fill="#A34A36"/>`,
    f_cup: `<path d="M40 30q-6-8 0-16M56 30q-6-8 0-16" stroke="#DCE8E6" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/><path d="M22 40h54v28q0 22-27 22T22 68Z" fill="#E9E2D4"/><path d="M76 48q18 0 14 14-4 10-16 8" stroke="#E9E2D4" stroke-width="6" fill="none"/><ellipse cx="49" cy="41" rx="27" ry="6" fill="#6B4129"/><path d="M22 60h54v7H22Z" fill="#D9583B"/>`,
    f_plant: `<path d="M50 66Q46 40 22 34q2 24 28 32ZM50 62Q50 30 74 18q8 28-24 44ZM50 66q14-16 32-12-8 18-32 12Z" fill="#6FA58A"/><path d="M50 70V36" stroke="#4C7C65" stroke-width="3"/><path d="M30 66h40l-6 28H36Z" fill="#C0704A"/><path d="M27 62h46v8H27Z" fill="#D98659"/>`,
    f_chair: `<path d="M26 20q24-16 48 0v44H26Z" fill="#C25B43"/><path d="M14 46q12-4 14 8v14h44V54q2-12 14-8v34H14Z" fill="#D9705A"/><path d="M28 62h44v12H28Z" fill="#E88D73"/><path d="M22 80v12M78 80v12" stroke="#7B5136" stroke-width="6" stroke-linecap="round"/>`,
    f_gramo: `<path d="M22 72h56v20H22Z" fill="#8A5A3B"/><ellipse cx="50" cy="71" rx="26" ry="6" fill="#1D2B30"/><path d="M58 68Q74 56 58 44" stroke="#D9A441" stroke-width="5" fill="none"/><path d="M62 48Q30 52 16 18 50 2 78 22 76 42 62 48Z" fill="#F2C46D"/><ellipse cx="46" cy="18" rx="31" ry="9" transform="rotate(4 46 18)" fill="#A87426"/>`
  };
  const stars = (n, x, y, w, h, c) => Array.from({ length: n }, (_, i) => `<circle cx="${x + (i * 47 + 13) % w}" cy="${y + (i * 29 + 7) % h}" r="${1 + i % 3 * .5}" fill="${c}"/>`).join("");
  /* 主題與月份圖示（100×100） */
  const G = {
    office: '<path d="M20 30h24l6 8h30v40H20Z"/>', hr: '<circle cx="50" cy="36" r="15"/><path d="M22 80q4-26 28-26t28 26Z"/>', meeting: '<path d="M18 24h64v40H50L34 80V64H18Z"/>', finance: '<path d="M50 18a32 32 0 1 0 .1 0Zm-4 12h8v6q8 2 9 9h-9q-4-4-8 0 0 4 8 5 11 3 9 12-2 6-9 7v6h-8v-6q-8-2-9-10h9q4 5 8 1 0-4-8-5-10-3-9-12 2-5 9-7Z" fill-rule="evenodd"/>',
    logistics: '<path d="M50 16 82 32v36L50 84 18 68V32Zm0 8L30 34l20 10 20-10ZM46 51 26 41v22l20 10Z" fill-rule="evenodd"/>', marketing: '<path d="M18 42h18l36-20v56L36 60H18ZM78 42q10 8 0 16ZM28 64h12l5 18H33Z"/>', dining: '<path d="M16 66q2-34 34-34t34 34ZM46 24h8v8h-8ZM12 70h76v8H12Z"/>', travel: '<path d="m14 54 72-32-20 60-16-22-18 12 2-18Z"/>',
    customer: '<path d="M50 82Q14 56 20 36q8-18 30-2 22-16 30 2 6 20-30 46Z"/>', manufacturing: '<path d="m44 14h12l3 11 9 4 10-6 8 9-6 10 4 8 10 3v10l-11 3-4 9 6 10-9 8-10-6-8 4-3 10H45l-3-11-9-4-10 6-8-9 6-9-4-9-10-3V43l11-3 4-8-6-10 9-8 10 6 6-3Zm6 22a14 14 0 1 0 .1 0Z" fill-rule="evenodd"/>', facilities: '<path d="M22 84V24l32-10v70Zm36 0V36l20 8v40ZM30 32v8h8v-8Zm0 16v8h8v-8Zm0 16v8h8v-8Z" fill-rule="evenodd"/>', legal: '<path d="M46 14h8v8l26 6-2 6-4-1 12 25q-12 12-24 0l10-27-18-4v48h14v7H32v-7h14V27l-18 4 10 27q-12 12-24 0l12-25-4 1-2-6 26-6Z"/>',
    m1: '<path d="M46 12h8v76h-8ZM14 34l4-7 66 38-4 7ZM80 27l4 7-66 38-4-7Z"/>', m2: '<path d="M16 28h68v46H16Zm6 6 28 20 28-20Z" fill-rule="evenodd"/>', m3: '<path d="M47 84V50Q20 50 18 24q28 0 32 20 6-24 32-24-2 28-29 30v34Z"/>', m4: '<circle cx="50" cy="28" r="14"/><circle cx="71" cy="43" r="14"/><circle cx="63" cy="68" r="14"/><circle cx="37" cy="68" r="14"/><circle cx="29" cy="43" r="14"/>', m5: '<circle cx="50" cy="50" r="13"/><path d="M47 12h6v16h-6ZM47 72h6v16h-6ZM12 47h16v6H12ZM72 47h16v6H72Z"/>', m6: '<path d="M50 14q30 32 22 52-8 20-22 20T28 66q-8-20 22-52Z"/>',
    m7: '<path d="M12 62q12-34 40-38 24 0 26 22-10-10-20-2-6 10 6 18 12 6 24 0v16H12Z"/>', m8: '<path d="m50 12 11 26 28 2-22 18 8 28-25-16-25 16 8-28L11 40l28-2Z"/>', m9: '<circle cx="50" cy="50" r="34"/>', m10: '<path d="m50 12 8 18 14-6-4 18 18 4-14 12 6 12-22-2-2 20h-8l-2-20-22 2 6-12-14-12 18-4-4-18 14 6Z"/>', m11: '<path d="M44 12h12v8h10l6 14v36l-6 14H34l-6-14V34l6-14h10Z"/>', m12: '<path d="m50 10 18 24h-9l17 22h-10l18 22H55v12H45V78H16l18-22H24l17-22h-9Z"/>'
  };
  const glyph = (k, c, x = 0, y = 0, z = 1) => `<g fill="${c}" transform="translate(${x} ${y}) scale(${z})">${G[k]}</g>`;
  const KEYS = Object.keys(TOWER.t), badge = {};
  const LOOK = { office: ["#EDE6F2", "#FFFFFF", "fox"], hr: ["#8FA0BF", "#EEF2FA", "owl"], meeting: ["#D9A441", "#FFF0C8", "bear"], finance: ["#2F3440", "#6B6F7C", "cat"], logistics: ["#9A6B45", "#E9CBA2", "bear"], marketing: ["#E0604C", "#FFE0B8", "crest"], dining: ["#DDE6EE", "#FFFFFF", "cat"], travel: ["#5B8FC7", "#E1F0FA", "whale"], customer: ["#3F6B63", "#DCE6C8", "shell"], manufacturing: ["#A34A36", "#F2C48A", "dragon"], facilities: ["#B58A4E", "#F3E3C6", "crest"], legal: ["#EDEBE2", "#FFE7A8", "baize"] };
  KEYS.forEach(k => {
    const [n, d, a, b, c, e] = TOWER.t[k]; S["k_" + k] = S["b_" + k] = LOOK[k]; badge["k_" + k] = badge["b_" + k] = k; ITEMS["k_" + k] = [n, "樓主", d];
    [[a, "普"], [b, "普"], [c, "珍"], [e, "華"]].forEach(([x, q], i) => { ITEMS[`d_${k}${i + 1}`] = [x, q]; badge[`d_${k}${i + 1}`] = k; });
  });
  const MC = [["#DCE9F2", "#FFFFFF", "bunny"], ["#D98CA0", "#FFE9EC", "cat"], ["#86B86B", "#F0F6D6", "horn"], ["#F0B3C4", "#FFF4F6", "fox"], ["#E3C24A", "#FFF8D0", "owl"], ["#6F93B8", "#E4EEF6", "shell"], ["#4BA3B5", "#DDF4F4", "whale"], ["#5A5FA8", "#E6E4FA", "crest"], ["#E8D9A8", "#FFFBEA", "bunny"], ["#C9572E", "#FFE0B4", "fox"], ["#7C8790", "#ECEBE4", "owl"], ["#B23A3A", "#FFFFFF", "antler"]];
  TOWER.m.forEach(([n, d, f], i) => { const m = i + 1; S[`m_${m}a`] = MC[i]; badge[`m_${m}a`] = badge[`m_${m}b`] = "m" + m; ITEMS[`m_${m}a`] = [n, "仙", d + `（${m} 月限定）`]; ITEMS[`m_${m}b`] = [f, "華", `${m} 月限定擺飾。`]; });
  /* 還沒有專屬素材的珍藏：先用主題徽章 */
  function emblem(k) {
    const q = ITEMS[k][1], g = badge[k], c = RC[q], v = /2$/.test(k);
    const b = q === "普" ? (v ? `<rect x="12" y="12" width="76" height="76" rx="16" fill="${c}"/><rect x="19" y="19" width="62" height="62" rx="11" fill="#FBF3E2"/>` : `<circle cx="50" cy="50" r="40" fill="${c}"/><circle cx="50" cy="50" r="33" fill="#FBF3E2"/>`)
      : q === "珍" ? `<path d="M50 6 88 28v44L50 94 12 72V28Z" fill="${c}"/><path d="M50 15 80 32v36L50 85 20 68V32Z" fill="#FBF3E2"/>`
      : `<path d="m50 2 11 12 16-3 4 16 15 7-6 15 6 16-15 7-4 16-16-3-11 13-11-13-16 3-4-16-15-7 6-16-6-15 15-7 4-16 16 3Z" fill="${c}"/><circle cx="50" cy="50" r="31" fill="#FFF3CF"/>`;
    return b + glyph(g, q === "華" ? "#A8661A" : "#1D2B30", 27, 27, .46);
  }
  /* 窗外季節 */
  function weather(s) {
    const dots = (n, f) => Array.from({ length: n }, (_, i) => f(26 + (i * 37) % 78, 30 + (i * 53) % 82, i)).join("");
    if (s === "rain") return dots(16, (x, y) => `<path d="M${x} ${y}l-3 9" stroke="#BFE1F0" stroke-width="1.4" opacity=".75"/>`);
    if (s === "summer") return dots(9, (x, y) => `<circle cx="${x}" cy="${y}" r="2" fill="#E8F59A"/><circle cx="${x}" cy="${y}" r="5" fill="#E8F59A" opacity=".25"/>`);
    if (s === "maple") return dots(8, (x, y, i) => `<path d="m${x} ${y}l3 -4 1 4 4 -1 -3 3 3 3 -4 -1 -1 4 -3 -4 -4 1 3 -3 -3 -3 4 1Z" fill="${i % 2 ? "#E0703A" : "#C8402F"}" transform="rotate(${i * 40} ${x} ${y})"/>`);
    if (s === "snow") return dots(18, (x, y, i) => `<circle cx="${x}" cy="${y}" r="${1.2 + i % 3 * .6}" fill="#fff"/>`) + `<path d="M22 108q22-8 44-2t42-4v14H22Z" fill="#EAF2F5"/>`;
    return "";
  }
  function egg(c) { return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 10C30 10 20 44 20 62a30 30 0 0 0 60 0c0-18-10-52-30-52Z" fill="#FBF3E2"/><path d="M22 58q14-8 28 0t28 0" stroke="${c}" stroke-width="7" fill="none"/><circle cx="38" cy="38" r="5" fill="${c}"/><circle cx="62" cy="80" r="4" fill="${c}"/></svg>`; }
  function view(r) { /* 窗外 86×92，左上角 (22,24) */
    if (r === "r_sea") return `<path d="M40 92q-6-16 4-28M96 112q6-20-4-34" stroke="#3FA58C" stroke-width="5" fill="none"/><path d="M56 58q10-8 20 0-10 8-20 0l-7-6v12ZM82 84q6-5 12 0-6 5-12 0l-5-4v8Z" fill="#F2A65A"/>${stars(6, 30, 34, 70, 70, "#BFEAF5")}`;
    if (r === "r_aurora") return `<path d="M22 62q22-30 44-8t42-18v22q-22 18-42-2T22 84Z" fill="#62E0B4" opacity=".65"/><path d="M22 46q26-16 46 0t40-10v12q-24 14-42 0T22 60Z" fill="#B78CF0" opacity=".55"/>${stars(8, 26, 28, 78, 40, "#fff")}`;
    if (r === "r_dawn") return `<circle cx="66" cy="96" r="20" fill="#FFE3A3"/><path d="M22 98q22-14 44-2t42-6v28H22Z" fill="#7A5A7B"/>`;
    if (r === "r_green") return `<path d="M22 116q10-40 26-20 8-36 24-6 16-24 36 4v22Z" fill="#1B5443"/><circle cx="88" cy="44" r="9" fill="#FFF3CF"/>`;
    if (r === "r_star") return `${stars(16, 26, 28, 78, 84, "#FFE9B0")}<path d="m34 44 18 12 20-8 14 18-20 22" stroke="#9FB0FF" stroke-width="1.2" fill="none"/>`;
    return `<circle cx="86" cy="48" r="12" fill="#FFF0C2"/><circle cx="80" cy="45" r="11" fill="#1B4650"/>${stars(9, 26, 28, 60, 56, "#DCEBE8")}<path d="M22 100q20-16 40-4t46-6v26H22Z" fill="#0A1F29"/>`;
  }
  const RC = { 凡: "#5FAE78", 普: "#4F8FD0", 珍: "#9B6BD6", 華: "#E39A2D", 仙: "#D9483B" };
  /* 書閣一景。books：這層的 50 格（null＝還沒學）；lit：今天點燈了沒 */
  function scene({ room = "base", lit, books, spirit: sp, furn = [], season = "" }) {
    const [a, b, wall] = ROOMS[room] || ROOMS.base, W = 360, dark = "#0A1E26";
    let bk = "";
    for (let i = 0; i < 50; i++) {
      const row = Math.floor(i / 17), col = i % 17, x = 128 + col * 12.6, base = 74 + row * 58, h = 34 + (i * 7) % 13, w = books[i];
      bk += w ? `<g class="bk" data-i="${i}" role="button" tabindex="-1" aria-label="${w.word}"><rect x="${x}" y="${base - 46}" width="12.6" height="46" fill="transparent"/><rect x="${x + .8}" y="${base - h}" width="11" height="${h}" rx="1.5" fill="${RC[w.tier]}"/><path d="M${x + .8} ${base - h + 7}h11M${x + .8} ${base - 8}h11" stroke="#FBF3E2" stroke-opacity=".6" stroke-width="1.6"/></g>`
        : `<rect x="${x + 1.6}" y="${base - h}" width="9.4" height="${h}" rx="1.5" fill="none" stroke="#fff" stroke-opacity=".13"/>`;
    }
    const at = (k, x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${worn(k) ? skinArt(worn(k)) : pic(k) || (S[k] ? spirit(k) : F[k] || emblem(k))}</g>`;
    return `<svg viewBox="0 0 ${W} 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${lit ? "書閣的燈亮著" : "書閣的燈還沒點"}">
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient><radialGradient id="glow"><stop stop-color="#FFD98A" stop-opacity=".75"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient></defs>
      <rect width="${W}" height="290" fill="${wall}"/><rect x="18" y="20" width="94" height="100" rx="47" fill="#6B4630"/><clipPath id="win"><rect x="23" y="25" width="84" height="90" rx="42"/></clipPath><g clip-path="url(#win)"><rect x="22" y="24" width="86" height="92" fill="url(#sky)"/>${view(room)}${weather(season)}<path d="M65 24v92M22 72h86" stroke="#6B4630" stroke-width="3.5"/></g>
      <rect x="120" y="14" width="230" height="188" rx="5" fill="#6B4630"/><rect x="126" y="20" width="218" height="176" fill="${dark}"/><path d="M126 76h218M126 134h218M126 192h218" stroke="#8A5F40" stroke-width="5"/>${bk}
      ${room === "r_green" ? `<path d="M120 14q-10 30 4 52-12 24 2 48M350 14q10 40-4 70" stroke="#6FA58A" stroke-width="4" fill="none"/><path d="M118 40l-9-5 4 10ZM122 88l-10-3 5 9ZM350 54l8-7-1 11Z" fill="#8FC7A5"/>` : ""}
      ${lit ? `<circle cx="76" cy="188" r="112" fill="url(#glow)"/>` : ""}
      <rect y="232" width="${W}" height="58" fill="#8A5A3B"/><rect y="232" width="${W}" height="7" fill="#A87349"/>
      <g><path d="M62 234h30l-4-7H66Z" fill="#B98A3E"/><path d="M77 228V190" stroke="#B98A3E" stroke-width="4"/><path d="M50 192q4-28 27-28t27 28Z" fill="${lit ? "#3F8F72" : "#2B5A4C"}"/>${lit ? `<path d="M54 192h46l-6 5H60Z" fill="#FFE9B0"/>` : ""}</g>
      ${furn[0] ? at(furn[0], 4, 182, .56) : ""}${furn[1] ? at(furn[1], 214, 178, .6) : ""}${furn[2] ? at(furn[2], 288, 178, .6) : ""}
      ${sp ? at(sp, 112, 154, .9) : `<path d="M122 238q20-9 38 0 18-9 38 0v-9q-20-8-38 0-18-8-38 0Z" fill="#FBF3E2"/>`}
    </svg>`;
  }
  function icon(k, plain) {
    if (!plain && GACHA.skin[worn(k)]) return `<svg viewBox="0 0 100 100" aria-hidden="true">${skinArt(worn(k))}</svg>`;
    if (ART.img[k]) return `<img src="${ART.img[k]}" alt="" loading="lazy">`;
    const w = s => `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`;
    if (S[k]) return w(spirit(k)); if (F[k]) return w(F[k]); if (badge[k]) return w(emblem(k));
    if (ROOMS[k]) return `<svg viewBox="18 20 94 100" aria-hidden="true"><defs><linearGradient id="g${k}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${ROOMS[k][1]}"/><stop offset="1" stop-color="${ROOMS[k][0]}"/></linearGradient><clipPath id="c${k}"><rect x="23" y="25" width="84" height="90" rx="42"/></clipPath></defs><rect x="18" y="20" width="94" height="100" rx="47" fill="#A87349"/><g clip-path="url(#c${k})"><rect x="22" y="24" width="86" height="92" fill="url(#g${k})"/>${view(k)}</g></svg>`;
    if (k === "ink") return w(`<path d="M34 34h32v12q18 8 18 26 0 20-34 20T16 72q0-18 18-26Z" fill="#2F6F86"/><path d="M22 70q28-10 56 0 0 16-28 16T22 70Z" fill="#12313B"/><path d="M32 20h36v16H32Z" fill="#B98A3E"/>`);
    if (k === "shard") return w(`<path d="M28 14h40L58 40l14 8-10 38-12-8-18 10 6-34-14-10Z" fill="#F2C46D"/>`);
    if (k === "ticket") return w(`<path d="M30 8h40v84L50 74 30 92Z" fill="#D9583B"/><path d="M38 22h24M38 34h24" stroke="#FBF3E2" stroke-width="5"/>`);
    if (k === "theme") return w(`<path d="M14 26h72v14q-10 10 0 20v14H14V60q10-10 0-20Z" fill="#4F8F7B"/><path d="M50 34l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="#FBF3E2"/>`);
    if (G[k]) return w(glyph(k, "currentColor"));
    if (k === "hint") return w(`<rect x="22" y="12" width="56" height="76" rx="6" fill="#FBF3E2"/><path d="M50 26q-18 0-16 18 1 7 8 12v8h16v-8q7-5 8-12 2-18-16-18ZM43 70h14" fill="#F2C46D" stroke="#B98A3E" stroke-width="3"/>`);
    return w(`<path d="M50 12Q26 44 34 62q6 14 16 14t16-14Q74 44 50 12Z" fill="#F2953D"/><path d="M50 40q-10 14-6 24 2 6 6 6t6-6q4-10-6-24Z" fill="#FFF0C2"/><path d="M26 80h48v10H26Z" fill="#B98A3E"/>`);
  }
/* 錯題怪：肚子上寫的就是牠的陷阱。[名字, 形狀, 顏色, 肚子字, 牠的招式] */
  const MONS = {
    prep: ["介系詞史萊姆", "blob", "#5FB08A", "in", "把 in、on、at 黏成一團，讓你分不清。"], pos: ["詞性變形蟲", "spike", "#D98A3D", "-ly", "同一個字換四種尾巴來騙你。"],
    tense: ["時差鐘怪", "clock", "#6F8FD0", "-ed", "把昨天、今天、明天攪在一起。"], voice: ["倒立幽靈", "ghost", "#A88BD6", "be", "讓你搞不清楚是誰做、誰被做。"],
    conj: ["斷橋蟹", "crab", "#D9705A", "but", "專拆兩句話中間的橋。"], pron: ["無名面具", "mask", "#C9B892", "his", "把每個人的名字都偷走。"],
    rel: ["關係藤", "vine", "#4F9A6B", "who", "一句纏一句，越讀越長。"], comp: ["比較巨人", "tall", "#8E7A66", "-er", "永遠要比別人大一點。"],
    part: ["雙頭分詞獸", "twin", "#CF6F9C", "-ing", "一頭喊 -ing，一頭喊 -ed。"], vocab: ["近義狐影", "spike", "#B9604A", "≈", "變成長得很像的字。"],
    word: ["遺忘霧", "ghost", "#7F99A3", "?", "昨天背的字，今天就被牠吃掉。"], L2: ["回音蝠", "bat", "#6C63A8", "Wh-", "重複題目裡的字，引你選錯。"],
    L3: ["碎念鸚", "bat", "#3F9FA8", "…", "話很多，重點只講一次。"], R: ["迷宮書蟲", "vine", "#B58A3C", "¶", "把答案藏在第三段。"]
  };
  function monster(k) {
    if (ART.img["x_" + k]) return `<img src="${ART.img["x_" + k]}" alt="" loading="lazy">`;
    const [, sh, c, t] = MONS[k], eye = (x, y, r = 6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FBF3E2"/><circle cx="${x + 1}" cy="${y + 1}" r="${r * .5}" fill="#1D2B30"/>`;
    const B = {
      blob: `<path d="M10 84Q6 34 50 22q44 12 40 62-10 8-20 0-10 8-20 0-10 8-20 0-10 8-20 0Z" fill="${c}"/><path d="M26 44q6-10 16-12" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      spike: `<path d="m50 10 9 14 15-8 1 17 17 2-8 15 12 13-16 7 1 17-17-1-9 11-11-10-16 4-1-17-17-5 10-14-9-15 17-4 1-17 15 7Z" fill="${c}"/>`,
      clock: `<path d="M24 90 34 76M76 90 66 76M30 16 18 28M70 16l12 12" stroke="${c}" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="52" r="36" fill="${c}"/><path d="M50 20v7M50 77v7M18 52h7M75 52h7" stroke="#FBF3E2" stroke-width="4"/>`,
      ghost: `<path d="M16 90V50Q18 14 50 14t34 36v40l-11-9-12 9-11-9-11 9-12-9Z" fill="${c}"/>`,
      crab: `<path d="M22 46Q4 38 8 18q14 2 14 12M78 46q18-8 14-28-14 2-14 12M22 76 10 88M34 82l-6 12M78 76l12 12M66 82l6 12" stroke="${c}" stroke-width="8" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="58" rx="36" ry="28" fill="${c}"/>`,
      mask: `<path d="M16 18q34-12 68 0 4 52-34 74Q12 70 16 18Z" fill="${c}"/>`,
      vine: `<path d="M14 88q-8-30 20-28t22-20-16-18M86 88q8-26-12-34" stroke="${c}" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="50" cy="50" r="29" fill="${c}"/><path d="M36 22q-14-12-4-18 10 4 4 18ZM66 24q14-14 4-20-10 6-4 20Z" fill="${c}"/>`,
      tall: `<path d="M24 92V30Q26 6 50 6t26 24v62H58V80H42v12Z" fill="${c}"/><path d="M24 48 8 70M76 48l16 22" stroke="${c}" stroke-width="10" stroke-linecap="round"/>`,
      twin: `<circle cx="30" cy="34" r="21" fill="${c}"/><circle cx="70" cy="34" r="21" fill="${c}"/><path d="M16 90q-4-44 34-44t34 44Z" fill="${c}"/><circle cx="26" cy="30" r="6" fill="#FBF3E2"/><circle cx="74" cy="30" r="6" fill="#FBF3E2"/><circle cx="27" cy="31" r="3" fill="#1D2B30"/><circle cx="73" cy="31" r="3" fill="#1D2B30"/><path d="M28 43h9M63 43h9" stroke="#1D2B30" stroke-width="2.5" stroke-linecap="round"/>`,
      bat: `<path d="M30 48Q10 26 2 40q8 6 4 20 10-4 14 8 8-8 16-2ZM70 48q20-22 28-8-8 6-4 20-10-4-14 8-8-8-16-2Z" fill="${c}"/><path d="M30 30 32 10l14 14ZM70 30 68 10 54 24Z" fill="${c}"/><ellipse cx="50" cy="52" rx="26" ry="32" fill="${c}"/>`
    }[sh];
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${B}${sh === "twin" ? "" : eye(38, 42) + eye(62, 42)}<text x="50" y="${sh === "twin" ? 78 : 72}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="19" fill="#FBF3E2">${t}</text></svg>`;
  }
  /* 素材：img/toeic/<代號>.webp。樓主（k_ 開頭）的圖到了就把 KEEPER 改成 true */
  const img = {}, KEEPER = true, has = [...Object.keys(ITEMS).filter(k => "dm".includes(k[0]) || (k[0] === "k" && KEEPER)), ...Object.keys(S).filter(k => k[0] === "s"), ...Object.keys(MONS).map(k => "x_" + k), "chest0", "chest1", "ink", "shard", "hint", "lamp", "ticket", "theme"];
  has.forEach(k => { img[k] = `img/toeic/${k}.webp`; });
  return { ITEMS, RC, MONS, monster, scene, icon, img, egg, LOOK, worn: [] };
})();

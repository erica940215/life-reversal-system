/* 📐 序光格式：不用 AI 也能做出完整題卡的固定格式
   ‧ 自己照格式寫，或把「AI 提示詞」貼到任何免費的 AI 聊天（ChatGPT、Claude、Gemini App…）連同講義／照片，讓它輸出這個格式再貼回來
   ‧ 也支援兩欄表格（Excel／Google 試算表複製、Quizlet 匯出、「名詞<Tab>解釋」）
   ‧ 匯出：任何一份資料都能匯出成這個格式，可以修改後重新匯入、分享給別人
   給 kb.js 用：window.KBFormat = { isFormat, isTable, parse, tableToText, exportText, EXAMPLE, PROMPT } */
(function () {
  const DEF_LV = { flash: 1, cloze: 1, tf: 1, mcq: 2, analogy: 2, match: 3, compare: 3, order: 4, short: 5 };
  const N = s => String(s || "").replace(/：/g, ":").replace(/｜/g, "|").replace(/　/g, " ");
  const KEY = /^(Q|問|問題|A|答|答案|填空|英文選擇|選擇|是非|配對|排序|排順序|比喻題|比較|簡答|解析|參考|參考答案|詞彙|單字|術語)\s*(?:\|\s*L?([1-5]))?\s*:\s*(.*)$/i;
  const FIELD = /^(重點|說明|比喻|關鍵詞|關鍵字|原文)\s*:\s*(.*)$/;
  const TRUE = /\s*(?:⭕|○|✓|✔|[(（]\s*(?:O|對|是|T)\s*[)）]|\s(?:O|T|True))\s*$/, FALSE = /\s*(?:❌|✗|✘|[(（]\s*(?:X|錯|否|F)\s*[)）]|\s(?:X|F|False))\s*$/;
  const MARK = /\s*(?:✓|✔|\(\*\)|（\*）|←\s*正解|\[正解\]|（正解）|\(正解\))\s*$/;

  function isFormat(t) { const s = N(t); return /^###\s+\S/m.test(s) && (/^(Q|問|填空|選擇|是非|配對|排序|比喻題|比較|簡答)\s*(\|\s*L?[1-5])?\s*:/m.test(s) || /^重點\s*:/m.test(s)); }
  function isTable(t) {
    const ls = String(t || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean); if (ls.length < 3) return false;
    return ls.filter(l => l.split("\t").length === 2 && l.split("\t").every(c => c.trim())).length / ls.length >= 0.7;
  }
  /* 兩欄表格 → 「名詞：解釋」，交給快速模式 */
  const tableToText = t => String(t).split(/\r?\n/).map(l => { const c = l.split("\t"); return c.length >= 2 ? `${c[0].trim()}：${c.slice(1).join(" ").trim()}` : l; }).join("\n");

  function parse(text) {
    const out = { subject: "", title: "", points: [], warn: [] }; let sec = "", pt = null, card = null, lastField = null;
    const newPoint = (title, lv) => { pt = { section: sec || "重點", title: title.slice(0, 60), level: lv || 0, summary: "", analogy: "", key_terms: [], excerpt: "", cards: [] }; out.points.push(pt); card = null; lastField = null; };
    const ensure = () => { if (!pt) newPoint(sec || out.title || "重點"); };
    const add = (type, lv, data) => { ensure(); card = { type, level: lv ? Number(lv) : 0, data }; pt.cards.push(card); lastField = null; return card; };
    String(text || "").replace(/\r/g, "").split("\n").forEach((raw, no) => {
      const l = N(raw).trim(); if (!l) return;
      let m;
      if ((m = /^#\s*科目\s*:\s*(.+)$/.exec(l))) { out.subject = m[1].trim(); return; }
      if ((m = /^#\s*標題\s*:\s*(.+)$/.exec(l))) { out.title = m[1].trim(); return; }
      if ((m = /^###\s*(.+?)\s*(?:\|\s*L?([1-5]))?\s*$/.exec(l))) { newPoint(m[1].trim(), Number(m[2]) || 0); return; }
      if ((m = /^##\s*(?:章節\s*:)?\s*(.+)$/.exec(l))) { sec = m[1].trim(); pt = null; card = null; return; }
      if (/^#\s/.test(l)) { if (!out.title) out.title = l.replace(/^#\s*/, ""); return; }
      if ((m = FIELD.exec(l)) && pt && !card) {
        const k = m[1], v = m[2].trim();
        if (k === "重點" || k === "說明") { pt.summary += (pt.summary ? "\n" : "") + v; lastField = "summary"; }
        else if (k === "比喻") { pt.analogy = v; lastField = "analogy"; }
        else if (k === "原文") { pt.excerpt = v; lastField = "excerpt"; }
        else pt.key_terms = v.split(/[,，、;；]/).map(x => x.trim()).filter(Boolean).slice(0, 8);
        return;
      }
      if ((m = KEY.exec(l))) {
        const k = m[1].toLowerCase(), lv = m[2], v = m[3].trim();
        if (k === "q" || k === "問" || k === "問題") return void add("flash", lv, { q: v, a: "" });
        if (k === "a" || k === "答" || k === "答案") { if (card && card.type === "flash") { card.data.a = v; lastField = "a"; } else out.warn.push(`第 ${no + 1} 行：「答」前面要先有「Q」`); return; }
        if (k === "填空") { if (!/\{\{.+?\}\}/.test(v)) out.warn.push(`第 ${no + 1} 行：填空要用 {{ }} 把答案包起來`); return void add("cloze", lv, { text: v }); }
        if (k === "選擇") return void add("mcq", lv, { q: v, o: [], ans: -1 });
        /* 🇬🇧 全英文選擇題：要先把同一個知識點的「英→中」專有名詞考過，才會出現 */
        if (k === "英文選擇") return void add("mcq", lv || 3, { q: v, o: [], ans: -1, lang: "en" });
        /* 🔤 專有名詞中英對照：「詞彙：English = 中文｜一句英文定義」→ 英→中 問答卡 */
        if (k === "詞彙" || k === "單字" || k === "術語") {
          const [pair2, def] = v.split("|").map(x => x.trim()), [en, zh] = (pair2 || "").split(/\s*=\s*/);
          if (!en || !zh) { out.warn.push(`第 ${no + 1} 行：詞彙要寫成「English = 中文」`); return; }
          ensure(); if (!pt.key_terms.includes(en)) pt.key_terms.push(en);
          return void add("flash", lv || 1, { q: en, a: zh + (def ? "\n" + def : ""), lang: "vocab" });
        }
        if (k === "是非") { const t = TRUE.test(v) ? true : FALSE.test(v) ? false : null; if (t === null) out.warn.push(`第 ${no + 1} 行：是非題最後要標 ⭕ 或 ❌`); return void add("tf", lv, { s: v.replace(TRUE, "").replace(FALSE, "").trim(), t }); }
        if (k === "配對") { const c = add("match", lv, { q: "", pairs: [] }); v.split("|").forEach(x => pair(c, x)); if (!c.data.pairs.length) c.data.q = v; return; }
        if (k === "排序" || k === "排順序") { const items = v.split(/\s*(?:>|→|➜|->)\s*/).map(x => x.trim()).filter(Boolean); return void add("order", lv, items.length >= 2 ? { q: "", items } : { q: v, items: [] }); }
        if (k === "比喻題") { const [a, rest] = v.split(/\s*(?:=>|⇒|→)\s*/); const o = (rest || "").split("|").map(x => x.trim()).filter(Boolean); return void add("analogy", lv, { analogy: (a || "").trim(), o, ans: 0 }); }
        if (k === "比較") { const cols = v.split(/\s*(?:\bvs\.?\b|VS|\|)\s*/i).map(x => x.trim()).filter(Boolean); return void add("compare", lv, { q: `比較 ${cols.join(" 和 ")}`, cols, rows: [] }); }
        if (k === "簡答") return void add("short", lv, { q: v, points: [], model: "" });
        if (k === "解析") { if (card) { card.data.why = v; lastField = "why"; } return; }
        if (k.startsWith("參考")) { if (card && card.type === "short") { card.data.model = v; lastField = "model"; } return; }
      }
      if ((m = /^(?:[-*•‧·]|\d{1,2}[.)、])\s*(.+)$/.exec(l))) {
        const v = m[1].trim();
        if (card) {
          const d = card.data;
          if (card.type === "mcq") { const ok = MARK.test(v); d.o.push(v.replace(MARK, "").trim()); if (ok) d.ans = d.o.length - 1; return; }
          if (card.type === "match") return void pair(card, v);
          if (card.type === "order") return void d.items.push(v);
          if (card.type === "analogy") { const ok = MARK.test(v); d.o.push(v.replace(MARK, "").trim()); if (ok) d.ans = d.o.length - 1; return; }
          if (card.type === "compare") { const c = v.split("|").map(x => x.trim()); if (c.length >= 2) d.rows.push({ d: c[0], v: c.slice(1) }); return; }
          if (card.type === "short") return void d.points.push(v);
          if (card.type === "flash") { d.a += (d.a ? "\n" : "") + "• " + v; return; }
        }
        if (pt) { pt.summary += (pt.summary ? "\n" : "") + "• " + v; return; }
      }
      /* 接續上一行（多行的答案、重點、參考答案） */
      if (card && lastField && card.data[lastField] != null) { card.data[lastField] += "\n" + l; return; }
      if (card && card.type === "flash" && card.data.a) { card.data.a += "\n" + l; return; }
      if (pt && lastField && !card) { pt[lastField] += "\n" + l; return; }
      if (pt && !card) { pt.summary += (pt.summary ? "\n" : "") + l; return; }
      out.warn.push(`第 ${no + 1} 行看不懂，略過：${l.slice(0, 20)}`);
    });
    function pair(c, x) { const p = x.split(/\s*(?:=|→|->|⇒|:)\s*/); if (p.length >= 2 && p[0].trim() && p[1].trim()) c.data.pairs.push({ l: p[0].trim(), r: p.slice(1).join(" ").trim() }); }
    /* 檢查、補上預設值 */
    out.points.forEach(p => {
      p.cards = p.cards.filter(c => {
        const d = c.data; c.level = c.level || DEF_LV[c.type] || 1;
        if (c.type === "flash") return d.q && d.a;
        if (c.type === "cloze") return /\{\{.+?\}\}/.test(d.text || "");
        if (c.type === "mcq") return d.q && d.o.length >= 2 && d.ans >= 0;
        if (c.type === "analogy") return d.analogy && d.o.length >= 2 && d.ans >= 0;
        if (c.type === "tf") return d.s && typeof d.t === "boolean";
        if (c.type === "match") { if (!d.q) d.q = "把左右配成一對"; return d.pairs.length >= 2; }
        if (c.type === "order") { if (!d.q) d.q = `依序排出「${p.title}」的步驟`; return d.items.length >= 2; }
        if (c.type === "compare") return d.cols.length >= 2 && d.rows.length && d.rows.every(r => r.v.length === d.cols.length);
        if (c.type === "short") return d.q && d.points.length;
        return false;
      });
      if (!p.level) p.level = p.cards.length ? Math.round(p.cards.reduce((a, c) => a + c.level, 0) / p.cards.length) : 1;
      if (!p.summary) p.summary = p.cards.map(c => c.data.a || c.data.why || c.data.model || "").filter(Boolean)[0] || p.title;
      if (!p.excerpt) p.excerpt = p.summary;
    });
    out.points = out.points.filter(p => p.cards.length || p.summary);
    return out;
  }

  /* 匯出：一份資料 → 序光格式文字 */
  function exportText(src, points, cardsOf) {
    const L = [`# 科目：${src.subject}`, `# 標題：${src.title}`, ""]; let sec = null;
    points.forEach(p => {
      if (p.section !== sec) { sec = p.section; L.push(`## ${sec || "重點"}`, ""); }
      L.push(`### ${p.title}｜L${p.level}`);
      if (p.summary) L.push(`重點：${p.summary.replace(/\n/g, "\n")}`);
      if (p.analogy) L.push(`比喻：${p.analogy}`);
      if ((p.key_terms || []).length) L.push(`關鍵詞：${p.key_terms.join("、")}`);
      cardsOf(p.id).forEach(c => {
        const d = c.data, lv = `｜L${c.level}`, why = d.why ? [`解析：${d.why}`] : [];
        if (c.type === "flash") L.push(`Q${lv}：${d.q}`, `A：${d.a}`);
        if (c.type === "cloze") L.push(`填空${lv}：${d.text}`);
        if (c.type === "flash" && d.lang === "vocab") { const [zh, ...df] = String(d.a || "").split("\n"); return void L.push(`詞彙${lv}：${d.q} = ${zh}${df.length ? "｜" + df.join(" ") : ""}`); }
        if (c.type === "mcq") L.push(`${d.lang === "en" ? "英文選擇" : "選擇"}${lv}：${d.q}`, ...d.o.map((o, i) => `- ${o}${i === d.ans ? " ✓" : ""}`), ...why);
        if (c.type === "tf") L.push(`是非${lv}：${d.s} ${d.t ? "⭕" : "❌"}`, ...why);
        if (c.type === "match") L.push(`配對${lv}：${d.q || ""}`, ...d.pairs.map(x => `- ${x.l} = ${x.r}`));
        if (c.type === "order") L.push(`排序${lv}：${d.q || ""}`, ...d.items.map((x, i) => `${i + 1}. ${x}`));
        if (c.type === "analogy") L.push(`比喻題${lv}：${d.analogy}`, ...d.o.map((o, i) => `- ${o}${i === d.ans ? " ✓" : ""}`), ...why);
        if (c.type === "compare") L.push(`比較${lv}：${d.cols.join(" vs ")}`, ...d.rows.map(r => `- ${r.d} | ${r.v.join(" | ")}`));
        if (c.type === "short") L.push(`簡答${lv}：${d.q}`, ...d.points.map(x => `- ${x}`), ...(d.model ? [`參考：${d.model}`] : []));
      });
      L.push("");
    });
    return L.join("\n");
  }

  const EXAMPLE = `# 科目：資料結構
# 標題：第三章 堆疊與佇列

## 基本觀念

### Stack 堆疊｜L1
重點：後進先出（LIFO）的資料結構，只能從頂端放入（push）和取出（pop）。
比喻：像自助餐的盤子，最後放上去的最先被拿走。
關鍵詞：LIFO、push、pop
Q：Stack 的存取順序是什麼？
A：後進先出（LIFO）
填空：Stack 是 {{後進先出}} 的結構，放入叫 {{push}}
是非：Stack 可以直接拿出最底下的資料 ❌
解析：只能從頂端 pop
比喻題：疊在一起的自助餐盤子
- Stack ✓
- Queue
- Tree
- Graph

### Stack 和 Queue 的差別｜L3
重點：Stack 後進先出，Queue 先進先出。
配對：
- Stack = 後進先出
- Queue = 先進先出
- Deque = 兩端都能進出
比較：Stack vs Queue
- 順序 | LIFO | FIFO
- 放入 | push | enqueue
- 生活例子 | 疊盤子 | 排隊買票

## 應用

### 中序轉後序｜L4
重點：用一個運算子堆疊，依優先權決定何時輸出。
排序：由左到右讀運算式 > 運算元直接輸出 > 運算子和堆疊頂端比優先權 > 最後清空堆疊
選擇｜L4：中序 A+B*C 轉成後序是？
- ABC*+ ✓
- AB+C*
- +A*BC
- ABC+*
解析：* 優先權比 + 高，所以 B*C 先算

### 為什麼遞迴要用 Stack｜L5
簡答：為什麼函式呼叫（遞迴）要用 Stack 管理？
- 要記住每一層「回來的位置」
- 後呼叫的函式會先結束（後進先出）
參考：每呼叫一次就把回來的位置 push 進去，函式結束時 pop 出來回到上一層，順序剛好是後進先出。`;

  const PROMPT = `請幫我把下面（或附件）的學習資料，一次整理成完整的「序光格式」複習題卡。中文題、英文專有名詞、英文選擇題全部都要，不要分次、不要問我問題，直接輸出全部內容。

你是台灣資管所碩士班「計算機概論」的出題老師，目標學校是中央、東吳、雲科、彰師。這幾間的考題以中文題幹為主，但專有名詞、程式碼常用英文，也常考程式題。出題要像這幾間的考古題，不要只考背誦。

規則：
1. 第一行寫「# 科目：」，只能從這幾個挑一個：計算機概論、管理資訊系統、資料結構、資料庫、計算機網路、作業系統、多益。數位邏輯、進制、浮點數、資料表示法都算「計算機概論」。不要寫「其他」。
2. 第二行寫「# 標題：」，用資料原本的章名，例如「CH3 數位邏輯」。
3. 每一段都要有「## 章節名稱」（例如「## CH3-1 布林代數」），知識點寫在章節底下。
4. 內容要完整涵蓋，不要漏：拆成 8～15 個知識點，重點裡把資料的定義、數字、步驟、比較都寫進去（這是給我複習時讀的筆記）。由簡單到難排列，每個知識點標難度：
   L1 認識 → L2 理解 → L3 比較 → L4 應用（情境、計算） → L5 綜合（推理、申論）
5. 每個知識點的「重點」要寫出底層邏輯，用這三句：它解決什麼麻煩 → 最直覺的笨方法為什麼不行 → 它怎麼聰明地繞過去。再加一個台灣大學生熟悉的「比喻」和「關鍵詞」。
6. 題目要少而密：整份資料的題目加詞彙總共 30～35 張。每個知識點至少 1 題，優先用「一題考很多點」的題型：配對（一題配 4～5 組名詞）、比較表（一題比 3～4 個面向）、選擇題的 4 個選項各考一個不同的觀念、排序（一題考整個流程）。題目像碩士考題，少用只考一件事的是非和填空。另外：
   - 【計算題】整份最多 3 題，挑這章最常考的算法。只要這個觀念能算（進制、補數、IEEE 754、布林化簡、CPU 排班平均等待時間、分頁置換 page fault 次數、位址轉換、快取命中率、Big-O、樹的走訪等），一定要出：用「簡答：計算：題目（自己給數字）」，得分重點寫關鍵步驟，「參考：」寫一步一步的完整算法和答案。
   - 【手寫題】整份最多 3 題，挑最可能考的比較或解釋：用「簡答：手寫：題目（例如：比較 Process 與 Thread）」，「參考：」寫一段 2～4 句、考場可以直接照寫的標準答案，中文為主，專有名詞後面括英文，例如「行程（Process）是執行中的程式，擁有獨立的位址空間（Address Space）」。
   - 【程式題】整份最多 2 題。資料裡有程式或演算法時，出「簡答：程式：」題，給一小段 C／Java／Python 程式，問輸出結果或某行在做什麼，「參考：」逐行說明。
   - 【選擇題】中文題幹，但專有名詞直接用英文寫（例如「下列關於 Deadlock 的敘述何者正確？」），出情境題和陷阱題（容易混淆的觀念放在一起），解析要說為什麼其他選項錯。
7. 「詞彙」整份最多 12 行，只放 ★★★（手寫題和題目常出現的英文詞）：英文原文 = 中文名稱｜考試頻率星等＋一句簡短英文定義。星等：★★★ 手寫題常用必背、★★ 看得懂就好、★ 認得就好。例如「詞彙：Context Switch = 內容切換｜★★★ saving and restoring the state of a process when the CPU switches to another」。
8. 「英文選擇」少量就好：每個章節 1～2 題，題目和選項全英文，練習看懂英文題幹。解析先用英文說明，最後加「（中譯：題目的中文翻譯）」。
9. 只根據資料內容出題，答案要正確、唯一。用繁體中文，專有名詞保留英文。
10. 只輸出格式內容，不要其他說明，不要用程式碼區塊包起來。內容太長就繼續輸出，直到全部知識點都寫完。
11. 輸出前自己檢查一遍：資料的每個重要內容都有寫進某個知識點的重點；每個知識點至少被 1 題考到；題目加詞彙共 30～35 張；計算、手寫各不超過 3 題，程式不超過 2 題；英文選擇 1～2 題。

格式（照抄符號；「｜L數字」可省略）：
# 科目：科目名稱
# 標題：這份資料的標題
## 章節名稱
### 知識點名稱｜L1
重點：……
比喻：……
關鍵詞：詞1、詞2
Q：問題
A：答案
填空：句子裡把答案用 {{答案}} 包起來
是非：一句敘述 ⭕（對）或 ❌（錯）
解析：為什麼
詞彙：English term = 中文名稱｜★★★ a short English definition
詞彙：English term = 中文名稱｜★★ a short English definition
英文選擇｜L3：An English question?
- English option ✓
- English option
- English option
- English option
解析：An English explanation.（中譯：題目的中文翻譯）
選擇｜L2：題目
- 選項一 ✓（正解後面加 ✓）
- 選項二
- 選項三
- 選項四
解析：為什麼
比喻題：一個生活比喻
- 正確的觀念 ✓
- 別的觀念
- 別的觀念
- 別的觀念
配對：
- 名詞 = 解釋
- 名詞 = 解釋
- 名詞 = 解釋
排序：步驟一 > 步驟二 > 步驟三 > 步驟四
比較：A vs B
- 比較面向 | A 的內容 | B 的內容
- 比較面向 | A 的內容 | B 的內容
簡答：需要說明的問題
- 得分重點一
- 得分重點二
參考：參考答案
簡答：計算：自己給數字的計算題
- 關鍵步驟一
- 關鍵步驟二
參考：一步一步的完整算法和答案
簡答：手寫：比較或解釋題
- 得分重點一
- 得分重點二
參考：考場可以照寫的中英並陳標準答案
簡答：程式：一小段程式，問輸出或用途
- 關鍵行為一
- 關鍵行為二
參考：逐行說明和最後輸出

範例：
${EXAMPLE}

我的資料：
`;
  window.KBFormat = { isFormat, isTable, parse, tableToText, exportText, EXAMPLE, PROMPT };
})();

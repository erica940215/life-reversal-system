/* 🤝 序光書閣：樓主好感、委託信、書架套組、季節
   bond.say：答錯時樓主的吐槽；bond.tale：好感 50／200 解鎖的往事；bond.en：好感 100 解鎖的英文語音 */
window.BOND = {
  lv: [[0, "陌生"], [50, "認得你"], [100, "願意開口"], [200, "信任"], [400, "知己"]],
  t: {
    office: { say: ["{w}？這張便條我記得已經發給你三次了。", "文件放錯格子，整層樓都會亂。再來。"], tale: ["九條尾巴原本只有一條。每替人找回一份遺失的文件，就多長出一條。", "她最怕的不是亂，是有人說『反正沒人會看』。她看過每一份。"], en: "Every document has a home. Put it back, and the whole tower breathes easier." },
    hr: { say: ["你剛剛的答案，在我面前撐不過三秒。", "{w}。面試官會問這個字，你準備好了嗎？"], tale: ["他的第三隻眼不是用來看穿人，而是用來看見別人還沒發現的長處。", "他錄取的第一個人，是當年誰都不看好的自己。"], en: "I do not ask who you were. I ask who you are becoming." },
    meeting: { say: ["議程上沒有『猜』這一項。", "{w}。下次開會前，先把它記熟。"], tale: ["他的錘子從沒真的敲下去過。光是舉起來，大家就安靜了。", "他最喜歡的會議，是五分鐘就結束的那種。"], en: "Say the point first. Then sit down. That is how lions hold meetings." },
    finance: { say: ["一個字錯了，帳就對不上。", "{w}。我會一直記著，直到你也記住。"], tale: ["她的金瞳能看見每一枚錢幣的來處，也看得見誰在說謊。", "她算過最難的一筆帳，是自己還欠多少個休假。"], en: "Count carefully. Every coin remembers where it came from." },
    logistics: { say: ["這個字送錯地址了。退回重寄。", "{w}。我扛得動萬箱貨，扛不動你背錯的字。"], tale: ["他背上的箱子，有一個從來沒打開過。裡面是他第一份沒送到的包裹。", "他走過的路都會變平。他說這是唯一的副作用。"], en: "No package is too heavy if you carry it one step at a time." },
    marketing: { say: ["這答案上不了頭版。", "{w}！大聲念出來，讓整座城都聽見。"], tale: ["她的尾屏上每一隻眼睛，都是一個曾經相信她的人。", "她試過小聲說話一次。結果整座城以為打仗了。"], en: "If you believe it, say it so the whole city can hear." },
    dining: { say: ["這道菜少了一味，就是你剛剛那個字。", "{w}。我先放下酒杯，等你答對。"], tale: ["每年中秋，他都替一個缺席的老友留一個空位。", "他的月光宴從不提前開動，哪怕只等一位客人。"], en: "A feast is not about the food. It is about who you wait for." },
    travel: { say: ["你搭錯班機了。", "{w}。背上那座城裡，有人在等你學會它。"], tale: ["她背上的城是出生那天就有的，她從沒見過城裡的人，但每晚都聽得見歌聲。", "她一生只停靠過一次，是為了接一個迷路的孩子回家。"], en: "Every destination was once just a word on a ticket." },
    customer: { say: ["我在聽。你再說一次，這次說對。", "{w}。慢慢來，我等得起。"], tale: ["千年來，他只發過一次脾氣。那天浪停了整整一個月。", "纏著他的那條蛇，是他唯一的朋友，也是最常抱怨的客人。"], en: "I am still listening. Take your time." },
    manufacturing: { say: ["這個零件裝反了。", "{w}。重新熔掉，再鍛一次。"], tale: ["他胸口的齒輪少了一顆，所以他從不停下來，怕一停就再也動不了。", "他做出的第一件東西是一把壞掉的鑰匙，他一直留著。"], en: "Nothing is wasted. Melt it down, and forge it again." },
    facilities: { say: ["這扇門，你走錯了。", "{w}。鑰匙我給你了，你還沒插進去。"], tale: ["他翼下有一把鑰匙打不開任何門，那是他自己家的。", "他守了千座塔，最喜歡的是最矮那座，因為窗外看得到海。"], en: "Every door opens for someone who keeps coming back." },
    legal: { say: ["條款寫得清清楚楚，你沒讀。", "{w}。最後一層，不接受猜測。"], tale: ["他的獨角從沒指錯過人，但有一次，他選擇不指。", "他讀過的合約裡，最長的一條是他自己替樓閣寫的守則。"], en: "Read the last line. The truth is always written there." }
  },
  /* 書架套組：每層 5 個代表字，全部學會就上架一本金色套書 */
  set: { office: ["memo", "attach", "forward", "reply", "schedule"], hr: ["applicant", "interview", "hire", "salary", "promotion"], meeting: ["agenda", "minutes", "attend", "proposal", "presentation"], finance: ["invoice", "receipt", "refund", "budget", "audit"], logistics: ["order", "shipment", "warehouse", "inventory", "delivery"], marketing: ["campaign", "launch", "brand", "survey", "consumer"], dining: ["menu", "reserve", "banquet", "cater", "appetizer"], travel: ["itinerary", "passport", "luggage", "departure", "accommodation"], customer: ["complaint", "apologize", "warranty", "inquiry", "replacement"], manufacturing: ["assembly", "inspection", "defect", "equipment", "maintenance"], facilities: ["lease", "tenant", "landlord", "renovation", "utilities"], legal: ["contract", "clause", "signature", "terms", "terminate"] },
  /* 季節：看最長連續天數，斷簽不會倒退 */
  season: [[0, "", ""], [7, "rain", "春雨"], [30, "summer", "夏夜"], [60, "maple", "楓紅"], [100, "snow", "雪景"]],
  /* 月靈五個型態：本月連續點燈天數 */
  form: [[0, "幼靈"], [3, "初醒"], [7, "盛放"], [14, "滿月"], [21, "圓滿"]]
};

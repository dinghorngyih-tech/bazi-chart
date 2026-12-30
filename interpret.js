/**
 * interpret.js — 繁體中文八字命盤結構化解析模組（純規則式，無外部 API）
 */
(function (root) {
  "use strict";

  const DAY_MASTER_TRAITS = {
    甲: {
      symbol: "參天大樹",
      summary: "重原則、有擔當、具開創與領導企圖，喜歡直來直往、朝目標穩步向上。",
      reminder: "有時顯得固執或太扛責任，適度彈性與傾聽不同意見會讓局勢更順。"
    },
    乙: {
      symbol: "花草藤蔓",
      summary: "柔軟靈活、觀察細膩、重視關係與美感，懂得順勢而為與協調資源。",
      reminder: "遇到壓力時容易猶豫或想太多，建議建立清晰的優先順序與界線。"
    },
    丙: {
      symbol: "太陽之火",
      summary: "外向大方、感染力強、樂於分享與照亮他人，重視榮譽感與舞台。",
      reminder: "熱度高但有時來得快去得也快，留意節奏控管與持久耐力。"
    },
    丁: {
      symbol: "燈燭星火",
      summary: "心思細緻、重質感與專注力，擅長深入研究、洞察細節與陪伴關懷。",
      reminder: "容易內耗或對自己要求過高，規律休息與適時表達需求很重要。"
    },
    戊: {
      symbol: "高山厚土",
      summary: "穩重踏實、守信用、包容度高，像團隊中的穩定支柱與後盾。",
      reminder: "面對變動可能較慢熱，偶爾主動嘗試新方法能創造更大空間。"
    },
    己: {
      symbol: "田園濕土",
      summary: "溫和務實、心思周到、擅長照顧細節與整合多方意見。",
      reminder: "有時太容易顧慮別人而忽略自己，記得把自身需求也放進清單。"
    },
    庚: {
      symbol: "剛健金鐵",
      summary: "果決俐落、講義氣、執行力強，遇問題傾向直接拆解並迅速解決。",
      reminder: "語氣或決策可能顯得剛硬，多留一拍溝通溫度會更有助於合作。"
    },
    辛: {
      symbol: "珠寶美金",
      summary: "重細節、審美敏銳、自尊心與自我標準高，善於打磨品質與專業。",
      reminder: "對批評較敏感，若能將完美主義轉化為穩定迭代，壓力會小許多。"
    },
    壬: {
      symbol: "江河湖海",
      summary: "思路寬廣、適應力強、喜愛自由與探索，善於連結人脈與跨領域機會。",
      reminder: "點子多但容易分散焦點，給每個想法設定里程碑會更有成果。"
    },
    癸: {
      symbol: "雨露清泉",
      summary: "敏銳內斂、共感力強、善於暗中觀察與規劃，富有想像力與直覺。",
      reminder: "容易受環境情緒影響，保持獨立的安靜時間能快速恢復能量。"
    }
  };

  const ELEMENT_TIPS = {
    木: { colors: "青綠、橄欖綠、原木色", habits: "多接觸植物與戶外健走，適合學習成長、閱讀與伸展運動。" },
    火: { colors: "暖紅、磚橘、米杏", habits: "多曬早晨陽光與保持規律社交，適合運動流汗、表達與創作。" },
    土: { colors: "赭黃、大地棕、駝色", habits: "重視作息規律與飲食安定，適合整理環境、園藝與穩定儲蓄。" },
    金: { colors: "白、銀灰、淺金", habits: "保持空間簡潔俐落，適合建立規則、斷捨離與精密規劃。" },
    水: { colors: "深藍、墨灰、霧藍", habits: "確保充足睡眠與水分，適合冥想、深度思考與親近水域。" }
  };

  const TEN_GOD_SUMMARY = {
    比肩: "重視自主與平等合作，獨立性強。",
    劫財: "行動力與競爭意識強，善於在互動中抓機會。",
    食神: "溫和樂觀，注重生活品質、才藝與穩定輸出。",
    傷官: "創意銳利、表現欲強，不愛墨守成規。",
    偏財: "對機會與商業流動敏銳，交際與資源整合力佳。",
    正財: "務實穩健、重視累積與計畫，理財態度明確。",
    七殺: "危機意識強、抗壓與開拓力高，行動果斷。",
    正官: "重責任、守紀律，重視口碑與長遠信任。",
    偏印: "直覺獨特、善於逆向思考與冷門專研。",
    正印: "包容穩定、重學習與內在累積，易得貴人提攜。"
  };

  const GENERATE_NEXT = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
  const GENERATED_BY = { 木: "水", 火: "木", 土: "火", 金: "土", 水: "金" };

  function generateInterpretation(chart) {
    if (!chart || !chart.meta || !Array.isArray(chart.pillars) || chart.pillars.length < 4) {
      throw new Error("命盤資料結構不完整，無法產生解析摘要");
    }
    const dm = chart.meta.dayMaster;
    const dmEl = chart.meta.dayMasterElement;
    const trait = DAY_MASTER_TRAITS[dm] || DAY_MASTER_TRAITS["甲"];

    const fe = chart.fiveElements || { percentages: {}, missing: [], strongest: dmEl, weakest: dmEl };
    const monthBranchEl = chart.pillars[1].branchElement;
    const monthSupport =
      monthBranchEl === dmEl ||
      monthBranchEl === GENERATED_BY[dmEl];

    const dmShare = fe.percentages[dmEl] || 0;
    const supportEl = GENERATED_BY[dmEl];
    const supportShare = fe.percentages[supportEl] || 0;
    const selfStrengthScore = Math.round((dmShare + supportShare * 0.7) * 10) / 10;

    let strengthLabel = "中和";
    let balanceNote = "日主與外在能量大致均衡，順著當下大運與環境調整即可。";
    let favorableHint = GENERATE_NEXT[dmEl];

    if (selfStrengthScore >= 46 || (monthSupport && selfStrengthScore >= 38)) {
      strengthLabel = "偏強";
      balanceNote = "自身與生扶力量較足，適合透過「輸出、實踐、承擔責任」來疏導能量。";
      favorableHint = GENERATE_NEXT[dmEl];
    } else if (selfStrengthScore <= 26 || (!monthSupport && selfStrengthScore <= 32)) {
      strengthLabel = "偏弱";
      balanceNote = "外在消耗較明顯，適合優先補強基礎、學習蓄力與尋找可靠支援。";
      favorableHint = supportEl;
    }

    const isTimeUnknown = Boolean(chart.pillars[3].unknown);
    if (isTimeUnknown) {
      balanceNote += "（註：目前未填寫出生時辰，此強弱為三柱初步估算。）";
    }

    const weakestEl = fe.weakest;
    const missingText = fe.missing.length > 0
      ? "明字未見「" + fe.missing.join("、") + "」（不代表完全缺失，需合併地支藏干與大運觀察）。"
      : "五行明字俱全，基礎結構相對完整。";

    const topTenGods = Object.entries(chart.tenGodCounts || {}).slice(0, 3);
    const tenGodInsights = topTenGods.map(([name, score]) => ({
      name,
      score,
      text: TEN_GOD_SUMMARY[name] || ""
    }));

    const dayMainHidden = chart.pillars[2].hiddenStems && chart.pillars[2].hiddenStems[0]
      ? chart.pillars[2].hiddenStems[0].tenGod
      : "—";

    const palaceNotes = [
      {
        title: "年柱（" + chart.pillars[0].ganZhi + "）",
        scope: "早年環境與原生家庭",
        text: "代表外在第一印象與長輩緣分，天干十神為「" + chart.pillars[0].tenGod + "」，納音「" + chart.pillars[0].nayin + "」。"
      },
      {
        title: "月柱（" + chart.pillars[1].ganZhi + "）",
        scope: "性格主軸與事業場域",
        text: "影響職場表現與核心節奏，月令屬「" + monthBranchEl + "」，與日主相比屬於" + (monthSupport ? "得令生扶" : "耗洩克制") + "之勢。"
      },
      {
        title: "日柱（" + chart.pillars[2].ganZhi + "）",
        scope: "核心自我與親密關係",
        text: "日支為「" + chart.pillars[2].branchText + "」，本氣十神「" + dayMainHidden + "」，反映內在狀態與伴侶互動模式。"
      },
      {
        title: isTimeUnknown ? "時柱（未填時辰）" : "時柱（" + chart.pillars[3].ganZhi + "）",
        scope: "創造力、晚年與未來願景",
        text: isTimeUnknown
          ? "目前未填寫出生時辰，僅以三柱分析；補齊時辰後可進一步檢視晚年與個人作品能量。"
          : "反映思考延伸與長期累積，天干十神為「" + chart.pillars[3].tenGod + "」，納音「" + chart.pillars[3].nayin + "」。"
      }
    ];

    const tipEl = ELEMENT_TIPS[favorableHint] ? favorableHint : weakestEl;
    const tip = ELEMENT_TIPS[tipEl] || ELEMENT_TIPS["木"];

    return {
      dayMasterTitle: dm + dmEl + "（" + chart.meta.dayMasterYinYang + dmEl + "｜" + trait.symbol + "）",
      dayMasterSummary: trait.summary,
      dayMasterReminder: trait.reminder,
      strengthLabel: isTimeUnknown ? strengthLabel + "（三柱估算）" : strengthLabel,
      selfStrengthScore,
      balanceNote,
      elementHeadline: "能量最高：「" + fe.strongest + "」（" + fe.percentages[fe.strongest] + "%）｜相對偏弱：「" + weakestEl + "」（" + fe.percentages[weakestEl] + "%）",
      missingText,
      favorableHint,
      lifestyleTip: "參考平衡元素「" + tipEl + "」——色系建議：" + tip.colors + "；日常習慣：" + tip.habits,
      tenGodInsights,
      palaceNotes,
      disclaimer: "說明：本工具採傳統干支曆法與節氣模型運算，解析內容僅供民俗文化研究與自我探索參考，不構成醫療、投資或重大人生決策依據。"
    };
  }

  const api = {
    generateInterpretation
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.BaziInterpret = api;
})(typeof window !== "undefined" ? window : globalThis);

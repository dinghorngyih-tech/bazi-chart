/**
 * interpret.js — 繁體中文八字命盤結構化解析模組（純規則式，無外部 API）
 */
(function (root) {
  "use strict";

  const DAY_MASTER_TRAITS = {
    甲: {
      symbol: "參天大樹",
      headline: "像參天大樹一樣，重原則、有擔當，習慣往高處穩步扎根。",
      tags: ["#重原則", "#開創領導", "#責任感強"],
      summary: "重原則、有擔當、具開創與領導企圖，喜歡直來直往、朝目標穩步向上。",
      reminder: "有時顯得固執或太扛責任，適度彈性與傾聽不同意見會讓局勢更順。"
    },
    乙: {
      symbol: "花草藤蔓",
      headline: "像柔韌藤蔓一樣，觀察敏銳、懂得順勢協調資源與人際。",
      tags: ["#靈活應變", "#審美細膩", "#擅長協調"],
      summary: "柔軟靈活、觀察細膩、重視關係與美感，懂得順勢而為與協調資源。",
      reminder: "遇到壓力時容易猶豫或想太多，建議建立清晰的優先順序與界線。"
    },
    丙: {
      symbol: "太陽之火",
      headline: "像太陽一樣熱情明亮，自帶感染力，樂於照亮團隊與舞台。",
      tags: ["#感染力強", "#外向大方", "#重視舞台"],
      summary: "外向大方、感染力強、樂於分享與照亮他人，重視榮譽感與舞台。",
      reminder: "熱度高但有時來得快去得也快，留意節奏控管與持久耐力。"
    },
    丁: {
      symbol: "燈燭星火",
      headline: "像深夜燈火一樣專注細緻，擅長深挖細節與溫暖陪伴。",
      tags: ["#洞察細節", "#重視質感", "#深度專注"],
      summary: "心思細緻、重質感與專注力，擅長深入研究、洞察細節與陪伴關懷。",
      reminder: "容易內耗或對自己要求過高，規律休息與適時表達需求很重要。"
    },
    戊: {
      symbol: "高山厚土",
      headline: "像穩重高山一樣可靠厚實，是身邊人最信任的定海神針。",
      tags: ["#穩重守信", "#包容度高", "#團隊後盾"],
      summary: "穩重踏實、守信用、包容度高，像團隊中的穩定支柱與後盾。",
      reminder: "面對變動可能較慢熱，偶爾主動嘗試新方法能創造更大空間。"
    },
    己: {
      symbol: "田園濕土",
      headline: "像沃土田園一樣溫和務實，擅長照顧細節並把資源整合到位。",
      tags: ["#務實周到", "#整合力佳", "#溫和細心"],
      summary: "溫和務實、心思周到、擅長照顧細節與整合多方意見。",
      reminder: "有時太容易顧慮別人而忽略自己，記得把自身需求也放進清單。"
    },
    庚: {
      symbol: "剛健金鐵",
      headline: "像鍛造利刃一樣果決俐落，面對難題習慣直接拆解與突破。",
      tags: ["#果斷執行", "#講義氣", "#破局能力"],
      summary: "果決俐落、講義氣、執行力強，遇問題傾向直接拆解並迅速解決。",
      reminder: "語氣或決策可能顯得剛硬，多留一拍溝通溫度會更有助於合作。"
    },
    辛: {
      symbol: "珠寶美金",
      headline: "像精雕珠寶一樣講究品質，對審美與自我標準要求極高。",
      tags: ["#追求品質", "#審美敏銳", "#精準打磨"],
      summary: "重細節、審美敏銳、自尊心與自我標準高，善於打磨品質與專業。",
      reminder: "對批評較敏感，若能將完美主義轉化為穩定迭代，壓力會小許多。"
    },
    壬: {
      symbol: "江河湖海",
      headline: "像奔流江河一樣胸懷寬廣，喜歡自由探索與跨界連結機會。",
      tags: ["#思路開闊", "#跨界連結", "#適應力強"],
      summary: "思路寬廣、適應力強、喜愛自由與探索，善於連結人脈與跨領域機會。",
      reminder: "點子多但容易分散焦點，給每個想法設定里程碑會更有成果。"
    },
    癸: {
      symbol: "雨露清泉",
      headline: "像雨露清泉一樣敏銳溫潤，擅長靜靜觀察、規劃與深度共感。",
      tags: ["#共感敏銳", "#長線規劃", "#直覺力強"],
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

  const TEN_GOD_MODERN_TAGS = {
    比肩: {
      badge: "自主深耕期",
      tone: "positive",
      plainText: "適合靠個人實力推進主線任務，與同儕平起平坐合作容易建立長期默契。"
    },
    劫財: {
      badge: "競爭與資源協作期",
      tone: "dynamic",
      plainText: "人脈往來與外部競爭同步升溫，適合打團體戰，但合夥或大額支出務必先寫清規則。"
    },
    食神: {
      badge: "才華輸出與享受生活期",
      tone: "positive",
      plainText: "創作、表達與生活節奏相對流暢，適合把長期累積的專業轉化為代表作或口碑。"
    },
    傷官: {
      badge: "破框創意期",
      tone: "dynamic",
      plainText: "點子銳利、很想突破現狀，適合開創新題目或展示個人觀點，溝通時留一點緩衝空間會更加分。"
    },
    偏財: {
      badge: "財務變動與機會期",
      tone: "dynamic",
      plainText: "適合開拓副業、跨界資源或新收入來源，但現金流進出較快，需預留備用金並留意意外開銷。"
    },
    正財: {
      badge: "穩健累積期",
      tone: "positive",
      plainText: "努力與回報成正比，適合專注本業、落實儲蓄與資產配置，走務實路線最有收穫。"
    },
    七殺: {
      badge: "高壓突破期",
      tone: "caution",
      plainText: "挑戰與責任同步放大，能逼出很強的執行力與能見度；記得排好優先順序並照顧睡眠與紓壓。"
    },
    正官: {
      badge: "升遷與口碑建立期",
      tone: "positive",
      plainText: "適合承擔正式角色、建立制度或爭取考核評價，守住承諾與細節特別容易獲得肯定。"
    },
    偏印: {
      badge: "獨立思考與轉軌學習期",
      tone: "dynamic",
      plainText: "對冷門知識、深度研究或新領域特別有感，適合進修充電，別因想太多而延遲行動。"
    },
    正印: {
      badge: "貴人提攜與蓄力期",
      tone: "positive",
      plainText: "學習吸收快、容易得到前輩或資源支持，非常適合考證、進修、調養身心與打穩地基。"
    }
  };

  const PALACE_MODERN_AREA = [
    { name: "原生家庭與外在人脈", short: "人脈與家庭" },
    { name: "事業場域與職場節奏", short: "事業與環境" },
    { name: "核心自我與親密關係", short: "感情與內在" },
    { name: "創造作品與未來規劃", short: "作品與遠景" }
  ];

  const GENERATE_NEXT = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
  const GENERATED_BY = { 木: "水", 火: "木", 土: "火", 金: "土", 水: "金" };
  const CONTROLS = { 木: "土", 火: "金", 土: "水", 金: "木", 水: "火" };
  const CONTROLLED_BY = { 木: "金", 火: "水", 土: "木", 金: "火", 水: "土" };

  // 月支對應四季（寅卯辰春 / 巳午未夏 / 申酉戌秋 / 亥子丑冬）
  const SEASON_BY_BRANCH = {
    寅: "春", 卯: "春", 辰: "春",
    巳: "夏", 午: "夏", 未: "夏",
    申: "秋", 酉: "秋", 戌: "秋",
    亥: "冬", 子: "冬", 丑: "冬"
  };

  // 日主 × 出生季節（調候視角）
  const DAY_MASTER_SEASON = {
    甲: {
      春: { label: "春木萌發", adjust: "火", reading: "生於春季正當得時，開創動能與主見充足；適度加入「火（表達與行動）」能讓才能更有舞台。" },
      夏: { label: "夏木燥渴", adjust: "水", reading: "夏季火旺洩氣較快，衝勁強但容易耗竭；補進「水（休息、沉澱與彈性）」能穩住耐力。" },
      秋: { label: "秋木受雕", adjust: "水", reading: "秋季金氣較強，外在標準與考驗感較明顯；以「水（學習與支持）」潤身，磨練後最易成材。" },
      冬: { label: "冬木待溫", adjust: "火", reading: "冬季天寒，想法深沉但行動偏慢熱；遇到「火（熱情環境與明確目標）」最能釋放潛能。" }
    },
    乙: {
      春: { label: "春花繁茂", adjust: "火", reading: "春季乙木靈動柔和、適應力強；有「火（表現與果斷）」引導，更容易把人緣轉化為成果。" },
      夏: { label: "夏藤喜潤", adjust: "水", reading: "夏季偏燥，心思跑得快、容易分心或急躁；「水（冷靜節奏與補水睡眠）」能讓判斷更準確。" },
      秋: { label: "秋蘭含斂", adjust: "水", reading: "秋季乙木講求秩序與質感，偶爾對自己要求較嚴；「水（包容與充電）」有助於保持柔軟彈性。" },
      冬: { label: "冬卉向陽", adjust: "火", reading: "冬日乙木內斂細膩，容易思慮偏重；多接觸「火（正向夥伴與具體小行動）」會明顯提振狀態。" }
    },
    丙: {
      春: { label: "春陽和煦", adjust: "木", reading: "春季木能生火，熱情之中帶有學習與成長感，適合長期經營專業與影響力。" },
      夏: { label: "盛夏烈日", adjust: "水", reading: "夏季火氣極旺，爆發力與存在感都很強；適度引入「水（冷靜傾聽與留白）」能讓節奏更長久。" },
      秋: { label: "秋陽收斂", adjust: "木", reading: "秋季日照轉柔，處事更懂得拿捏分寸與務實；若能持續補足「木（學習與支援）」，續航力更佳。" },
      冬: { label: "冬日暖陽", adjust: "木", reading: "生於冬季能量較內收，自帶沉穩溫度；最喜「木（規劃與團隊支持）」添柴，越到中後期越亮眼。" }
    },
    丁: {
      春: { label: "春燈明朗", adjust: "木", reading: "春季木氣相生，洞察力與創意源源不絕，適合深耕內容、研究或需要專注力的領域。" },
      夏: { label: "夏火熾亮", adjust: "水", reading: "夏季丁火張力十足、求好心切；加入「水（降溫紓壓與界線）」能減少內耗與情緒起伏。" },
      秋: { label: "秋燭清澈", adjust: "木", reading: "秋季氣場理性冷靜，分析與鑑賞力出色；若搭配「木（持續輸入與指引）」會更容易聚焦突破。" },
      冬: { label: "冬夜星火", adjust: "木", reading: "冬生丁火格外專注內省，善於在低谷中看出機會；「木（明確目標與支持系統）」能讓光芒更穩定。" }
    },
    戊: {
      春: { label: "春山生機", adjust: "火", reading: "春季木旺疏土，思考彈性比一般戊土更好；搭配「火（信心與節奏感）」更能扛起主導角色。" },
      夏: { label: "夏嶺燥厚", adjust: "水", reading: "夏季土燥厚重，意志力強但不易轉彎；需要「水（溝通彈性與新觀點）」滋潤，讓關係更順暢。" },
      秋: { label: "秋巒沉穩", adjust: "火", reading: "秋季土金相生，重信守諾且執行務實；補入「火（熱情與遠景）」能避免流於過度保守。" },
      冬: { label: "冬岳靜默", adjust: "火", reading: "冬季土性內斂厚實，耐力出色但啟動慢熱；遇到「火（溫暖場域與正向回饋）」最容易打開格局。" }
    },
    己: {
      春: { label: "春園鬆潤", adjust: "火", reading: "春生己土善於觀察協調，處事講求平衡；有「火（明確原則與主動表達）」會更不容易被他人牽動。" },
      夏: { label: "夏田宜潤", adjust: "水", reading: "夏季土偏燥熱，容易操心過多或想一步到位；適度導入「水（放鬆節奏與彈性感）」能讓心力更穩定。" },
      秋: { label: "秋圃豐實", adjust: "火", reading: "秋季己土務實講效率，適合整理資源與優化流程；加上「火（表達與信心）」能擴大舞台能見度。" },
      冬: { label: "冬土蓄藏", adjust: "火", reading: "冬季己土細心內斂，擅長默默打地基；「火（陽光作息與主動分享）」能讓你的努力被更多人看見。" }
    },
    庚: {
      春: { label: "春金試鋒", adjust: "土", reading: "春季木旺財重，對機會特別敏銳；補上「土（穩健根基與儲蓄習慣）」能讓衝刺更有底氣。" },
      夏: { label: "夏金鍛煉", adjust: "水", reading: "夏季火氣旺，行動果決但壓力感受也較直接；引入「水（冷靜緩衝與彈性溝通）」最能發揮金的銳度。" },
      秋: { label: "秋金剛健", adjust: "火", reading: "秋季庚金得令、原則與執行力極強；搭配「火（磨練與表達溫度）」能將鋒芒轉為真正的影響力。" },
      冬: { label: "冬金寒鋒", adjust: "火", reading: "冬季金水偏寒，理性冷靜、分析精準；需要「火（熱情目標與人際溫度）」啟動更多行動動能。" }
    },
    辛: {
      春: { label: "春珠靈動", adjust: "土", reading: "春季辛金審美敏銳、重視細節；有「土（穩定環境與支援）」襯托，能更從容發揮專業價值。" },
      夏: { label: "夏玉宜涼", adjust: "水", reading: "夏季辛金對標準與回饋特別敏感；補入「水（鬆弛感與自我調節）」能減少完美主義帶來的緊繃。" },
      秋: { label: "秋金清輝", adjust: "水", reading: "秋季辛金質感出眾、自我要求高；透過「水（創意輸出與溝通流動）」能讓實力自然發光。" },
      冬: { label: "冬晶澄澈", adjust: "火", reading: "冬生辛金思慮通透、氣質沉靜；遇到「火（主動展現與溫暖連結）」最能打破距離感。" }
    },
    壬: {
      春: { label: "春江奔流", adjust: "金", reading: "春季水氣外洩轉化為創意，思路靈活開闊；有「金（紀律與收斂節奏）」會更容易留下代表作。" },
      夏: { label: "夏河需源", adjust: "金", reading: "夏季消耗大、點子雖多但容易疲勞；補足「金（休息界線與清晰系統）」能穩穩拉長續航。" },
      秋: { label: "秋水豐沛", adjust: "木", reading: "秋季金生水旺，學習與適應力極佳；透過「木（具體輸出與實作專案）」把能量落到地面。" },
      冬: { label: "冬海沉深", adjust: "火", reading: "冬生壬水格局大、直覺強但偏內斂；引入「火（溫暖行動力與明確時程）」能化構想為實績。" }
    },
    癸: {
      春: { label: "春露滋養", adjust: "金", reading: "春季癸水溫潤敏銳、富有共感；搭配「金（清晰界線與決策原則）」能避免被情緒過度消耗。" },
      夏: { label: "夏泉求源", adjust: "金", reading: "夏季水氣易蒸發，對環境變化特別有感；多補「金（規律作息與專業充電）」最能恢復穩定。" },
      秋: { label: "秋雨清朗", adjust: "火", reading: "秋季癸水思緒清晰、善於長線規劃；適度加入「火（主動表達與實踐勇氣）」能更快抓住機會。" },
      冬: { label: "冬雪靜思", adjust: "火", reading: "冬季癸水洞察力極深、耐得住寂寞；最需要「火（正向社群與階段性回饋）」點亮行動節奏。" }
    }
  };

  // 現代人生維度一：事業與天賦原型（依月支本氣／主星十神）
  const CAREER_BY_TEN_GOD = {
    比肩: { role: "獨立專業者／平行協作者", text: "重視自主權與專業話語權，適合能獨當一面、或與同儕平起平坐合作的職場環境。" },
    劫財: { role: "團隊拓荒者／跨界推手", text: "適合高互動、有競爭張力的場域，擅長串聯人脈與搶佔先機，但分工與權責宜提前寫明。" },
    食神: { role: "專業創作者／體驗設計師", text: "適合靠長期累積的專業、品味與穩定輸出來建立口碑，在信任度高的團隊中發揮最佳。" },
    傷官: { role: "破局創新者／策劃表達者", text: "擅長挑戰舊框架、提出耳目一新的解決方案，在顧問、設計、內容或新創題目特別亮眼。" },
    偏財: { role: "商業開發者／資源整合者", text: "對市場變化與機會敏銳，適合業務拓展、跨界專案、行銷企劃或同時經營多元副線。" },
    正財: { role: "穩健經營者／營運專家", text: "擅長把流程管好、控制成本並穩定產出，適合財務、專案管理、營運與重視長期累積的領域。" },
    七殺: { role: "高壓解題者／專案指揮官", text: "抗壓性高、遇強則強，越有挑戰與明確指標越能激發潛能，適合危機處理與開疆闢土角色。" },
    正官: { role: "制度建立者／團隊管理者", text: "重承諾、守規矩、值得信賴，適合管理職、法務品管、制度規劃或重視聲譽與資歷的組織。" },
    偏印: { role: "深度研究者／策略思考者", text: "對冷門知識、系統邏輯或新興技術特別敏銳，適合研發、數據分析、顧問與非典型專業。" },
    正印: { role: "知識傳承者／支持型核心", text: "學習吸收快、包容力強，容易得長輩與主管賞識，適合教育培訓、幕僚規劃與專業深造路線。" }
  };

  // 現代人生維度三：感情與人際互動（依日支夫妻宮本氣十神）
  const LOVE_BY_TEN_GOD = {
    比肩: { style: "像戰友般的平等關係", text: "重視彼此的獨立空間與尊重，理想相處是並肩成長，而不是過度黏膩或單方控制。" },
    劫財: { style: "直率熱烈、重視默契", text: "互動節奏明快，容易被個性鮮明的人吸引；記得留意金錢界線與情緒上頭時的說話口氣。" },
    食神: { style: "溫柔舒服的長期陪伴", text: "看重生活質感、情緒穩定與日常分享，懂得照顧對方，屬於越相處越舒服的關係類型。" },
    傷官: { style: "追求靈魂共鳴與新鮮感", text: "期待對象聰明有趣、能接住你的想法；溝通時偶爾放下完美標準，關係會輕鬆許多。" },
    偏財: { style: "大方健談、重視互動氛圍", text: "人緣與異性緣通常不錯，喜歡開朗有趣的伴侶；穩定投入與主動報備能大大增加信任感。" },
    正財: { style: "踏實務實、講究承諾", text: "挑選對象偏向實際與可靠，願意為共同生活規劃付出；偶爾表達浪漫與感謝會更加分。" },
    七殺: { style: "張力鮮明、重原則與保護欲", text: "感情投入深、對對象標準高，容易吸引很有主見的人；學會分工與放下硬碰硬是關鍵。" },
    正官: { style: "重視責任與社會認同", text: "傾向穩重、有擔當且節奏清晰的關係，喜歡把承諾落實，但有時別忘了放鬆做自己。" },
    偏印: { style: "內斂慢熱、需要深度理解", text: "非常重視心理安全感與獨處充電時間，一旦認定對方會非常專一，適度說出需求更不易誤解。" },
    正印: { style: "溫暖包容、喜歡彼此照顧", text: "在關係中樂於支持對方，也渴望被溫柔回應；保持適度雙向付出，避免單方面扛下過多。" }
  };

  // 宮位 × 十神 語意短評（供四柱宮位升級使用）
  const PALACE_FOCUS_PREFIX = [
    "早年成長氛圍與給人的第一印象",
    "進入職場後的處事風格與環境節奏",
    "卸下防備後的真實內在與伴侶互動",
    "中後期累積的作品成果與未來願景"
  ];

  function translateNatalInteraction(rel) {
    const pairTitle = rel.pillarALabel + " × " + rel.pillarBLabel + "（" + rel.pairText + "）";
    const spanNote = rel.adjacent ? "兩柱相鄰，體感較直接明顯。" : "兩柱相隔，多在特定大運或流年被引動。";
    const isDay = rel.pillarAIndex === 2 || rel.pillarBIndex === 2;
    const isMonth = rel.pillarAIndex === 1 || rel.pillarBIndex === 1;

    if (rel.relationType === "clash") {
      return {
        badge: isDay ? "內外拉扯・主動換軌" : (isMonth ? "環境變動・彈性適應" : "張力鮮明・破框突破"),
        tone: "dynamic",
        plainText: isDay
          ? "自我想法與外在角色較容易出現拉扯，不愛被單一框架綁死，適合保有彈性與移動空間的生活方式。"
          : "原局自帶推動變動的能量，人生關鍵轉折多半來自環境切換或主動打破現狀，越早規劃越順手。",
        principle: pairTitle + "｜" + rel.relationLabel + "。" + spanNote
      };
    }
    if (rel.relationType === "combine" || rel.relationType === "halfTrine") {
      return {
        badge: isDay ? "連結緊密・重情協作" : "資源聚合・貴人默契",
        tone: "positive",
        plainText: isDay
          ? "內在與外在資源連結緊密，重視默契與夥伴關係，合作或建立長期關係時容易互相成就。"
          : "不同領域的資源容易彼此支援、產生綜效，適合走合作共創、整合跨界資源的路線。",
        principle: pairTitle + "｜" + rel.relationLabel + "。" + spanNote
      };
    }
    if (rel.pairText.includes("自刑")) {
      return {
        badge: "自我要求高・留意內耗",
        tone: "caution",
        plainText: "內心容易反覆檢視自己、對細節與標準要求特別嚴格；為自己訂出清楚的「收工與放過界線」會輕鬆很多。",
        principle: pairTitle + "｜" + rel.relationLabel + "。" + spanNote
      };
    }
    return {
      badge: "細部磨合・溝通提醒",
      tone: "caution",
      plainText: "在相關領域較容易因期待落差或表達方式不同而產生細微摩擦，重要約定先講清楚反而能轉化為互補。",
      principle: pairTitle + "｜" + rel.relationLabel + "。" + spanNote
    };
  }

  function buildWealthInsight(chart, dmEl) {
    const counts = chart.tenGodCounts || {};
    const zhengCai = counts["正財"] || 0;
    const pianCai = counts["偏財"] || 0;
    const wealthTotal = zhengCai + pianCai;
    const outputTotal = (counts["食神"] || 0) + (counts["傷官"] || 0);
    const peerTotal = (counts["比肩"] || 0) + (counts["劫財"] || 0);

    if (outputTotal >= 2.0 && wealthTotal >= 0.6) {
      return {
        style: "食傷生財型（靠專業變現）",
        text: "特別適合把「技能、作品、內容或創意」直接轉化為收入來源，持續打磨代表作會是最穩的財富槓桿。"
      };
    }
    if (pianCai > zhengCai && pianCai >= 1.0) {
      return {
        style: "機會敏銳型（多元開源）",
        text: "對商業模式、副業或跨界資源特別敏感，適合建立多元收入；同時建議強制分帳戶預留備用金，降低現金流波動。"
      };
    }
    if (zhengCai >= 1.0) {
      return {
        style: "穩健累積型（複利思維）",
        text: "重視踏實回報與收支秩序，非常適合靠本業深耕搭配定期定額與資產配置，時間拉長優勢非常明顯。"
      };
    }
    if (peerTotal >= 2.5) {
      return {
        style: "行動合作型（留意合夥界線）",
        text: "人際與合作機會多，但財務也容易因人情、社交或合夥而流出；大額決策先寫清條款與分潤原則最安心。"
      };
    }
    const wealthEl = CONTROLS[dmEl];
    return {
      style: "務實規劃型（能量流動在「" + wealthEl + "」）",
      text: "財務表現偏向跟著專業累積與大運節奏逐步放大，先確立明確存錢與投資紀律，比追逐短期機會更有勝算。"
    };
  }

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
      ? "明字未見「" + fe.missing.join("、") + "」（不代表完全缺失，需合併地支藏干與大運觀察；切勿單純「缺什麼就補什麼」）。"
      : "五行明字俱全，基礎結構相對完整。";

    // 四季調候解讀（日主 × 出生月令季節）
    const monthBranchText = chart.pillars[1].branchText || "";
    const seasonName = SEASON_BY_BRANCH[monthBranchText] || "春";
    const seasonMap = DAY_MASTER_SEASON[dm] || DAY_MASTER_SEASON["甲"];
    const seasonInfo = seasonMap[seasonName] || seasonMap["春"];

    // 綜合「扶抑」與「調候」給出加分與留意元素
    const favorableSet = new Set();
    if (favorableHint) favorableSet.add(favorableHint);
    if (seasonInfo && seasonInfo.adjust) favorableSet.add(seasonInfo.adjust);
    const favorableElements = Array.from(favorableSet);

    const cautionSet = new Set();
    if (strengthLabel === "偏強") {
      cautionSet.add(dmEl);
      if (fe.strongest !== favorableHint) cautionSet.add(fe.strongest);
    } else if (strengthLabel === "偏弱") {
      cautionSet.add(CONTROLLED_BY[dmEl]);
      if (fe.strongest !== dmEl && fe.strongest !== supportEl) cautionSet.add(fe.strongest);
    } else if (fe.percentages[fe.strongest] >= 35) {
      cautionSet.add(fe.strongest);
    }
    const cautionElements = Array.from(cautionSet).filter((e) => !favorableSet.has(e));
    const balanceReason =
      "綜合「扶抑強弱（" + strengthLabel + "）」與「" + seasonName + "季調候（" + seasonInfo.label + "）」：優先引入「" +
      favorableElements.join("、") + "」有助整體流暢" +
      (cautionElements.length > 0 ? "，而「" + cautionElements.join("、") + "」比例較易偏高或增加消耗，留意適度節制即可。" : "。");

    const topTenGods = Object.entries(chart.tenGodCounts || {}).slice(0, 3);
    const tenGodInsights = topTenGods.map(([name, score]) => ({
      name,
      score,
      text: TEN_GOD_SUMMARY[name] || ""
    }));

    const dayMainHidden = chart.pillars[2].hiddenStems && chart.pillars[2].hiddenStems[0]
      ? chart.pillars[2].hiddenStems[0].tenGod
      : "—";
    const monthMainHidden = chart.pillars[1].hiddenStems && chart.pillars[1].hiddenStems[0]
      ? chart.pillars[1].hiddenStems[0].tenGod
      : chart.pillars[1].tenGod;

    // 原局四柱內部合沖刑害
    const engineRef = typeof root !== "undefined" && root.BaziEngine ? root.BaziEngine : null;
    const rawNatal = engineRef && typeof engineRef.analyzeNatalInteractions === "function"
      ? engineRef.analyzeNatalInteractions(chart.pillars)
      : { items: [], hasAny: false };
    const natalInteractions = rawNatal.items.slice(0, 6).map(translateNatalInteraction);

    // 現代人生三大維度：事業與天賦 / 財富與資源 / 感情與人際
    const careerInfo = CAREER_BY_TEN_GOD[monthMainHidden] || CAREER_BY_TEN_GOD[chart.pillars[1].tenGod] || CAREER_BY_TEN_GOD["正官"];
    const loveInfo = LOVE_BY_TEN_GOD[dayMainHidden] || LOVE_BY_TEN_GOD["食神"];
    const wealthInfo = buildWealthInsight(chart, dmEl);
    const dayRelNote = rawNatal.items.find((r) => r.pillarAIndex === 2 || r.pillarBIndex === 2);
    const loveExtra = dayRelNote
      ? (dayRelNote.relationType === "clash"
        ? " 原局夫妻宮帶沖（" + dayRelNote.pairText + "），相處上特別需要保有彈性與彼此空間。"
        : (dayRelNote.relationType === "combine" || dayRelNote.relationType === "halfTrine"
          ? " 原局夫妻宮帶合（" + dayRelNote.pairText + "），對情感連結與陪伴感相當重視。"
          : ""))
      : "";

    const lifeDimensions = [
      {
        key: "career",
        label: "事業與天賦模式",
        badge: careerInfo.role,
        text: careerInfo.text,
        basis: "主要依據月令本氣「" + monthMainHidden + "」（月支 " + monthBranchText + "）與職場宮位結構推論。"
      },
      {
        key: "wealth",
        label: "財富與資源習慣",
        badge: wealthInfo.style,
        text: wealthInfo.text,
        basis: "綜合檢視命盤內「正財、偏財、食傷、比劫」之藏透權重分佈。"
      },
      {
        key: "relationship",
        label: "感情與人際互動",
        badge: loveInfo.style,
        text: loveInfo.text + loveExtra,
        basis: "主要依據日支夫妻宮「" + chart.pillars[2].branchText + "」本氣「" + dayMainHidden + "」與原局合沖互動推論。"
      }
    ];

    const yearTenDesc = TEN_GOD_SUMMARY[chart.pillars[0].tenGod] || "展現個人早年背景與外部連結特質。";
    const monthTenDesc = TEN_GOD_SUMMARY[monthMainHidden] || "決定職場行動模式與生活主節奏。";
    const hourTenDesc = isTimeUnknown ? "" : (TEN_GOD_SUMMARY[chart.pillars[3].tenGod] || "影響長期規劃與自我表達延伸。");

    const palaceNotes = [
      {
        title: "年柱（" + chart.pillars[0].ganZhi + "）",
        scope: "早年環境與第一印象",
        text: PALACE_FOCUS_PREFIX[0] + "偏重「" + chart.pillars[0].tenGod + "」氣質：" + yearTenDesc,
        basis: "天干十神：" + chart.pillars[0].tenGod + "｜納音：" + chart.pillars[0].nayin + "｜空亡：" + chart.pillars[0].kongWang
      },
      {
        title: "月柱（" + chart.pillars[1].ganZhi + "）",
        scope: "性格主軸與事業場域",
        text: PALACE_FOCUS_PREFIX[1] + "由月令「" + monthMainHidden + "」定調：" + monthTenDesc + "（月令屬" + monthBranchEl + "，" + (monthSupport ? "對日主形成生扶助力" : "對日主帶來磨練與輸出考驗") + "。）",
        basis: "天干十神：" + chart.pillars[1].tenGod + "｜月支本氣：" + monthMainHidden + "｜納音：" + chart.pillars[1].nayin
      },
      {
        title: "日柱（" + chart.pillars[2].ganZhi + "）",
        scope: "核心自我與親密關係",
        text: PALACE_FOCUS_PREFIX[2] + "帶有「" + dayMainHidden + "」底色：" + loveInfo.style + "——" + loveInfo.text,
        basis: "日主：" + dm + dmEl + "｜日支本氣：" + dayMainHidden + "｜十二長生：" + chart.pillars[2].changSheng
      },
      {
        title: isTimeUnknown ? "時柱（未填時辰）" : "時柱（" + chart.pillars[3].ganZhi + "）",
        scope: "創造力、晚年與未來願景",
        text: isTimeUnknown
          ? "目前未填寫出生時辰，暫以三柱進行本命解析；補齊時辰後可進一步檢視晚年狀態、子女緣與個人作品延伸能量。"
          : PALACE_FOCUS_PREFIX[3] + "呼應「" + chart.pillars[3].tenGod + "」特質：" + hourTenDesc,
        basis: isTimeUnknown
          ? "尚未提供出生時辰，時柱暫略。"
          : "天干十神：" + chart.pillars[3].tenGod + "｜納音：" + chart.pillars[3].nayin + "｜十二長生：" + chart.pillars[3].changSheng
      }
    ];

    const tipEl = ELEMENT_TIPS[favorableElements[0]] ? favorableElements[0] : weakestEl;
    const tip = ELEMENT_TIPS[tipEl] || ELEMENT_TIPS["木"];

    const plainSummaryLines = [
      "【丁丁解析命盤・本命摘要】",
      "四柱八字：" + chart.pillars.map((p) => p.unknown ? "時柱未知" : p.ganZhi).join(" "),
      "日主特質：" + dm + dmEl + "（" + trait.symbol + "）｜" + seasonName + "季「" + seasonInfo.label + "」",
      trait.headline,
      "季節調候：" + seasonInfo.reading,
      "強弱平衡：" + (isTimeUnknown ? strengthLabel + "（三柱估算）" : strengthLabel) + "｜加分元素：" + favorableElements.join("、") + (cautionElements.length ? "｜留意元素：" + cautionElements.join("、") : ""),
      "事業天賦：" + careerInfo.role + " — " + careerInfo.text,
      "財富模式：" + wealthInfo.style + " — " + wealthInfo.text,
      "感情人際：" + loveInfo.style + " — " + loveInfo.text + loveExtra,
      "日常建議：參考平衡元素「" + tipEl + "」，色系 " + tip.colors + "；" + tip.habits
    ];

    return {
      dayMasterSymbol: trait.symbol,
      dayMasterHeadline: trait.headline,
      dayMasterTags: trait.tags,
      dayMasterTitle: dm + dmEl + "（" + chart.meta.dayMasterYinYang + dmEl + "｜" + trait.symbol + "）",
      dayMasterSummary: trait.summary,
      dayMasterReminder: trait.reminder,
      seasonName,
      seasonLabel: seasonInfo.label,
      seasonReading: seasonInfo.reading,
      strengthLabel: isTimeUnknown ? strengthLabel + "（三柱估算）" : strengthLabel,
      selfStrengthScore,
      balanceNote,
      elementHeadline: "能量最高：「" + fe.strongest + "」（" + fe.percentages[fe.strongest] + "%）｜相對偏弱：「" + weakestEl + "」（" + fe.percentages[weakestEl] + "%）",
      missingText,
      favorableHint,
      favorableElements,
      cautionElements,
      balanceReason,
      lifestyleTip: "參考平衡元素「" + tipEl + "」——色系建議：" + tip.colors + "；日常習慣：" + tip.habits,
      natalInteractions,
      lifeDimensions,
      tenGodInsights,
      palaceNotes,
      plainSummaryText: plainSummaryLines.join("\n"),
      disclaimer: "說明：本工具採傳統干支曆法與節氣模型運算，解析內容僅供民俗文化研究與自我探索參考，不構成醫療、投資或重大人生決策依據。"
    };
  }

  /**
   * 降維翻譯：將選定流年＋大運＋沖合刑害轉譯為現代白話生活標籤（點擊才展開命理依據）
   */
  function generateYearModernInsights(chart, luckPillar, flowYear, interactions, energy) {
    const plainTags = [];
    const seenBadges = new Set();

    const addTag = (tagObj) => {
      if (!tagObj || seenBadges.has(tagObj.badge)) return;
      seenBadges.add(tagObj.badge);
      plainTags.push(tagObj);
    };

    // 1. 流年天干主氣轉譯
    const stemTag = TEN_GOD_MODERN_TAGS[flowYear.tenGod];
    if (stemTag) {
      addTag({
        badge: stemTag.badge,
        tone: stemTag.tone,
        plainText: stemTag.plainText,
        principle: flowYear.year + "（" + flowYear.ganZhi + "年）天干「" + flowYear.ganZhi[0] + "」對應日主為「" + flowYear.tenGod + "」，主導該年外在顯性課題與行動節奏。"
      });
    }

    // 2. 流年地支本氣補充（若與天干不同）
    if (flowYear.branchTenGod && flowYear.branchTenGod !== flowYear.tenGod) {
      const branchTag = TEN_GOD_MODERN_TAGS[flowYear.branchTenGod];
      if (branchTag) {
        addTag({
          badge: "內在底層・" + branchTag.badge,
          tone: branchTag.tone,
          plainText: branchTag.plainText,
          principle: flowYear.year + " 年地支「" + flowYear.ganZhi[1] + "」本氣為「" + flowYear.branchTenGod + "」，代表實際落地的資源與底層感受。"
        });
      }
    }

    // 3. 本命盤「沖、合、刑、害」化學反應轉譯
    const relList = interactions && Array.isArray(interactions.items) ? interactions.items : [];
    for (const rel of relList.slice(0, 3)) {
      const area = PALACE_MODERN_AREA[rel.pillarIndex] || PALACE_MODERN_AREA[0];
      if (rel.relationType === "clash") {
        addTag({
          badge: area.short + "變動期",
          tone: "dynamic",
          plainText: "「" + area.name + "」容易出現換軌、搬遷、調整分工或打破舊習慣的契機，主動規劃比被動應對更順手。",
          principle: "流年「" + flowYear.ganZhi + "」與本命" + rel.pillarLabel + "形成「" + rel.pairText + "」（" + rel.relationLabel + "），直接觸動" + area.name + "。"
        });
      } else if (rel.relationType === "combine" || rel.relationType === "halfTrine") {
        addTag({
          badge: area.short + "資源合流",
          tone: "positive",
          plainText: "「" + area.name + "」互動順暢、容易出現合作契機、新連結或關鍵助力，適合主動推進重要計畫。",
          principle: "流年「" + flowYear.ganZhi + "」與本命" + rel.pillarLabel + "形成「" + rel.pairText + "」（" + rel.relationLabel + "），對" + area.name + "產生合聚效應。"
        });
      } else if (rel.relationType === "punish" || rel.relationType === "harm") {
        addTag({
          badge: area.short + "溝通與節奏提醒",
          tone: "caution",
          plainText: "「" + area.name + "」較容易因細節落差、誤解或過度操心產生磨合，重要約定先白紙黑字確認並留足休息時間。",
          principle: "流年「" + flowYear.ganZhi + "」與本命" + rel.pillarLabel + "形成「" + rel.pairText + "」（" + rel.relationLabel + "），提醒留意" + area.name + "的細部摩擦。"
        });
      }
    }

    // 4. 若無明顯沖合，補上平穩節奏標籤
    if (relList.length === 0) {
      addTag({
        badge: "平穩累積・自主掌控",
        tone: "positive",
        plainText: "這一年本命四柱未受劇烈沖刑干擾，外在變數較低，很適合按自己的節奏扎實推進長期目標。",
        principle: "流年「" + flowYear.ganZhi + "」與本命四柱無明顯六沖、相刑或相害，干支能量流動平緩。"
      });
    }

    const sortedDims = (energy && Array.isArray(energy.dimensions))
      ? energy.dimensions.slice().sort((a, b) => b.score - a.score)
      : [];
    const topDim = sortedDims[0] ? sortedDims[0].label : "整體節奏";
    const lowDim = sortedDims.length > 0 ? sortedDims[sortedDims.length - 1].label : "身心平衡";

    const luckLabel = luckPillar ? "「" + luckPillar.ganZhi + "」大運下，" : "";
    const yearHeadline =
      flowYear.year + " 年屬於「" + (energy ? energy.trendTag : "穩步推進") + "」節奏——" +
      luckLabel + "亮點集中在「" + topDim + "」，同時記得多照顧「" + lowDim + "」。";

    return {
      yearHeadline,
      plainTags,
      topDimension: topDim,
      watchDimension: lowDim
    };
  }

  const api = {
    generateInterpretation,
    generateYearModernInsights
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.BaziInterpret = api;
})(typeof window !== "undefined" ? window : globalThis);

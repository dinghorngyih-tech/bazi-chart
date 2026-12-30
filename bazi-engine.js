/**
 * bazi-engine.js — 純原生 JS 四柱八字與高精度天文節氣核心引擎（零外部依賴）
 * 支援：1900–2100 年高精度節氣計算（VSOP87D 地球軌跡 + IAU 1980 章動 + ΔT 校正，誤差 < 1 分鐘）、
 * 高精度真太陽時校正、早/晚子時切換、精確至年/月/日/時之大運起運推算、
 * 藏干、十神、五行比例、納音、空亡、十二長生、沖合刑害與流年能量評估。
 */
(function (root) {
  "use strict";

  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const ELEMENTS = ["木", "火", "土", "金", "水"];

  const STEM_ELEMENT = ["木", "木", "火", "火", "土", "土", "金", "金", "水", "水"];
  const STEM_YINYANG = ["陽", "陰", "陽", "陰", "陽", "陰", "陽", "陰", "陽", "陰"]; // 0=陽 1=陰
  const BRANCH_ELEMENT = ["水", "土", "木", "木", "土", "火", "火", "土", "金", "金", "土", "水"];
  const BRANCH_ZODIAC = ["鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"];

  // 地支藏干（依 本氣、中氣、餘氣 排列）
  const HIDDEN_STEMS = [
    [9],          // 子: 癸
    [5, 9, 7],    // 丑: 己癸辛
    [0, 2, 4],    // 寅: 甲丙戊
    [1],          // 卯: 乙
    [4, 1, 9],    // 辰: 戊乙癸
    [2, 6, 4],    // 巳: 丙庚戊
    [3, 5],       // 午: 丁己
    [5, 3, 1],    // 未: 己丁乙
    [6, 8, 4],    // 申: 庚壬戊
    [7],          // 酉: 辛
    [4, 7, 3],    // 戌: 戊辛丁
    [8, 0]        // 亥: 壬甲
  ];
  const HIDDEN_WEIGHTS = [1.0, 0.6, 0.3];

  // 六十甲子納音（每兩柱共用一個納音，共 30 組）
  const NAYIN_30 = [
    "海中金", "爐中火", "大林木", "路旁土", "劍鋒金",
    "山頭火", "澗下水", "城頭土", "白蠟金", "楊柳木",
    "泉中水", "屋上土", "霹靂火", "松柏木", "長流水",
    "沙中金", "山下火", "平地木", "壁上土", "金箔金",
    "覆燈火", "天河水", "大驛土", "釵釧金", "桑柘木",
    "大溪水", "沙中土", "天上火", "石榴木", "大海水"
  ];

  // 十二長生名稱與各天干「長生」所在地支索引（甲亥 乙午 丙寅 丁酉 戊寅 己酉 庚巳 辛子 壬申 癸卯）
  const CHANGSHENG_NAMES = [
    "長生", "沐浴", "冠帶", "臨官", "帝旺", "衰",
    "病", "死", "墓", "絕", "胎", "養"
  ];
  const CHANGSHENG_START = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];

  // 12 個「節」太陽黃經度數與對應月支（以立春為正月寅起算）
  const JIE_TERMS = [
    { name: "小寒", lon: 285, monthBranch: 1, monthOrder: 12 },
    { name: "立春", lon: 315, monthBranch: 2, monthOrder: 1 },
    { name: "驚蟄", lon: 345, monthBranch: 3, monthOrder: 2 },
    { name: "清明", lon: 15,  monthBranch: 4, monthOrder: 3 },
    { name: "立夏", lon: 45,  monthBranch: 5, monthOrder: 4 },
    { name: "芒種", lon: 75,  monthBranch: 6, monthOrder: 5 },
    { name: "小暑", lon: 105, monthBranch: 7, monthOrder: 6 },
    { name: "立秋", lon: 135, monthBranch: 8, monthOrder: 7 },
    { name: "白露", lon: 165, monthBranch: 9, monthOrder: 8 },
    { name: "寒露", lon: 195, monthBranch: 10, monthOrder: 9 },
    { name: "立冬", lon: 225, monthBranch: 11, monthOrder: 10 },
    { name: "大雪", lon: 255, monthBranch: 0, monthOrder: 11 }
  ];

  const TEN_GOD_NAMES = {
    same_same: "比肩",
    same_diff: "劫財",
    gen_same: "食神",
    gen_diff: "傷官",
    ctrl_same: "偏財",
    ctrl_diff: "正財",
    ctrlby_same: "七殺",
    ctrlby_diff: "正官",
    genby_same: "偏印",
    genby_diff: "正印"
  };

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function normalizeAngle(deg) {
    return mod(deg, 360);
  }

  function angleDiff(a, b) {
    let d = normalizeAngle(a - b);
    if (d > 180) d -= 360;
    return d;
  }

  // 公曆年月日時轉儒略日 (Julian Day, UTC)
  function toJulianDay(year, month, day, hourFractionUtc) {
    let y = year;
    let m = month;
    if (m <= 2) {
      y -= 1;
      m += 12;
    }
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) +
      Math.floor(30.6001 * (m + 1)) +
      day + (hourFractionUtc || 0) / 24 + B - 1524.5;
  }

  function jdToUtcMs(jd) {
    return (jd - 2440587.5) * 86400000;
  }

  function utcMsToJd(ms) {
    return ms / 86400000 + 2440587.5;
  }

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  /**
   * VSOP87D 地球日心黃經週期項（L0–L5，Bretagnon & Francou 1988；振幅單位 10^-8 rad）
   * 搭配 IAU 1980 章動與光行差校正，太陽視黃經精度可達角秒等級（節氣時刻誤差 < 1 分鐘）。
   */
  const VSOP87D_EARTH_L = [
    [
      [175347046, 0, 0], [3341656, 4.6692568, 6283.07585], [34894, 4.6261, 12566.1517],
      [3497, 2.7441, 5753.3849], [3418, 2.8289, 3.5231], [3136, 3.6277, 77713.7715],
      [2676, 4.4181, 7860.4194], [2343, 6.1352, 3930.2097], [1324, 0.7425, 11506.7698],
      [1273, 2.0371, 529.691], [1199, 1.1096, 1577.3435], [990, 5.233, 5884.927],
      [902, 2.045, 26.298], [857, 3.508, 398.149], [780, 1.179, 5223.694],
      [753, 2.533, 5507.553], [505, 4.583, 18849.228], [492, 4.205, 775.523],
      [357, 2.92, 0.067], [317, 5.849, 11790.629], [284, 1.899, 796.298],
      [271, 0.315, 10977.079], [243, 0.345, 5486.778], [206, 4.806, 2544.314],
      [205, 1.869, 5573.143], [202, 2.458, 6069.777], [156, 0.833, 213.299],
      [132, 3.411, 2942.463], [126, 1.083, 20.775], [115, 0.645, 0.98],
      [103, 0.636, 4694.003], [102, 0.976, 15720.839], [102, 4.267, 7.114],
      [99, 6.21, 2146.17], [98, 0.68, 155.42], [86, 5.98, 161000.69],
      [85, 1.3, 6275.96], [85, 3.67, 71430.7], [80, 1.81, 17260.15],
      [79, 3.04, 12036.46], [75, 1.76, 5088.63], [74, 3.5, 3154.69],
      [74, 4.68, 801.82], [70, 0.83, 9437.76], [62, 3.98, 8827.39],
      [61, 1.82, 7084.9], [57, 2.78, 6286.6], [56, 4.39, 14143.5],
      [56, 3.47, 6279.55], [52, 0.19, 12139.55], [52, 1.33, 1748.02],
      [51, 0.28, 5856.48], [49, 0.49, 1194.45], [41, 5.37, 8429.24],
      [41, 2.4, 19651.05], [39, 6.17, 10447.39], [37, 6.04, 10213.29],
      [37, 2.57, 1059.38], [36, 1.71, 2352.87], [36, 1.78, 6812.77],
      [33, 0.59, 17789.85], [30, 0.44, 83996.85], [30, 2.74, 1349.87],
      [25, 3.16, 4690.48]
    ],
    [
      [628331966747, 0, 0], [206059, 2.678235, 6283.07585], [4303, 2.6351, 12566.1517],
      [425, 1.59, 3.523], [119, 5.796, 26.298], [109, 2.966, 1577.344],
      [93, 2.59, 18849.23], [72, 1.14, 529.69], [68, 1.87, 398.15],
      [67, 4.41, 5507.55], [59, 2.89, 5223.69], [56, 2.17, 155.42],
      [45, 0.4, 796.3], [36, 0.47, 775.52], [29, 2.65, 7.11],
      [21, 5.34, 0.98], [19, 1.85, 5486.78], [19, 4.97, 213.3],
      [17, 2.99, 6275.96], [16, 0.03, 2544.31], [16, 1.43, 2146.17],
      [15, 1.21, 10977.08], [12, 2.83, 1748.02], [12, 3.26, 5088.63],
      [12, 5.27, 1194.45], [12, 2.08, 4694], [11, 0.77, 553.57],
      [10, 1.3, 6286.6], [10, 4.24, 1349.87], [9, 2.7, 242.73],
      [9, 5.64, 951.72], [8, 5.3, 2352.87], [6, 2.65, 9437.76],
      [6, 4.67, 4690.48]
    ],
    [
      [52919, 0, 0], [8720, 1.0721, 6283.0758], [309, 0.867, 12566.152],
      [27, 0.05, 3.52], [16, 5.19, 26.3], [16, 3.68, 155.42],
      [10, 0.76, 18849.23], [9, 2.06, 77713.77], [7, 0.83, 775.52],
      [5, 4.66, 1577.34], [4, 1.03, 7.11], [4, 3.44, 5573.14],
      [3, 5.14, 796.3], [3, 6.05, 5507.55], [3, 1.19, 242.73],
      [3, 6.12, 529.69], [3, 0.31, 398.15], [3, 2.28, 553.57],
      [2, 4.38, 5223.69], [2, 3.75, 0.98]
    ],
    [
      [289, 5.844, 6283.076], [35, 0, 0], [17, 5.49, 12566.15],
      [3, 5.2, 155.42], [1, 4.72, 3.52], [1, 5.3, 18849.23], [1, 5.97, 242.73]
    ],
    [[114, 3.142, 0], [8, 4.13, 6283.08], [1, 3.84, 12566.15]],
    [[1, 3.14, 0]]
  ];

  // IAU 1980 黃經章動與交角章動主要 20 項：[D, M, M', F, Ω, Δψ0, ΔψT, Δε0, ΔεT]（單位 0.0001 角秒）
  const IAU1980_NUTATION = [
    [0, 0, 0, 0, 1, -171996, -174.2, 92025, 8.9],
    [-2, 0, 0, 2, 2, -13187, -1.6, 5736, -3.1],
    [0, 0, 0, 2, 2, -2274, -0.2, 977, -0.5],
    [0, 0, 0, 0, 2, 2062, 0.2, -895, 0.5],
    [0, 1, 0, 0, 0, 1426, -3.4, 54, -0.1],
    [0, 0, 1, 0, 0, 712, 0.1, -7, 0],
    [-2, 1, 0, 2, 2, -517, 1.2, 224, -0.6],
    [0, 0, 0, 2, 1, -386, -0.4, 200, 0],
    [0, 0, 1, 2, 2, -301, 0, 129, -0.1],
    [-2, -1, 0, 2, 2, 217, -0.5, -95, 0.3],
    [-2, 0, 1, 0, 0, -158, 0, 0, 0],
    [-2, 0, 0, 2, 1, 129, 0.1, -70, 0],
    [0, 0, -1, 2, 2, 123, 0, -53, 0],
    [2, 0, 0, 0, 0, 63, 0, 0, 0],
    [0, 0, 1, 0, 1, 63, 0.1, -33, 0],
    [2, 0, -1, 2, 2, -59, 0, 26, 0],
    [0, 0, -1, 0, 1, -58, -0.1, 32, 0],
    [0, 0, 1, 2, 1, -51, 0, 27, 0],
    [-2, 0, 2, 0, 0, 48, 0, 0, 0],
    [0, 0, -2, 2, 1, 46, 0, -24, 0]
  ];

  // IERS 2005–2026 實測 ΔT（TT - UT1，秒）關鍵節點
  const IERS_DELTAT_ANCHORS = [
    [2005, 64.69],
    [2010, 66.07],
    [2015, 67.64],
    [2020, 69.36],
    [2026, 69.18]
  ];

  /**
   * ΔT = TT - UT（秒），結合 NASA Espenak & Meeus (2006) 分段多項式與 2005–2026 IERS 實測值。
   */
  function deltaTSeconds(decimalYear) {
    const y = Number(decimalYear);
    if (!Number.isFinite(y)) return 69.18;
    if (y < 1920) {
      const t = y - 1900;
      return -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t * t * t - 0.000197 * Math.pow(t, 4);
    }
    if (y < 1941) {
      const t = y - 1920;
      return 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t * t * t;
    }
    if (y < 1961) {
      const t = y - 1950;
      return 29.07 + 0.407 * t - (t * t) / 233 + (t * t * t) / 2547;
    }
    if (y < 1986) {
      const t = y - 1975;
      return 45.45 + 1.067 * t - (t * t) / 260 - (t * t * t) / 718;
    }
    if (y < 2005) {
      const t = y - 2000;
      return (
        63.86 +
        0.3345 * t -
        0.060374 * t * t +
        0.0017275 * t * t * t +
        0.000651814 * Math.pow(t, 4) +
        0.00002373599 * Math.pow(t, 5)
      );
    }
    if (y <= 2026) {
      for (let i = 0; i < IERS_DELTAT_ANCHORS.length - 1; i++) {
        const a = IERS_DELTAT_ANCHORS[i];
        const b = IERS_DELTAT_ANCHORS[i + 1];
        if (y <= b[0]) {
          const frac = (y - a[0]) / (b[0] - a[0]);
          return a[1] + frac * (b[1] - a[1]);
        }
      }
      return 69.18;
    }
    if (y < 2050) {
      const t = y - 2026;
      return 69.18 + 0.22 * t + 0.0055 * t * t;
    }
    const u = (y - 1820) / 100;
    return -20 + 32 * u * u - 0.5628 * (2150 - y);
  }

  function evalVsopSeries(groups, tau) {
    let total = 0;
    let tauPow = 1;
    for (let p = 0; p < groups.length; p++) {
      const terms = groups[p];
      let sum = 0;
      for (let i = 0; i < terms.length; i++) {
        sum += terms[i][0] * Math.cos(terms[i][1] + terms[i][2] * tau);
      }
      total += sum * tauPow;
      tauPow *= tau;
    }
    return total * 1e-8;
  }

  function computeNutationDeg(T) {
    const T2 = T * T;
    const T3 = T2 * T;
    const D = 297.85036 + 445267.111480 * T - 0.0019142 * T2 + T3 / 189474;
    const M = 357.52772 + 35999.050340 * T - 0.0001603 * T2 - T3 / 300000;
    const Mp = 134.96298 + 477198.867398 * T + 0.0086972 * T2 + T3 / 56250;
    const F = 93.27191 + 483202.017538 * T - 0.0036825 * T2 + T3 / 327270;
    const Om = 125.04452 - 1934.136261 * T + 0.0020708 * T2 + T3 / 450000;

    let sumPsi = 0;
    let sumEps = 0;
    for (let i = 0; i < IAU1980_NUTATION.length; i++) {
      const row = IAU1980_NUTATION[i];
      const arg = (row[0] * D + row[1] * M + row[2] * Mp + row[3] * F + row[4] * Om) * DEG2RAD;
      sumPsi += (row[5] + row[6] * T) * Math.sin(arg);
      sumEps += (row[7] + row[8] * T) * Math.cos(arg);
    }
    return {
      dPsiDeg: sumPsi / 36000000,
      dEpsDeg: sumEps / 36000000
    };
  }

  /**
   * 計算 JDE（力學時 TT）下的太陽高精度視位置（VSOP87D + IAU 1980 章動 + 光行差）
   */
  function sunApparentPositionJde(jde) {
    const tau = (jde - 2451545.0) / 365250.0;
    const T = tau * 10.0;
    const Lrad = evalVsopSeries(VSOP87D_EARTH_L, tau);
    const Ldeg = normalizeAngle(Lrad * RAD2DEG);
    // 地心幾何黃經並套用動態黃道至 FK5 參考系微調（Meeus Ch. 25）
    const theta = normalizeAngle(Ldeg + 180 - 0.09033 / 3600);
    // 日地距離 R（AU）供精確光行差 -20.4898" / R 使用
    const Mrad = (357.52772 + 35999.050340 * T) * DEG2RAD;
    const R = 1.00014 - 0.016707 * Math.cos(Mrad) - 0.00014 * Math.cos(2 * Mrad);
    const { dPsiDeg, dEpsDeg } = computeNutationDeg(T);
    const aberrationDeg = -20.4898 / (3600 * R);
    const apparentLon = normalizeAngle(theta + dPsiDeg + aberrationDeg);

    // 黃赤交角（Meeus Eq. 22.3）
    const u = tau / 10;
    const eps0Arcsec =
      84381.448 +
      u * (-4680.93 + u * (-1.55 + u * (1999.25 + u * (-51.38 + u * (-249.67 + u * (-39.05 + u * (7.12 + u * (27.87 + u * (5.79 + u * 2.45)))))))));
    const trueObliquityDeg = eps0Arcsec / 3600 + dEpsDeg;

    return {
      apparentLon,
      dPsiDeg,
      trueObliquityDeg,
      tau
    };
  }

  function sunApparentLongitudeJde(jde) {
    return sunApparentPositionJde(jde).apparentLon;
  }

  /**
   * 高精度均時差（分鐘，Meeus Ch. 28 Eq. 28.3：E = 4(L0 - 0.0057183 - α + Δψ cos ε)）
   * 誤差小於 1 秒，用於真太陽時校正。
   */
  function equationOfTimeMinutes(jdUtc) {
    const decimalYear = 2000 + (jdUtc - 2451545.0) / 365.25;
    const jde = jdUtc + deltaTSeconds(decimalYear) / 86400;
    const pos = sunApparentPositionJde(jde);
    const tau = pos.tau;
    const L0 = normalizeAngle(
      280.4664567 +
      tau * (360007.6982779 + tau * (0.03032028 + tau * (1 / 49931 - tau / 15300 - (tau * tau) / 2000000)))
    );
    const lamRad = pos.apparentLon * DEG2RAD;
    const epsRad = pos.trueObliquityDeg * DEG2RAD;
    const alphaDeg = normalizeAngle(Math.atan2(Math.cos(epsRad) * Math.sin(lamRad), Math.cos(lamRad)) * RAD2DEG);
    let diffDeg = angleDiff(L0 - 0.0057183 - alphaDeg + pos.dPsiDeg * Math.cos(epsRad), 0);
    return diffDeg * 4;
  }

  const solarTermCache = new Map();

  // 在力學時 JDE 以 48 步二分法求解太陽視黃經交節時刻，再扣減 ΔT 換算為標準 UTC 毫秒
  function findSolarTermUtcMs(year, targetLon, approxMonth) {
    const startJde = toJulianDay(year, approxMonth, 1, 0) - 2;
    const endJde = startJde + 14;
    let lo = startJde;
    let hi = endJde;

    // 確保區間包夾目標黃經
    let fLo = angleDiff(sunApparentLongitudeJde(lo), targetLon);
    let fHi = angleDiff(sunApparentLongitudeJde(hi), targetLon);
    if (fLo > 0) {
      lo -= 10;
    }
    if (fHi < 0) {
      hi += 10;
    }

    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      const diff = angleDiff(sunApparentLongitudeJde(mid), targetLon);
      if (diff >= 0) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    const jde = (lo + hi) / 2;
    const dtSec = deltaTSeconds(year + (approxMonth - 0.5) / 12);
    const jdUtc = jde - dtSec / 86400;
    return jdToUtcMs(jdUtc);
  }

  function getJieTermsForYear(year) {
    if (solarTermCache.has(year)) return solarTermCache.get(year);
    const list = JIE_TERMS.map((term, idx) => {
      const approxMonth = idx + 1;
      const utcMs = findSolarTermUtcMs(year, term.lon, approxMonth);
      return {
        year,
        name: term.name,
        lon: term.lon,
        monthBranch: term.monthBranch,
        monthOrder: term.monthOrder,
        utcMs
      };
    });
    solarTermCache.set(year, list);
    return list;
  }

  // 四捨五入至最近整分（與中央氣象署、香港天文台日曆資料表慣例一致）
  function formatUtc8(utcMs) {
    const roundedMs = Math.round(utcMs / 60000) * 60000;
    const d = new Date(roundedMs + 8 * 3600000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    const h = String(d.getUTCHours()).padStart(2, "0");
    const min = String(d.getUTCMinutes()).padStart(2, "0");
    return y + "-" + m + "-" + day + " " + h + ":" + min;
  }

  // 精確到秒（供天文節氣交節核對使用）
  function formatUtc8Seconds(utcMs) {
    const roundedMs = Math.round(utcMs / 1000) * 1000;
    const d = new Date(roundedMs + 8 * 3600000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    const h = String(d.getUTCHours()).padStart(2, "0");
    const min = String(d.getUTCMinutes()).padStart(2, "0");
    const sec = String(d.getUTCSeconds()).padStart(2, "0");
    return y + "-" + m + "-" + day + " " + h + ":" + min + ":" + sec;
  }

  function getJiaziIndex(stemIdx, branchIdx) {
    for (let i = 0; i < 60; i++) {
      if (i % 10 === stemIdx && i % 12 === branchIdx) return i;
    }
    return 0;
  }

  function getNaYin(stemIdx, branchIdx) {
    const idx = getJiaziIndex(stemIdx, branchIdx);
    return NAYIN_30[Math.floor(idx / 2)];
  }

  function getKongWang(stemIdx, branchIdx) {
    const idx = getJiaziIndex(stemIdx, branchIdx);
    const xunStart = idx - (idx % 10);
    const kw1 = mod(xunStart + 10, 12);
    const kw2 = mod(xunStart + 11, 12);
    return BRANCHES[kw1] + BRANCHES[kw2];
  }

  function getChangSheng(dayStemIdx, branchIdx) {
    const start = CHANGSHENG_START[dayStemIdx];
    const isYang = dayStemIdx % 2 === 0;
    const offset = isYang ? mod(branchIdx - start, 12) : mod(start - branchIdx, 12);
    return CHANGSHENG_NAMES[offset];
  }

  function getTenGod(dayStemIdx, targetStemIdx) {
    const dmEl = Math.floor(dayStemIdx / 2);
    const tgEl = Math.floor(targetStemIdx / 2);
    const samePolarity = dayStemIdx % 2 === targetStemIdx % 2;
    const diff = mod(tgEl - dmEl, 5);
    const suffix = samePolarity ? "_same" : "_diff";
    if (diff === 0) return TEN_GOD_NAMES["same" + suffix];
    if (diff === 1) return TEN_GOD_NAMES["gen" + suffix];
    if (diff === 2) return TEN_GOD_NAMES["ctrl" + suffix];
    if (diff === 3) return TEN_GOD_NAMES["ctrlby" + suffix];
    return TEN_GOD_NAMES["genby" + suffix];
  }

  function getDayJiaziIndex(year, month, day) {
    // 基準錨點：2000-01-01 為 戊午日（六十甲子索引 54）
    const targetUtcDay = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
    const anchorUtcDay = Math.floor(Date.UTC(2000, 0, 1) / 86400000);
    return mod(54 + (targetUtcDay - anchorUtcDay), 60);
  }

  function getYearStemBranch(baziYear) {
    // 1984 為甲子年
    const idx = mod(baziYear - 1984, 60);
    return { stem: idx % 10, branch: idx % 12, index: idx };
  }

  function getMonthStem(yearStemIdx, monthOrder) {
    // 五虎遁：甲己之年丙作首（寅月=2）、乙庚戊、丙辛庚、丁壬壬、戊癸甲
    const yinStem = mod((yearStemIdx % 5) * 2 + 2, 10);
    return mod(yinStem + (monthOrder - 1), 10);
  }

  function getHourStem(dayStemIdx, hourBranchIdx) {
    // 五鼠遁：甲己還加甲（子時=0）、乙庚丙、丙辛戊、丁壬庚、戊癸壬
    const ziStem = mod((dayStemIdx % 5) * 2, 10);
    return mod(ziStem + hourBranchIdx, 10);
  }

  function buildPillar(label, stemIdx, branchIdx, dayStemIdx, isDayMaster, isUnknown) {
    if (isUnknown) {
      return {
        label,
        unknown: true,
        stem: null,
        branch: null,
        stemText: "?",
        branchText: "?",
        stemElement: null,
        branchElement: null,
        stemYinYang: null,
        tenGod: "未知",
        hiddenStems: [],
        nayin: "—",
        kongWang: "—",
        changSheng: "—"
      };
    }
    const hiddenStems = HIDDEN_STEMS[branchIdx].map((hsIdx, rank) => ({
      index: hsIdx,
      text: STEMS[hsIdx],
      element: STEM_ELEMENT[hsIdx],
      weight: HIDDEN_WEIGHTS[rank] || 0.3,
      rankLabel: rank === 0 ? "本氣" : (rank === 1 ? "中氣" : "餘氣"),
      tenGod: getTenGod(dayStemIdx, hsIdx)
    }));

    return {
      label,
      unknown: false,
      stem: stemIdx,
      branch: branchIdx,
      stemText: STEMS[stemIdx],
      branchText: BRANCHES[branchIdx],
      ganZhi: STEMS[stemIdx] + BRANCHES[branchIdx],
      stemElement: STEM_ELEMENT[stemIdx],
      branchElement: BRANCH_ELEMENT[branchIdx],
      stemYinYang: STEM_YINYANG[stemIdx],
      zodiac: BRANCH_ZODIAC[branchIdx],
      tenGod: isDayMaster ? "日主" : getTenGod(dayStemIdx, stemIdx),
      hiddenStems,
      nayin: getNaYin(stemIdx, branchIdx),
      kongWang: getKongWang(stemIdx, branchIdx),
      changSheng: getChangSheng(dayStemIdx, branchIdx)
    };
  }

  function computeFiveElements(pillars) {
    const rawCount = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    const weighted = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    let totalWeight = 0;

    for (const p of pillars) {
      if (p.unknown) continue;
      rawCount[p.stemElement] += 1;
      rawCount[p.branchElement] += 1;
      weighted[p.stemElement] += 1.0;
      totalWeight += 1.0;
      for (const hs of p.hiddenStems) {
        weighted[hs.element] += hs.weight;
        totalWeight += hs.weight;
      }
    }

    const percentages = {};
    for (const el of ELEMENTS) {
      percentages[el] = totalWeight > 0 ? Math.round((weighted[el] / totalWeight) * 1000) / 10 : 0;
    }

    const sorted = ELEMENTS.slice().sort((a, b) => weighted[b] - weighted[a]);
    const missing = ELEMENTS.filter((el) => rawCount[el] === 0);

    return {
      rawCount,
      weighted: Object.fromEntries(ELEMENTS.map((el) => [el, Math.round(weighted[el] * 100) / 100])),
      percentages,
      totalWeight: Math.round(totalWeight * 100) / 100,
      strongest: sorted[0],
      weakest: sorted[sorted.length - 1],
      missing
    };
  }

  function computeTenGodCounts(pillars) {
    const counts = {};
    for (const p of pillars) {
      if (p.unknown) continue;
      if (p.tenGod && p.tenGod !== "日主") {
        counts[p.tenGod] = (counts[p.tenGod] || 0) + 1;
      }
      for (const hs of p.hiddenStems) {
        counts[hs.tenGod] = (counts[hs.tenGod] || 0) + hs.weight;
      }
    }
    return Object.fromEntries(
      Object.entries(counts)
        .map(([k, v]) => [k, Math.round(v * 100) / 100])
        .sort((a, b) => b[1] - a[1])
    );
  }

  function computeLuckPillars(birthUtcMs, yearStemIdx, monthStemIdx, monthBranchIdx, dayStemIdx, gender, birthYear, isTimeUnknown) {
    const isYangYear = yearStemIdx % 2 === 0;
    const isForward = (isYangYear && gender === "M") || (!isYangYear && gender === "F");

    // 彙整前後年份所有「節」以找出出生時間相鄰的前一節與下一節
    const allTerms = []
      .concat(getJieTermsForYear(birthYear - 1))
      .concat(getJieTermsForYear(birthYear))
      .concat(getJieTermsForYear(birthYear + 1))
      .sort((a, b) => a.utcMs - b.utcMs);

    let prevTerm = allTerms[0];
    let nextTerm = allTerms[allTerms.length - 1];
    for (let i = 0; i < allTerms.length; i++) {
      if (allTerms[i].utcMs <= birthUtcMs) {
        prevTerm = allTerms[i];
      } else {
        nextTerm = allTerms[i];
        break;
      }
    }

    const refTerm = isForward ? nextTerm : prevTerm;
    const diffMs = isForward
      ? Math.max(0, nextTerm.utcMs - birthUtcMs)
      : Math.max(0, birthUtcMs - prevTerm.utcMs);

    // 距參考節氣的實際時間差（天／時／分）
    const diffTotalMin = Math.round(diffMs / 60000);
    const diffDaysInt = Math.floor(diffTotalMin / 1440);
    const diffHoursInt = Math.floor((diffTotalMin % 1440) / 60);
    const diffMinsInt = diffTotalMin % 60;
    const diffTermText = diffDaysInt + " 天 " + diffHoursInt + " 小時 " + diffMinsInt + " 分";

    // 傳統精確折算法：3 天（72 時）= 1 歲（12 月 = 360 折算日）、1 天 = 4 月、1 時 = 5 天、12 分 = 1 天、1 分 = 2 小時
    const totalLuckHours = Math.round((diffMs / 60000) * 2);
    const startAgeYears = Math.floor(totalLuckHours / 8640);
    const remAfterYears = totalLuckHours % 8640;
    const startAgeMonths = Math.floor(remAfterYears / 720);
    const remAfterMonths = remAfterYears % 720;
    const startAgeDays = Math.floor(remAfterMonths / 24);
    const startAgeHours = remAfterMonths % 24;

    // 推算具體起運公曆日期時間（UTC+8 曆法疊加年／月／日／時）
    const birthDt = new Date(birthUtcMs + 8 * 3600000);
    const startUtcMs = Date.UTC(
      birthDt.getUTCFullYear() + startAgeYears,
      birthDt.getUTCMonth() + startAgeMonths,
      birthDt.getUTCDate() + startAgeDays,
      birthDt.getUTCHours() + startAgeHours - 8,
      birthDt.getUTCMinutes(),
      0
    );
    const startDt = new Date(startUtcMs + 8 * 3600000);
    const startYear = startDt.getUTCFullYear();
    const startDateText =
      startYear + "-" +
      String(startDt.getUTCMonth() + 1).padStart(2, "0") + "-" +
      String(startDt.getUTCDate()).padStart(2, "0");
    const startDateTime = formatUtc8(startUtcMs);

    const startAgeText = isTimeUnknown
      ? "約 " + startAgeYears + " 歲 " + startAgeMonths + " 個月（未填時辰以正午估算）"
      : startAgeYears + " 歲 " + startAgeMonths + " 月 " + startAgeDays + " 天 " + startAgeHours + " 時";

    const firstPillarAge = Math.max(0, startYear - birthYear);

    const pillars = [];
    for (let step = 1; step <= 8; step++) {
      const s = mod(monthStemIdx + (isForward ? step : -step), 10);
      const b = mod(monthBranchIdx + (isForward ? step : -step), 12);
      const ageFrom = firstPillarAge + (step - 1) * 10;
      const ageTo = ageFrom + 9;
      const yearFrom = startYear + (step - 1) * 10;
      const yearTo = yearFrom + 9;
      pillars.push({
        step,
        stem: s,
        branch: b,
        ganZhi: STEMS[s] + BRANCHES[b],
        stemElement: STEM_ELEMENT[s],
        branchElement: BRANCH_ELEMENT[b],
        tenGod: getTenGod(dayStemIdx, s),
        nayin: getNaYin(s, b),
        changSheng: getChangSheng(dayStemIdx, b),
        ageFrom,
        ageTo,
        yearFrom,
        yearTo
      });
    }

    return {
      direction: isForward ? "順排" : "逆排",
      refTermName: refTerm.name,
      refTermTime: formatUtc8(refTerm.utcMs),
      refTermExactTime: formatUtc8Seconds(refTerm.utcMs),
      diffTermText,
      startAgeYears,
      startAgeMonths,
      startAgeDays,
      startAgeHours,
      startAgeText,
      startDateText,
      startDateTime,
      startYear,
      pillars
    };
  }

  function computeFlowYears(startYear, count, dayStemIdx) {
    const years = [];
    for (let i = 0; i < count; i++) {
      const y = startYear + i;
      const sb = getYearStemBranch(y);
      years.push({
        year: y,
        stem: sb.stem,
        branch: sb.branch,
        ganZhi: STEMS[sb.stem] + BRANCHES[sb.branch],
        stemElement: STEM_ELEMENT[sb.stem],
        branchElement: BRANCH_ELEMENT[sb.branch],
        zodiac: BRANCH_ZODIAC[sb.branch],
        tenGod: getTenGod(dayStemIdx, sb.stem),
        branchTenGod: getTenGod(dayStemIdx, HIDDEN_STEMS[sb.branch][0]),
        nayin: getNaYin(sb.stem, sb.branch),
        changSheng: getChangSheng(dayStemIdx, sb.branch)
      });
    }
    return years;
  }

  /**
   * 主計算入口
   * @param {Object} input
   *   - birthDate: "YYYY-MM-DD"
   *   - birthTime: "HH:mm" 或 "unknown"
   *   - gender: "M" | "F"
   *   - useTrueSolar: boolean
   *   - longitude: number（預設 120）
   *   - lateZiMode: "split" | "nextDay"
   *   - flowStartYear: number（選填，預設今年）
   */
  function calculateBaZi(input) {
    if (!input || !/^\d{4}-\d{2}-\d{2}$/.test(input.birthDate || "")) {
      throw new Error("出生日期格式必須為 YYYY-MM-DD");
    }
    const [year, month, day] = input.birthDate.split("-").map(Number);
    if (year < 1900 || year > 2100) {
      throw new Error("目前支援年份範圍為 1900–2100 年");
    }
    const checkDate = new Date(Date.UTC(year, month - 1, day));
    if (
      checkDate.getUTCFullYear() !== year ||
      checkDate.getUTCMonth() !== month - 1 ||
      checkDate.getUTCDate() !== day
    ) {
      throw new Error("出生日期不是有效的國曆日期");
    }

    const gender = input.gender === "F" ? "F" : "M";
    const isTimeUnknown = !input.birthTime || input.birthTime === "unknown";
    let hour = 12;
    let minute = 0;
    if (!isTimeUnknown) {
      if (typeof input.birthTime !== "string" || !/^\d{2}:\d{2}$/.test(input.birthTime)) {
        throw new Error("出生時間格式必須為 HH:mm");
      }
      const parts = input.birthTime.split(":").map(Number);
      hour = parts[0];
      minute = parts[1];
      if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
        throw new Error("出生時間超出有效範圍（00:00–23:59）");
      }
    }

    // 標準時間（UTC+8）轉實際天文 UTC 毫秒
    const stdUtcMs = Date.UTC(year, month - 1, day, hour - 8, minute, 0);
    const useTrueSolar = Boolean(input.useTrueSolar) && !isTimeUnknown;
    const rawLon = input.longitude;
    const parsedLon =
      rawLon === null || rawLon === undefined || rawLon === "" || typeof rawLon === "boolean"
        ? 120
        : Number(rawLon);
    if (!Number.isFinite(parsedLon) || parsedLon < -180 || parsedLon > 180) {
      throw new Error("出生地經度必須介於 -180 至 180 度之間");
    }
    const longitude = Math.round(parsedLon * 100) / 100;

    let trueSolarOffsetMin = 0;
    let effectiveUtcMs = stdUtcMs;
    if (useTrueSolar) {
      const jd = utcMsToJd(stdUtcMs);
      const geoOffset = (longitude - 120) * 4;
      const eot = equationOfTimeMinutes(jd);
      trueSolarOffsetMin = Math.round((geoOffset + eot) * 10) / 10;
      effectiveUtcMs = stdUtcMs + trueSolarOffsetMin * 60000;
    }

    // 換算有效當地真太陽時鐘面（供日柱／時柱／晚子時判斷）
    const effDt = new Date(effectiveUtcMs + 8 * 3600000);
    const effYear = effDt.getUTCFullYear();
    const effMonth = effDt.getUTCMonth() + 1;
    const effDay = effDt.getUTCDate();
    const effHour = effDt.getUTCHours();
    const effMin = effDt.getUTCMinutes();

    // 節氣交節為全球同步天文時刻，應以實際出生 UTC 時刻（stdUtcMs）比對
    const terms = []
      .concat(getJieTermsForYear(year - 1))
      .concat(getJieTermsForYear(year))
      .concat(getJieTermsForYear(year + 1))
      .sort((a, b) => a.utcMs - b.utcMs);

    const lichunThisYear = getJieTermsForYear(year).find((t) => t.name === "立春");
    const baziYear = stdUtcMs < lichunThisYear.utcMs ? year - 1 : year;
    const yearSB = getYearStemBranch(baziYear);

    // 判斷目前所屬「節」與下一個「節」以決定月支與精確交節邊界
    let currentTerm = terms[0];
    let nextJieTerm = terms[terms.length - 1];
    let nearestDiffMin = Infinity;
    let nearestTermName = "";
    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      const diffMin = Math.abs(stdUtcMs - term.utcMs) / 60000;
      if (diffMin < nearestDiffMin) {
        nearestDiffMin = diffMin;
        nearestTermName = term.name;
      }
      if (term.utcMs <= stdUtcMs) {
        currentTerm = term;
        nextJieTerm = terms[i + 1] || term;
      }
    }
    const nearSolarTermWarning = nearestDiffMin <= 5
      ? "出生時間距離節氣「" + nearestTermName + "」僅約 " + Math.max(1, Math.round(nearestDiffMin)) + " 分鐘，已套用高精度天文演算法判定，仍建議依出生證明精確至秒核對。"
      : null;

    const monthBranchIdx = currentTerm.monthBranch;
    const monthStemIdx = getMonthStem(yearSB.stem, currentTerm.monthOrder);

    // 判斷日柱與時柱（含晚子時 23:00–23:59 切換）
    const lateZiMode = input.lateZiMode === "nextDay" ? "nextDay" : "split";
    const isLateZi = !isTimeUnknown && effHour === 23;
    let dayForPillar = { y: effYear, m: effMonth, d: effDay };
    if (isLateZi && lateZiMode === "nextDay") {
      const next = new Date(Date.UTC(effYear, effMonth - 1, effDay) + 86400000);
      dayForPillar = {
        y: next.getUTCFullYear(),
        m: next.getUTCMonth() + 1,
        d: next.getUTCDate()
      };
    }

    const dayIdx = getDayJiaziIndex(dayForPillar.y, dayForPillar.m, dayForPillar.d);
    const dayStemIdx = dayIdx % 10;
    const dayBranchIdx = dayIdx % 12;

    let hourBranchIdx = null;
    let hourStemIdx = null;
    if (!isTimeUnknown) {
      hourBranchIdx = effHour === 23 ? 0 : Math.floor((effHour + 1) / 2);
      // 傳統「區分早晚子」主流（淵海子平／現代萬年曆）：日柱不變，時干依「當日日干」或「次日日干」各有派別。
      // 此處 split 模式維持當日日干起子時（較符合直覺且可與 nextDay 模式明顯區分）。
      hourStemIdx = getHourStem(dayStemIdx, hourBranchIdx);
    }

    const yearPillar = buildPillar("年柱", yearSB.stem, yearSB.branch, dayStemIdx, false, false);
    const monthPillar = buildPillar("月柱", monthStemIdx, monthBranchIdx, dayStemIdx, false, false);
    const dayPillar = buildPillar("日柱", dayStemIdx, dayBranchIdx, dayStemIdx, true, false);
    const hourPillar = buildPillar("時柱", hourStemIdx, hourBranchIdx, dayStemIdx, false, isTimeUnknown);
    const pillars = [yearPillar, monthPillar, dayPillar, hourPillar];

    const fiveElements = computeFiveElements(pillars);
    const tenGodCounts = computeTenGodCounts(pillars);
    const luck = computeLuckPillars(
      stdUtcMs,
      yearSB.stem,
      monthStemIdx,
      monthBranchIdx,
      dayStemIdx,
      gender,
      year,
      isTimeUnknown
    );

    const flowStartYear = Number.isInteger(input.flowStartYear)
      ? input.flowStartYear
      : new Date().getFullYear();
    const flowYears = computeFlowYears(flowStartYear, 10, dayStemIdx);

    return {
      input: {
        birthDate: input.birthDate,
        birthTime: isTimeUnknown ? "unknown" : input.birthTime,
        gender,
        useTrueSolar,
        longitude,
        lateZiMode
      },
      meta: {
        baziYear,
        zodiac: BRANCH_ZODIAC[yearSB.branch],
        lichunTime: formatUtc8(lichunThisYear.utcMs),
        lichunExactTime: formatUtc8Seconds(lichunThisYear.utcMs),
        currentTermName: currentTerm.name,
        currentTermTime: formatUtc8(currentTerm.utcMs),
        currentTermExactTime: formatUtc8Seconds(currentTerm.utcMs),
        nextTermName: nextJieTerm.name,
        nextTermTime: formatUtc8(nextJieTerm.utcMs),
        nextTermExactTime: formatUtc8Seconds(nextJieTerm.utcMs),
        precisionLabel: "VSOP87D 地球軌跡 + IAU 1980 章動 + ΔT（誤差 < 1 分鐘）",
        nearSolarTermWarning,
        isLateZi,
        trueSolarOffsetMin,
        effectiveTimeText: isTimeUnknown
          ? input.birthDate + "（未指定時辰）"
          : (
              effYear + "-" +
              String(effMonth).padStart(2, "0") + "-" +
              String(effDay).padStart(2, "0") + " " +
              String(effHour).padStart(2, "0") + ":" +
              String(effMin).padStart(2, "0")
            ),
        dayMaster: STEMS[dayStemIdx],
        dayMasterElement: STEM_ELEMENT[dayStemIdx],
        dayMasterYinYang: STEM_YINYANG[dayStemIdx]
      },
      pillars,
      fiveElements,
      tenGodCounts,
      luck,
      flowYears
    };
  }

  const PILLAR_PALACES = [
    { key: "year", label: "年柱", palace: "原生家庭與外在人脈" },
    { key: "month", label: "月柱", palace: "事業場域與核心節奏" },
    { key: "day", label: "日柱", palace: "自我狀態與伴侶關係" },
    { key: "hour", label: "時柱", palace: "創造作品與未來願景" }
  ];

  // 天干五合（甲己0-5 乙庚1-6 丙辛2-7 丁壬3-8 戊癸4-9）
  const STEM_COMBINE_MAP = {
    "0-5": "合化土",
    "1-6": "合化金",
    "2-7": "合化水",
    "3-8": "合化木",
    "4-9": "合化火"
  };

  // 天干四沖（甲庚0-6 乙辛1-7 丙壬2-8 丁癸3-9）
  const STEM_CLASH_SET = new Set(["0-6", "1-7", "2-8", "3-9"]);

  // 地支六合（子丑0-1 寅亥2-11 卯戌3-10 辰酉4-9 巳申5-8 午未6-7）
  const BRANCH_SIX_COMBINE_MAP = {
    "0-1": "合土",
    "2-11": "合木",
    "3-10": "合火",
    "4-9": "合金",
    "5-8": "合水",
    "6-7": "合土"
  };

  // 地支六沖（子午0-6 丑未1-7 寅申2-8 卯酉3-9 辰戌4-10 巳亥5-11）
  const BRANCH_CLASH_SET = new Set(["0-6", "1-7", "2-8", "3-9", "4-10", "5-11"]);

  // 地支六害（子未0-7 丑午1-6 寅巳2-5 卯辰3-4 申亥8-11 酉戌9-10）
  const BRANCH_HARM_SET = new Set(["0-7", "1-6", "2-5", "3-4", "8-11", "9-10"]);

  // 地支相刑（無禮0-3、無恩2-5/5-8/2-8、恃勢1-10/7-10/1-7、自刑4-4/6-6/9-9/11-11）
  const BRANCH_PUNISH_MAP = {
    "0-3": "無禮之刑",
    "2-5": "無恩之刑",
    "5-8": "無恩之刑",
    "2-8": "無恩之刑",
    "1-10": "恃勢之刑",
    "7-10": "恃勢之刑",
    "1-7": "恃勢之刑",
    "4-4": "自刑",
    "6-6": "自刑",
    "9-9": "自刑",
    "11-11": "自刑"
  };

  // 地支三合局（半合判定）
  const BRANCH_TRINE_GROUPS = [
    { branches: [8, 0, 4], element: "水" },
    { branches: [2, 6, 10], element: "火" },
    { branches: [5, 9, 1], element: "金" },
    { branches: [11, 3, 7], element: "木" }
  ];

  const GENERATED_BY_EL = { 木: "水", 火: "木", 土: "火", 金: "土", 水: "金" };
  const GENERATES_EL = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };

  function makePairKey(a, b) {
    return a <= b ? a + "-" + b : b + "-" + a;
  }

  function clampScore(value, minVal, maxVal) {
    if (!Number.isFinite(value)) return Math.round((minVal + maxVal) / 2);
    return Math.round(Math.max(minVal, Math.min(maxVal, value)));
  }

  /**
   * 判定指定干支（流年或大運）與本命四柱之間的「合、沖、刑、害、半合」互動
   */
  function analyzeGanZhiInteractions(targetStemIdx, targetBranchIdx, pillars) {
    const items = [];
    const byPillar = [[], [], [], []];
    if (!Array.isArray(pillars)) {
      return { items, byPillar, hasAny: false };
    }

    const tStemText = STEMS[targetStemIdx] || "";
    const tBranchText = BRANCHES[targetBranchIdx] || "";

    for (let idx = 0; idx < Math.min(4, pillars.length); idx++) {
      const p = pillars[idx];
      if (!p || p.unknown) continue;
      const palaceInfo = PILLAR_PALACES[idx];

      // 1. 天干五合／天干相沖
      if (Number.isInteger(p.stem)) {
        const sKey = makePairKey(targetStemIdx, p.stem);
        if (STEM_COMBINE_MAP[sKey]) {
          const item = {
            pillarIndex: idx,
            pillarLabel: palaceInfo.label,
            palace: palaceInfo.palace,
            targetPart: "stem",
            relationType: "combine",
            relationLabel: "天干五合",
            shortBadge: "合",
            tone: "harmonious",
            pairText: tStemText + p.stemText + STEM_COMBINE_MAP[sKey]
          };
          items.push(item);
          byPillar[idx].push(item);
        } else if (STEM_CLASH_SET.has(sKey)) {
          const item = {
            pillarIndex: idx,
            pillarLabel: palaceInfo.label,
            palace: palaceInfo.palace,
            targetPart: "stem",
            relationType: "clash",
            relationLabel: "天干相沖",
            shortBadge: "沖",
            tone: "dynamic",
            pairText: tStemText + p.stemText + "相沖"
          };
          items.push(item);
          byPillar[idx].push(item);
        }
      }

      // 2. 地支六合／六沖／相刑／六害／半合
      if (Number.isInteger(p.branch)) {
        const bKey = makePairKey(targetBranchIdx, p.branch);
        if (BRANCH_CLASH_SET.has(bKey)) {
          const item = {
            pillarIndex: idx,
            pillarLabel: palaceInfo.label,
            palace: palaceInfo.palace,
            targetPart: "branch",
            relationType: "clash",
            relationLabel: "地支六沖",
            shortBadge: "沖",
            tone: "dynamic",
            pairText: tBranchText + p.branchText + "沖"
          };
          items.push(item);
          byPillar[idx].push(item);
        } else if (BRANCH_SIX_COMBINE_MAP[bKey]) {
          const item = {
            pillarIndex: idx,
            pillarLabel: palaceInfo.label,
            palace: palaceInfo.palace,
            targetPart: "branch",
            relationType: "combine",
            relationLabel: "地支六合",
            shortBadge: "合",
            tone: "harmonious",
            pairText: tBranchText + p.branchText + BRANCH_SIX_COMBINE_MAP[bKey]
          };
          items.push(item);
          byPillar[idx].push(item);
        } else {
          // 檢查三合半合（須包含中神或同局兩支相異）
          if (targetBranchIdx !== p.branch) {
            for (const grp of BRANCH_TRINE_GROUPS) {
              if (grp.branches.includes(targetBranchIdx) && grp.branches.includes(p.branch)) {
                const item = {
                  pillarIndex: idx,
                  pillarLabel: palaceInfo.label,
                  palace: palaceInfo.palace,
                  targetPart: "branch",
                  relationType: "halfTrine",
                  relationLabel: "三合半合",
                  shortBadge: "半合",
                  tone: "harmonious",
                  pairText: tBranchText + p.branchText + "半合" + grp.element
                };
                items.push(item);
                byPillar[idx].push(item);
                break;
              }
            }
          }
        }

        if (BRANCH_PUNISH_MAP[bKey]) {
          const item = {
            pillarIndex: idx,
            pillarLabel: palaceInfo.label,
            palace: palaceInfo.palace,
            targetPart: "branch",
            relationType: "punish",
            relationLabel: "地支相刑",
            shortBadge: "刑",
            tone: "caution",
            pairText: tBranchText + p.branchText + BRANCH_PUNISH_MAP[bKey]
          };
          items.push(item);
          byPillar[idx].push(item);
        }

        if (BRANCH_HARM_SET.has(bKey)) {
          const item = {
            pillarIndex: idx,
            pillarLabel: palaceInfo.label,
            palace: palaceInfo.palace,
            targetPart: "branch",
            relationType: "harm",
            relationLabel: "地支六害",
            shortBadge: "害",
            tone: "caution",
            pairText: tBranchText + p.branchText + "相害"
          };
          items.push(item);
          byPillar[idx].push(item);
        }
      }
    }

    return {
      items,
      byPillar,
      hasAny: items.length > 0
    };
  }

  /**
   * 判定本命四柱內部兩兩之間的「合、沖、刑、害、半合」互動
   */
  function analyzeNatalInteractions(pillars) {
    const items = [];
    if (!Array.isArray(pillars)) {
      return { items, hasAny: false };
    }
    const count = Math.min(4, pillars.length);
    for (let i = 0; i < count; i++) {
      const a = pillars[i];
      if (!a || a.unknown) continue;
      for (let j = i + 1; j < count; j++) {
        const b = pillars[j];
        if (!b || b.unknown) continue;
        const pA = PILLAR_PALACES[i];
        const pB = PILLAR_PALACES[j];
        const adjacent = j - i === 1;

        const pushItem = (targetPart, relationType, relationLabel, shortBadge, tone, pairText) => {
          items.push({
            pillarAIndex: i,
            pillarBIndex: j,
            pillarALabel: pA.label,
            pillarBLabel: pB.label,
            adjacent,
            targetPart,
            relationType,
            relationLabel,
            shortBadge,
            tone,
            pairText
          });
        };

        if (Number.isInteger(a.stem) && Number.isInteger(b.stem)) {
          const sKey = makePairKey(a.stem, b.stem);
          if (STEM_COMBINE_MAP[sKey]) {
            pushItem("stem", "combine", "天干五合", "合", "harmonious", a.stemText + b.stemText + STEM_COMBINE_MAP[sKey]);
          } else if (STEM_CLASH_SET.has(sKey)) {
            pushItem("stem", "clash", "天干相沖", "沖", "dynamic", a.stemText + b.stemText + "相沖");
          }
        }

        if (Number.isInteger(a.branch) && Number.isInteger(b.branch)) {
          const bKey = makePairKey(a.branch, b.branch);
          if (BRANCH_CLASH_SET.has(bKey)) {
            pushItem("branch", "clash", "地支六沖", "沖", "dynamic", a.branchText + b.branchText + "沖");
          } else if (BRANCH_SIX_COMBINE_MAP[bKey]) {
            pushItem("branch", "combine", "地支六合", "合", "harmonious", a.branchText + b.branchText + BRANCH_SIX_COMBINE_MAP[bKey]);
          } else if (a.branch !== b.branch) {
            for (const grp of BRANCH_TRINE_GROUPS) {
              if (grp.branches.includes(a.branch) && grp.branches.includes(b.branch)) {
                pushItem("branch", "halfTrine", "三合半合", "半合", "harmonious", a.branchText + b.branchText + "半合" + grp.element);
                break;
              }
            }
          }

          if (BRANCH_PUNISH_MAP[bKey]) {
            pushItem("branch", "punish", "地支相刑", "刑", "caution", a.branchText + b.branchText + BRANCH_PUNISH_MAP[bKey]);
          }
          if (BRANCH_HARM_SET.has(bKey)) {
            pushItem("branch", "harm", "地支六害", "害", "caution", a.branchText + b.branchText + "相害");
          }
        }
      }
    }

    return {
      items,
      hasAny: items.length > 0
    };
  }

  function getLuckCycleYears(luckPillar, dayStemIdx) {
    if (!luckPillar || !Number.isInteger(luckPillar.yearFrom)) return [];
    return computeFlowYears(luckPillar.yearFrom, 10, dayStemIdx);
  }

  function findLuckPillarForYear(luck, targetYear) {
    if (!luck || !Array.isArray(luck.pillars) || luck.pillars.length === 0) return null;
    const found = luck.pillars.find((lp) => targetYear >= lp.yearFrom && targetYear <= lp.yearTo);
    if (found) return found;
    if (targetYear < luck.pillars[0].yearFrom) return luck.pillars[0];
    return luck.pillars[luck.pillars.length - 1];
  }

  /**
   * 依日主強弱、大運／流年五行十神與沖合刑害，計算年度綜合起伏分數與五維現代領域指數（0–100）
   */
  function evaluateYearEnergy(chart, luckPillar, flowYear, interactions) {
    const dmEl = chart.meta.dayMasterElement;
    const supportEl = GENERATED_BY_EL[dmEl];
    const outputEl = GENERATES_EL[dmEl];
    const fe = chart.fiveElements;
    const monthBranchEl = chart.pillars[1].branchElement;
    const monthSupport = monthBranchEl === dmEl || monthBranchEl === supportEl;
    const selfScore = (fe.percentages[dmEl] || 0) + (fe.percentages[supportEl] || 0) * 0.7;

    let strength = "balanced";
    if (selfScore >= 46 || (monthSupport && selfScore >= 38)) {
      strength = "strong";
    } else if (selfScore <= 26 || (!monthSupport && selfScore <= 32)) {
      strength = "weak";
    }

    const elementBias = (elName) => {
      const isSupport = elName === dmEl || elName === supportEl;
      if (strength === "weak") return isSupport ? 10 : -5;
      if (strength === "strong") return isSupport ? -5 : 9;
      return elName === outputEl || elName === supportEl ? 6 : 3;
    };

    const inter = interactions || analyzeGanZhiInteractions(flowYear.stem, flowYear.branch, chart.pillars);

    let overall = 64;
    overall += elementBias(flowYear.stemElement) * 0.75;
    overall += elementBias(flowYear.branchElement) * 0.95;
    if (luckPillar) {
      overall += elementBias(luckPillar.stemElement) * 0.35;
      overall += elementBias(luckPillar.branchElement) * 0.45;
    }

    let career = 62;
    let wealth = 60;
    let relationship = 62;
    let health = 68;
    let growth = 64;

    const tgSet = [flowYear.tenGod, flowYear.branchTenGod, luckPillar ? luckPillar.tenGod : null];
    for (let i = 0; i < tgSet.length; i++) {
      const tg = tgSet[i];
      const w = i === 0 ? 1.0 : i === 1 ? 0.85 : 0.45;
      if (tg === "正官" || tg === "七殺") {
        career += 13 * w;
        health -= (tg === "七殺" ? 5 : 1) * w;
        growth += 4 * w;
      } else if (tg === "正財" || tg === "偏財") {
        wealth += 15 * w;
        career += 5 * w;
        relationship += 5 * w;
      } else if (tg === "食神" || tg === "傷官") {
        growth += 13 * w;
        wealth += 8 * w;
        health += (tg === "食神" ? 6 : -2) * w;
        relationship += (tg === "傷官" ? -3 : 5) * w;
      } else if (tg === "正印" || tg === "偏印") {
        growth += 14 * w;
        health += 9 * w;
        career += 6 * w;
      } else if (tg === "比肩" || tg === "劫財") {
        relationship += 8 * w;
        career += 5 * w;
        wealth += (tg === "劫財" ? -6 : 2) * w;
      }
    }

    // 十二長生影響健康與整體活力
    if (["長生", "冠帶", "臨官", "帝旺"].includes(flowYear.changSheng)) {
      health += 7;
      overall += 4;
    } else if (["病", "死", "墓", "絕"].includes(flowYear.changSheng)) {
      health -= 5;
      overall -= 3;
    }

    // 本命與流年的沖、合、刑、害細調
    for (const rel of inter.items) {
      if (rel.relationType === "combine" || rel.relationType === "halfTrine") {
        overall += 5;
        if (rel.pillarIndex === 0) relationship += 8;
        if (rel.pillarIndex === 1) career += 9;
        if (rel.pillarIndex === 2) { relationship += 10; health += 4; }
        if (rel.pillarIndex === 3) growth += 9;
      } else if (rel.relationType === "clash") {
        overall -= 4;
        if (rel.pillarIndex === 0) relationship -= 4;
        if (rel.pillarIndex === 1) { career += 3; health -= 4; } // 事業變動大
        if (rel.pillarIndex === 2) { relationship -= 8; health -= 6; }
        if (rel.pillarIndex === 3) { growth += 4; health -= 3; }
      } else if (rel.relationType === "punish" || rel.relationType === "harm") {
        overall -= 5;
        health -= 6;
        if (rel.pillarIndex === 2) relationship -= 7;
        if (rel.pillarIndex === 1) career -= 4;
      }
    }

    const overallScore = clampScore(overall, 35, 95);
    const hasClash = inter.items.some((r) => r.relationType === "clash");
    const hasCombine = inter.items.some((r) => r.relationType === "combine" || r.relationType === "halfTrine");

    let trendTag = "穩步推進";
    if (overallScore >= 76 && !hasClash) {
      trendTag = "順勢開拓";
    } else if (hasClash && overallScore >= 60) {
      trendTag = "主動轉型";
    } else if (overallScore <= 55) {
      trendTag = "蓄力調整";
    } else if (hasCombine) {
      trendTag = "資源合流";
    }

    const dimensions = [
      { key: "career", label: "事業／學業", score: clampScore(career, 30, 96) },
      { key: "wealth", label: "財富／資源", score: clampScore(wealth, 30, 96) },
      { key: "relationship", label: "感情／人際", score: clampScore(relationship, 30, 96) },
      { key: "health", label: "健康／心態", score: clampScore(health, 30, 96) },
      { key: "growth", label: "學習／成長", score: clampScore(growth, 30, 96) }
    ];

    return {
      overall: overallScore,
      trendTag,
      dimensions
    };
  }

  const api = {
    STEMS,
    BRANCHES,
    ELEMENTS,
    STEM_ELEMENT,
    BRANCH_ELEMENT,
    PILLAR_PALACES,
    calculateBaZi,
    getJieTermsForYear,
    getDayJiaziIndex,
    getYearStemBranch,
    getMonthStem,
    getHourStem,
    getTenGod,
    getNaYin,
    getKongWang,
    getChangSheng,
    formatUtc8,
    formatUtc8Seconds,
    deltaTSeconds,
    equationOfTimeMinutes,
    analyzeGanZhiInteractions,
    analyzeNatalInteractions,
    getLuckCycleYears,
    findLuckPillarForYear,
    evaluateYearEnergy
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.BaziEngine = api;
})(typeof window !== "undefined" ? window : globalThis);

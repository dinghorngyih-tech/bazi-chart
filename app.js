/**
 * app.js — 個人八字命盤解析互動層
 * 安全原則：禁止使用 innerHTML / outerHTML / document.write / eval，一律透過 createElement + textContent 建構 DOM。
 */
(function () {
  "use strict";

  const storage = window.BaziStorage;
  const engine = window.BaziEngine;
  const interpret = window.BaziInterpret;

  const THEME_KEY = "bazi_theme_pref";
  let currentChart = null;
  let currentState = null;

  // 安全 DOM 建構函式（不使用任何 HTML 字串解析）
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs && typeof attrs === "object") {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === "className") {
          node.className = String(value);
        } else if (key === "text") {
          node.textContent = String(value);
        } else if (key === "style" && typeof value === "object") {
          Object.assign(node.style, value);
        } else if (key.startsWith("on") && typeof value === "function") {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === "dataset" && typeof value === "object") {
          for (const [dk, dv] of Object.entries(value)) {
            node.dataset[dk] = String(dv);
          }
        } else {
          node.setAttribute(key, String(value));
        }
      }
    }
    if (Array.isArray(children)) {
      for (const child of children) {
        if (child === null || child === undefined || child === false) continue;
        node.appendChild(
          typeof child === "string" || typeof child === "number"
            ? document.createTextNode(String(child))
            : child
        );
      }
    } else if (typeof children === "string" || typeof children === "number") {
      node.textContent = String(children);
    }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function showBanner(message) {
    const banner = document.getElementById("statusBanner");
    if (!message) {
      banner.classList.add("hidden");
      banner.textContent = "";
      return;
    }
    banner.textContent = message;
    banner.classList.remove("hidden");
  }

  function getFormInput() {
    const timeUnknown = document.getElementById("timeUnknown").checked;
    const useTrueSolar = document.getElementById("useTrueSolar").checked && !timeUnknown;
    const lonValue = Number(document.getElementById("longitude").value);
    return {
      id: document.getElementById("profileId").value.trim() || undefined,
      name: document.getElementById("profileName").value.trim() || "未命名命盤",
      gender: document.getElementById("gender").value === "F" ? "F" : "M",
      birthDate: document.getElementById("birthDate").value,
      birthTime: timeUnknown ? "unknown" : (document.getElementById("birthTime").value || "12:00"),
      lateZiMode: document.getElementById("lateZiMode").value === "nextDay" ? "nextDay" : "split",
      useTrueSolar,
      longitude: Number.isFinite(lonValue) ? lonValue : 120.0
    };
  }

  function applyProfileToForm(profile) {
    document.getElementById("profileId").value = profile.id || "";
    document.getElementById("profileName").value = profile.name || "範例命盤";
    document.getElementById("gender").value = profile.gender === "F" ? "F" : "M";
    document.getElementById("birthDate").value = profile.birthDate || "1995-05-12";
    const isUnknown = !profile.birthTime || profile.birthTime === "unknown";
    document.getElementById("timeUnknown").checked = isUnknown;
    document.getElementById("birthTime").disabled = isUnknown;
    if (!isUnknown) {
      document.getElementById("birthTime").value = profile.birthTime;
    }
    document.getElementById("lateZiMode").value = profile.lateZiMode === "nextDay" ? "nextDay" : "split";
    const useSolar = Boolean(profile.useTrueSolar) && !isUnknown;
    document.getElementById("useTrueSolar").checked = useSolar;
    document.getElementById("longitude").value = String(
      Number.isFinite(Number(profile.longitude)) ? profile.longitude : 120.0
    );
    document.getElementById("longitudeWrap").classList.toggle("hidden", !useSolar);
  }

  function renderMeta(chart, displayName) {
    const card = document.getElementById("metaCard");
    clearNode(card);

    const header = el("div", { className: "card-header" }, [
      el("h2", { text: "排盤資訊｜" + displayName }),
      el("span", {
        className: "badge",
        text: chart.input.gender === "M" ? "男命（乾造）" : "女命（坤造）"
      })
    ]);

    const solarOffsetText = chart.input.useTrueSolar
      ? (chart.meta.trueSolarOffsetMin >= 0 ? "+" : "") + chart.meta.trueSolarOffsetMin + " 分鐘"
      : "未啟用";

    const items = [
      ["八字年份 / 生肖", chart.meta.baziYear + " 年（屬" + chart.meta.zodiac + "）"],
      ["有效計算時間", chart.meta.effectiveTimeText],
      ["當前所屬節氣", chart.meta.currentTermName + "（" + chart.meta.currentTermTime + "）"],
      ["日主（元神）", chart.meta.dayMaster + chart.meta.dayMasterElement + "（" + chart.meta.dayMasterYinYang + "）"],
      ["真太陽時校正", solarOffsetText],
      ["大運起運", chart.luck.direction + "・約 " + chart.luck.startAgeYears + " 歲 " + chart.luck.startAgeMonths + " 個月"]
    ];

    const grid = el("div", { className: "meta-grid" }, items.map(([label, value]) =>
      el("div", { className: "meta-box" }, [
        el("div", { className: "meta-label", text: label }),
        el("div", { className: "meta-value", text: value })
      ])
    ));

    card.appendChild(header);
    card.appendChild(grid);

    if (chart.meta.nearSolarTermWarning) {
      card.appendChild(el("div", { className: "warn-inline", text: "⚠ " + chart.meta.nearSolarTermWarning }));
    }
    if (chart.meta.isLateZi) {
      const modeText = chart.input.lateZiMode === "nextDay"
        ? "已套用「23:00 起換日」，日柱進至次日。"
        : "已套用「早晚子分排」，日柱維持當日。";
      card.appendChild(el("div", { className: "warn-inline", text: "晚子時提示：" + modeText }));
    }
  }

  function renderPillars(chart) {
    const card = document.getElementById("pillarsCard");
    clearNode(card);

    card.appendChild(el("div", { className: "card-header" }, [
      el("h2", { text: "四柱命盤總表" }),
      el("span", { className: "badge badge-muted", text: "含藏干・十神・納音・空亡・十二長生" })
    ]));

    const thead = el("thead", null, [
      el("tr", null, [
        el("th", { className: "row-label", text: "項目" }),
        ...chart.pillars.map((p) => el("th", { text: p.label }))
      ])
    ]);

    const makeRow = (label, renderer) =>
      el("tr", null, [
        el("th", { className: "row-label", text: label }),
        ...chart.pillars.map(renderer)
      ]);

    const tbody = el("tbody", null, [
      makeRow("主星十神", (p) => el("td", { text: p.tenGod })),
      makeRow("天干", (p) => {
        if (p.unknown) return el("td", { className: "glyph-cell", text: "?" });
        return el("td", { className: "glyph-cell el-" + p.stemElement }, [
          p.stemText,
          el("span", { className: "glyph-sub", text: p.stemYinYang + p.stemElement })
        ]);
      }),
      makeRow("地支", (p) => {
        if (p.unknown) return el("td", { className: "glyph-cell", text: "?" });
        return el("td", { className: "glyph-cell el-" + p.branchElement }, [
          p.branchText,
          el("span", { className: "glyph-sub", text: p.branchElement + "（" + p.zodiac + "）" })
        ]);
      }),
      makeRow("藏干十神", (p) => {
        if (p.unknown) return el("td", { text: "—" });
        return el("td", null, [
          el("div", { className: "hidden-list" }, p.hiddenStems.map((hs) =>
            el("span", { className: "hidden-chip" }, [
              hs.text + "（" + hs.element + "）",
              el("strong", { text: hs.tenGod })
            ])
          ))
        ]);
      }),
      makeRow("納音", (p) => el("td", { text: p.nayin })),
      makeRow("空亡", (p) => el("td", { text: p.kongWang })),
      makeRow("十二長生", (p) => el("td", { text: p.changSheng }))
    ]);

    card.appendChild(el("div", { className: "table-wrap" }, [
      el("table", { className: "bazi-table" }, [thead, tbody])
    ]));
  }

  function renderElements(chart) {
    const card = document.getElementById("elementsCard");
    clearNode(card);

    card.appendChild(el("div", { className: "card-header" }, [
      el("h2", { text: "五行能量分佈" }),
      el("span", { className: "badge badge-muted", text: "天干 1.0｜藏干 本氣 1.0 / 中氣 0.6 / 餘氣 0.3" })
    ]));

    const bars = el("div", { className: "element-bars" }, engine.ELEMENTS.map((name) => {
      const pct = chart.fiveElements.percentages[name] || 0;
      const raw = chart.fiveElements.rawCount[name] || 0;
      const width = Math.min(100, Math.max(pct, raw > 0 ? 4 : 0));
      return el("div", { className: "el-bar-row" }, [
        el("span", { className: "el-tag el-" + name, text: name }),
        el("div", { className: "bar-track" }, [
          el("div", {
            className: "bar-fill fill-" + name,
            style: { width: width + "%" }
          })
        ]),
        el("span", { className: "el-stat", text: pct + "%（明字 " + raw + "）" })
      ]);
    }));

    card.appendChild(bars);
  }

  function renderLuck(chart) {
    const card = document.getElementById("luckCard");
    clearNode(card);

    const thisYear = new Date().getFullYear();
    card.appendChild(el("div", { className: "card-header" }, [
      el("h2", { text: "八步大運" }),
      el("span", {
        className: "badge badge-muted",
        text: chart.luck.direction + "・起於 " + chart.luck.startYear + " 年（依節氣「" + chart.luck.refTermName + "」推算）"
      })
    ]));

    const grid = el("div", { className: "pill-scroll" }, chart.luck.pillars.map((lp) => {
      const isCurrent = thisYear >= lp.yearFrom && thisYear <= lp.yearTo;
      return el("div", { className: "luck-card" + (isCurrent ? " current" : "") }, [
        el("div", { className: "luck-age", text: lp.ageFrom + "–" + lp.ageTo + " 歲" }),
        el("div", { className: "luck-gz" }, [
          el("span", { className: "el-" + lp.stemElement, style: { background: "transparent" }, text: lp.ganZhi[0] }),
          el("span", { className: "el-" + lp.branchElement, style: { background: "transparent" }, text: lp.ganZhi[1] })
        ]),
        el("div", { className: "luck-sub", text: lp.tenGod + "｜" + lp.changSheng }),
        el("div", { className: "luck-sub", text: lp.nayin }),
        el("div", { className: "luck-age", text: lp.yearFrom + "–" + lp.yearTo })
      ]);
    }));

    card.appendChild(grid);
  }

  function renderFlowYears(chart) {
    const card = document.getElementById("flowCard");
    clearNode(card);

    const thisYear = new Date().getFullYear();
    card.appendChild(el("div", { className: "card-header" }, [
      el("h2", { text: "未來 10 年簡易流年" }),
      el("span", { className: "badge badge-muted", text: "干支以立春換年為基準" })
    ]));

    const grid = el("div", { className: "pill-scroll" }, chart.flowYears.map((fy) => {
      const isCurrent = fy.year === thisYear;
      return el("div", { className: "flow-card" + (isCurrent ? " current" : "") }, [
        el("div", { className: "flow-year", text: fy.year + " 年" }),
        el("div", { className: "flow-gz" }, [
          el("span", { className: "el-" + fy.stemElement, style: { background: "transparent" }, text: fy.ganZhi[0] }),
          el("span", { className: "el-" + fy.branchElement, style: { background: "transparent" }, text: fy.ganZhi[1] })
        ]),
        el("div", { className: "flow-sub", text: "干：" + fy.tenGod + " / 支：" + fy.branchTenGod }),
        el("div", { className: "flow-sub", text: fy.nayin + "（" + fy.zodiac + "）" }),
        el("div", { className: "flow-year", text: "長生：" + fy.changSheng })
      ]);
    }));

    card.appendChild(grid);
  }

  function renderInterpretation(chart) {
    const card = document.getElementById("interpretCard");
    clearNode(card);
    const report = interpret.generateInterpretation(chart);

    card.appendChild(el("div", { className: "card-header" }, [
      el("h2", { text: "個人命盤解析摘要" }),
      el("span", { className: "badge", text: "日主強弱：" + report.strengthLabel })
    ]));

    card.appendChild(el("div", { className: "interpret-section" }, [
      el("h3", { text: "一、日主特質：" + report.dayMasterTitle }),
      el("p", { text: report.dayMasterSummary }),
      el("p", { text: "溫馨提醒：" + report.dayMasterReminder })
    ]));

    card.appendChild(el("div", { className: "interpret-section" }, [
      el("h3", { text: "二、五行平衡與喜用參考" }),
      el("p", { text: report.elementHeadline }),
      el("p", { text: report.missingText }),
      el("p", { text: "日主與印比佔比評估為「" + report.strengthLabel + "」（參考分數 " + report.selfStrengthScore + "%）：" + report.balanceNote }),
      el("p", { text: report.lifestyleTip })
    ]));

    if (report.tenGodInsights.length > 0) {
      card.appendChild(el("div", { className: "interpret-section" }, [
        el("h3", { text: "三、主要十神傾向" }),
        ...report.tenGodInsights.map((item) =>
          el("p", null, [
            el("strong", { text: item.name + "（權重 " + item.score + "）：" }),
            item.text
          ])
        )
      ]));
    }

    card.appendChild(el("div", { className: "interpret-section" }, [
      el("h3", { text: "四、四柱宮位解讀" }),
      el("div", { className: "palace-grid" }, report.palaceNotes.map((p) =>
        el("div", { className: "palace-box" }, [
          el("h4", { text: p.title }),
          el("div", { className: "palace-scope", text: p.scope }),
          el("p", { text: p.text })
        ])
      ))
    ]));

    card.appendChild(el("p", { className: "disclaimer", text: report.disclaimer }));
  }

  function renderProfileList() {
    const list = document.getElementById("profileList");
    const meta = document.getElementById("storageMeta");
    clearNode(list);

    meta.textContent = "v" + currentState.schemaVersion + "・rev " + currentState.revision;

    if (!currentState.profiles.length) {
      list.appendChild(el("div", { className: "empty-tip", text: "尚未儲存任何命盤，點選「儲存至本機」即可保存。" }));
      return;
    }

    for (const p of currentState.profiles) {
      const isActive = p.id === currentState.activeProfileId;
      const item = el("div", { className: "profile-item" + (isActive ? " active" : "") }, [
        el("div", {
          className: "profile-info",
          onClick: () => {
            const res = storage.setActiveProfile(p.id);
            currentState = res.state;
            applyProfileToForm(p);
            runCalculation();
            renderProfileList();
          }
        }, [
          el("div", { className: "profile-name", text: p.name }),
          el("div", {
            className: "profile-sub",
            text: (p.gender === "M" ? "男" : "女") + "・" + p.birthDate + " " + (p.birthTime === "unknown" ? "時辰未知" : p.birthTime)
          })
        ]),
        el("button", {
          type: "button",
          className: "btn btn-small btn-danger-ghost",
          text: "刪除",
          onClick: () => {
            const res = storage.deleteProfile(p.id);
            currentState = res.state;
            showBanner(res.warning);
            renderProfileList();
          }
        })
      ]);
      list.appendChild(item);
    }
  }

  function runCalculation() {
    const input = getFormInput();
    if (!input.birthDate) {
      showBanner("請先選擇有效的國曆出生日期（1900–2100 年）。");
      return;
    }
    try {
      currentChart = engine.calculateBaZi(input);
      renderMeta(currentChart, input.name);
      renderPillars(currentChart);
      renderElements(currentChart);
      renderLuck(currentChart);
      renderFlowYears(currentChart);
      renderInterpretation(currentChart);
    } catch (err) {
      showBanner("排盤失敗：" + (err && err.message ? err.message : "請檢查輸入格式。"));
    }
  }

  function initTheme() {
    let saved = "light";
    try {
      saved = window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
    } catch (_err) {
      saved = "light";
    }
    document.documentElement.setAttribute("data-theme", saved);
    updateThemeBtnLabel(saved);
  }

  function updateThemeBtnLabel(theme) {
    const btn = document.getElementById("themeToggleBtn");
    btn.textContent = theme === "dark" ? "宣紙淺色" : "墨夜模式";
  }

  function bindEvents() {
    document.getElementById("baziForm").addEventListener("submit", (e) => {
      e.preventDefault();
      showBanner(null);
      runCalculation();
    });

    document.getElementById("timeUnknown").addEventListener("change", (e) => {
      const checked = e.target.checked;
      document.getElementById("birthTime").disabled = checked;
      if (checked) {
        document.getElementById("useTrueSolar").checked = false;
        document.getElementById("longitudeWrap").classList.add("hidden");
      }
      runCalculation();
    });

    document.getElementById("useTrueSolar").addEventListener("change", (e) => {
      const checked = e.target.checked && !document.getElementById("timeUnknown").checked;
      document.getElementById("longitudeWrap").classList.toggle("hidden", !checked);
      runCalculation();
    });

    document.getElementById("lateZiMode").addEventListener("change", runCalculation);

    document.getElementById("saveProfileBtn").addEventListener("click", () => {
      const input = getFormInput();
      const res = storage.upsertProfile(input);
      currentState = res.state;
      if (res.profile) {
        document.getElementById("profileId").value = res.profile.id;
      }
      showBanner(res.warning || (res.ok ? "已儲存「" + input.name + "」至瀏覽器本機。" : "儲存失敗。"));
      renderProfileList();
      runCalculation();
    });

    document.getElementById("newProfileBtn").addEventListener("click", () => {
      document.getElementById("profileId").value = "";
      document.getElementById("profileName").value = "";
      document.getElementById("profileName").focus();
      showBanner("已切換為新增模式，填寫後按「儲存至本機」。");
    });

    document.getElementById("exportBtn").addEventListener("click", () => {
      const data = storage.exportJson();
      const blob = new Blob([data], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = el("a", { href: url, download: "bazi-profiles-backup.json" });
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showBanner("已匯出本機命盤備份檔。");
    });

    document.getElementById("importInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = storage.importJson(String(reader.result || ""));
        if (!res.ok) {
          showBanner(res.warning || "匯入失敗。");
        } else {
          currentState = res.state;
          showBanner(res.warning || "已成功匯入命盤檔案。");
          if (currentState.activeProfileId) {
            const active = currentState.profiles.find((p) => p.id === currentState.activeProfileId);
            if (active) applyProfileToForm(active);
          }
          renderProfileList();
          runCalculation();
        }
        e.target.value = "";
      };
      reader.readAsText(file, "utf-8");
    });

    document.getElementById("clearAllBtn").addEventListener("click", () => {
      if (!currentState.profiles.length) return;
      if (!window.confirm("確定要清空所有本機儲存的命盤檔案嗎？此操作無法復原。")) return;
      const res = storage.clearAll();
      currentState = res.state;
      document.getElementById("profileId").value = "";
      showBanner(res.warning || "已清空所有本機命盤檔案。");
      renderProfileList();
    });

    document.getElementById("themeToggleBtn").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch (_err) {
        // 忽略受限模式寫入失敗
      }
      updateThemeBtnLabel(next);
    });

    document.getElementById("printBtn").addEventListener("click", () => {
      window.print();
    });
  }

  function init() {
    initTheme();
    const loaded = storage.loadState();
    currentState = loaded.state;
    if (loaded.warning) {
      showBanner(loaded.warning);
    }
    if (currentState.activeProfileId) {
      const active = currentState.profiles.find((p) => p.id === currentState.activeProfileId);
      if (active) applyProfileToForm(active);
    }
    bindEvents();
    renderProfileList();
    runCalculation();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

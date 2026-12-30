/**
 * app.js — 丁丁解析命盤互動層
 * 安全原則：禁止使用 innerHTML / outerHTML / document.write / eval，一律透過 createElement + textContent 建構 DOM。
 */
(function () {
  "use strict";

  const storage = window.BaziStorage;
  const engine = window.BaziEngine;
  const interpret = window.BaziInterpret;

  const SVG_NS = "http://www.w3.org/2000/svg";

  let currentChart = null;
  let currentReport = null;
  let currentState = null;
  let selectedLuckStep = 1;
  let selectedYear = new Date().getFullYear();
  let advancedDetailsOpen = false;

  // 安全 DOM 建構函式（不使用任何 HTML 字串解析，亦封鎖字串型事件屬性）
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs && typeof attrs === "object") {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        const lowerKey = key.toLowerCase();
        if (lowerKey === "innerhtml" || lowerKey === "outerhtml") continue;
        if (key === "className") {
          node.className = String(value);
        } else if (key === "text") {
          node.textContent = String(value);
        } else if (key === "style" && typeof value === "object") {
          Object.assign(node.style, value);
        } else if (key.startsWith("on")) {
          if (typeof value === "function") {
            node.addEventListener(key.slice(2).toLowerCase(), value);
          }
        } else if (key === "dataset" && typeof value === "object") {
          for (const [dk, dv] of Object.entries(value)) {
            node.dataset[dk] = String(dv);
          }
        } else {
          node.setAttribute(key, value === true ? "" : String(value));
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

  // 安全原生 SVG 建構函式（完全不經 HTML/SVG 字串解析）
  function svgEl(tag, attrs, children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs && typeof attrs === "object") {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        const lowerKey = key.toLowerCase();
        if (lowerKey === "innerhtml" || lowerKey === "outerhtml") continue;
        if (key === "text") {
          node.textContent = String(value);
        } else if (key.startsWith("on")) {
          if (typeof value === "function") {
            node.addEventListener(key.slice(2).toLowerCase(), value);
          }
        } else {
          node.setAttribute(key, value === true ? "" : String(value));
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
    }
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function showBanner(message, tone) {
    const banner = document.getElementById("statusBanner");
    clearNode(banner);
    if (!message) {
      banner.className = "banner hidden";
      return;
    }
    const safeTone = tone === "info" || tone === "success" || tone === "error" ? tone : "warn";
    banner.className = "banner banner-" + safeTone;
    banner.appendChild(el("span", { className: "banner-text", text: message }));
    banner.appendChild(el("button", {
      type: "button",
      className: "banner-close",
      "aria-label": "關閉提示",
      text: "×",
      onClick: () => showBanner(null)
    }));
  }

  function syncTimeControls() {
    const isUnknown = document.getElementById("timeUnknown").checked;
    const birthTimeInput = document.getElementById("birthTime");
    const useSolarInput = document.getElementById("useTrueSolar");
    const lateZiSelect = document.getElementById("lateZiMode");
    const lonWrap = document.getElementById("longitudeWrap");

    birthTimeInput.disabled = isUnknown;
    lateZiSelect.disabled = isUnknown;
    useSolarInput.disabled = isUnknown;
    if (isUnknown) {
      useSolarInput.checked = false;
    }
    lonWrap.classList.toggle("hidden", isUnknown || !useSolarInput.checked);
  }

  function getFormInput() {
    const timeUnknown = document.getElementById("timeUnknown").checked;
    const useTrueSolar = document.getElementById("useTrueSolar").checked && !timeUnknown;
    const lonRaw = document.getElementById("longitude").value.trim();
    const lonValue = lonRaw === "" ? 120.0 : Number(lonRaw);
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
    if (!isUnknown) {
      document.getElementById("birthTime").value = profile.birthTime;
    }
    document.getElementById("lateZiMode").value = profile.lateZiMode === "nextDay" ? "nextDay" : "split";
    const useSolar = Boolean(profile.useTrueSolar) && !isUnknown;
    document.getElementById("useTrueSolar").checked = useSolar;
    document.getElementById("longitude").value = String(
      Number.isFinite(Number(profile.longitude)) ? profile.longitude : 120.0
    );
    syncTimeControls();
  }

  function getSelectedLuckPillar() {
    if (!currentChart || !currentChart.luck || !currentChart.luck.pillars.length) return null;
    return (
      currentChart.luck.pillars.find((lp) => lp.step === selectedLuckStep) ||
      currentChart.luck.pillars[0]
    );
  }

  function getActiveCycleContext() {
    const luckPillar = getSelectedLuckPillar();
    const dayStemIdx = currentChart.pillars[2].stem;
    const cycleYears = engine.getLuckCycleYears(luckPillar, dayStemIdx);
    const yearMetrics = cycleYears.map((fy) => {
      const interactions = engine.analyzeGanZhiInteractions(fy.stem, fy.branch, currentChart.pillars);
      const energy = engine.evaluateYearEnergy(currentChart, luckPillar, fy, interactions);
      return { flowYear: fy, interactions, energy };
    });
    const activeMetric =
      yearMetrics.find((m) => m.flowYear.year === selectedYear) ||
      yearMetrics[0];
    if (activeMetric) {
      selectedYear = activeMetric.flowYear.year;
    }
    return { luckPillar, cycleYears, yearMetrics, activeMetric };
  }

  function selectLuckAndYear(step, targetYear) {
    if (!currentChart) return;
    const lp = currentChart.luck.pillars.find((item) => item.step === step) || currentChart.luck.pillars[0];
    selectedLuckStep = lp.step;
    if (Number.isInteger(targetYear) && targetYear >= lp.yearFrom && targetYear <= lp.yearTo) {
      selectedYear = targetYear;
    } else {
      const thisYear = new Date().getFullYear();
      selectedYear = thisYear >= lp.yearFrom && thisYear <= lp.yearTo ? thisYear : lp.yearFrom;
    }
    renderDynamicSections();
  }

  function stepSelectedYear(delta) {
    if (!currentChart) return;
    const firstYear = currentChart.luck.pillars[0].yearFrom;
    const lastYear = currentChart.luck.pillars[currentChart.luck.pillars.length - 1].yearTo;
    const nextYear = Math.max(firstYear, Math.min(lastYear, selectedYear + delta));
    const lp = engine.findLuckPillarForYear(currentChart.luck, nextYear);
    if (lp) {
      selectedLuckStep = lp.step;
      selectedYear = nextYear;
      renderDynamicSections();
    }
  }

  function renderHeroCard(chart, report, displayName) {
    const card = document.getElementById("metaCard");
    clearNode(card);

    const dmEl = chart.meta.dayMasterElement;
    const header = el("div", { className: "card-header" }, [
      el("div", { className: "section-kicker-wrap" }, [
        el("span", { className: "section-kicker", text: "靜態本命・先天特質" }),
        el("h2", { text: displayName + "的元神檔案" })
      ]),
      el("span", {
        className: "badge",
        text: (chart.input.gender === "M" ? "男命（乾造）" : "女命（坤造）") + "・" + report.strengthLabel
      })
    ]);

    const heroMain = el("div", { className: "hero-identity" }, [
      el("div", { className: "hero-seal el-" + dmEl }, [
        el("span", { className: "hero-seal-char", text: chart.meta.dayMaster }),
        el("span", { className: "hero-seal-el", text: chart.meta.dayMasterYinYang + dmEl })
      ]),
      el("div", { className: "hero-copy" }, [
        el("div", {
          className: "hero-title",
          text: "你是「" + chart.meta.dayMaster + dmEl + "」・" + report.dayMasterSymbol
        }),
        el("p", { className: "hero-headline", text: report.dayMasterHeadline }),
        el("div", { className: "hero-tags" }, (report.dayMasterTags || []).map((t) =>
          el("span", { className: "hero-tag", text: t })
        ))
      ])
    ]);

    const solarOffsetText = chart.input.useTrueSolar
      ? "（真太陽時 " + (chart.meta.trueSolarOffsetMin >= 0 ? "+" : "") + chart.meta.trueSolarOffsetMin + " 分／" + chart.input.longitude + "°）"
      : "";

    const quickFacts = [
      ["八字年份 / 生肖", chart.meta.baziYear + " 年（屬" + chart.meta.zodiac + "）"],
      ["有效計算時間", chart.meta.effectiveTimeText + solarOffsetText],
      ["所屬節氣", chart.meta.currentTermName + "（" + chart.meta.currentTermTime + "）"],
      ["精確起運", chart.luck.direction + "・" + chart.luck.startAgeText + "（" + chart.luck.startDateText + " 起運）"]
    ];

    const factsGrid = el("div", { className: "meta-grid hero-facts" }, quickFacts.map(([label, value]) =>
      el("div", { className: "meta-box" }, [
        el("div", { className: "meta-label", text: label }),
        el("div", { className: "meta-value", text: value })
      ])
    ));

    card.appendChild(header);
    card.appendChild(heroMain);
    card.appendChild(factsGrid);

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

  function buildEnergyCurveSvg(yearMetrics, activeYear) {
    const W = 560;
    const H = 166;
    const padL = 34;
    const padR = 26;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const minScore = 30;
    const maxScore = 100;

    const coords = yearMetrics.map((m, idx) => {
      const x = padL + (yearMetrics.length > 1 ? (idx / (yearMetrics.length - 1)) * plotW : plotW / 2);
      const ratio = (m.energy.overall - minScore) / (maxScore - minScore);
      const y = padT + plotH * (1 - Math.max(0, Math.min(1, ratio)));
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, metric: m };
    });

    // 平滑二次／三次貝茲路徑
    let lineD = "";
    for (let i = 0; i < coords.length; i++) {
      if (i === 0) {
        lineD += "M " + coords[i].x + " " + coords[i].y;
      } else {
        const prev = coords[i - 1];
        const curr = coords[i];
        const midX = Math.round(((prev.x + curr.x) / 2) * 10) / 10;
        lineD += " C " + midX + " " + prev.y + ", " + midX + " " + curr.y + ", " + curr.x + " " + curr.y;
      }
    }
    const baseY = padT + plotH;
    const areaD = coords.length
      ? lineD + " L " + coords[coords.length - 1].x + " " + baseY + " L " + coords[0].x + " " + baseY + " Z"
      : "";

    let peakIdx = 0;
    for (let i = 1; i < coords.length; i++) {
      if (coords[i].metric.energy.overall > coords[peakIdx].metric.energy.overall) {
        peakIdx = i;
      }
    }

    const svgChildren = [];

    // 漸層定義
    svgChildren.push(svgEl("defs", null, [
      svgEl("linearGradient", { id: "energyAreaGrad", x1: "0", y1: "0", x2: "0", y2: "1" }, [
        svgEl("stop", { offset: "0%", "stop-color": "var(--accent)", "stop-opacity": "0.28" }),
        svgEl("stop", { offset: "100%", "stop-color": "var(--accent)", "stop-opacity": "0.02" })
      ])
    ]));

    // 水平參考線（50 / 70 / 90）
    for (const refScore of [50, 70, 90]) {
      const refY = Math.round((padT + plotH * (1 - (refScore - minScore) / (maxScore - minScore))) * 10) / 10;
      svgChildren.push(svgEl("line", {
        x1: padL,
        y1: refY,
        x2: W - padR,
        y2: refY,
        class: "curve-grid-line"
      }));
      svgChildren.push(svgEl("text", {
        x: padL - 6,
        y: refY + 3,
        class: "curve-axis-label",
        "text-anchor": "end",
        text: String(refScore)
      }));
    }

    if (areaD) {
      svgChildren.push(svgEl("path", { d: areaD, fill: "url(#energyAreaGrad)", "pointer-events": "none" }));
      svgChildren.push(svgEl("path", { d: lineD, class: "curve-stroke", "pointer-events": "none" }));
    }

    // 互動節點
    coords.forEach((pt, idx) => {
      const isSelected = pt.metric.flowYear.year === activeYear;
      const isPeak = idx === peakIdx;
      const grp = svgEl("g", {
        class: "curve-point" + (isSelected ? " is-selected" : ""),
        role: "button",
        tabindex: "0",
        "aria-label": pt.metric.flowYear.year + " 年（" + pt.metric.flowYear.ganZhi + "），綜合能量 " + pt.metric.energy.overall + " 分，" + pt.metric.energy.trendTag,
        onClick: () => {
          selectedYear = pt.metric.flowYear.year;
          renderDynamicSections();
        },
        onKeydown: (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectedYear = pt.metric.flowYear.year;
            renderDynamicSections();
          }
        }
      }, [
        svgEl("circle", { cx: pt.x, cy: pt.y, r: "14", fill: "transparent" }),
        isSelected ? svgEl("circle", { cx: pt.x, cy: pt.y, r: "9", class: "curve-dot-halo" }) : null,
        svgEl("circle", { cx: pt.x, cy: pt.y, r: isSelected ? "5.5" : "4", class: "curve-dot" }),
        (isSelected || isPeak) ? svgEl("text", {
          x: pt.x,
          y: pt.y - 11,
          class: isSelected ? "curve-val-active" : "curve-val-peak",
          "text-anchor": "middle",
          text: isSelected ? String(pt.metric.energy.overall) : "高峰 " + pt.metric.energy.overall
        }) : null,
        svgEl("text", {
          x: pt.x,
          y: H - 10,
          class: isSelected ? "curve-year-active" : "curve-year-label",
          "text-anchor": "middle",
          text: String(pt.metric.flowYear.year).slice(-2) + "年"
        })
      ]);
      svgChildren.push(grp);
    });

    return svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      class: "energy-curve-svg",
      role: "img",
      "aria-label": "所選大運 10 年生命能量起伏折線圖"
    }, svgChildren);
  }

  function renderTimelineCard(ctx) {
    const card = document.getElementById("timelineCard");
    clearNode(card);

    const thisYear = new Date().getFullYear();
    const { luckPillar, yearMetrics, activeMetric } = ctx;
    const activeFy = activeMetric.flowYear;

    const header = el("div", { className: "card-header timeline-header" }, [
      el("div", { className: "section-kicker-wrap" }, [
        el("span", { className: "section-kicker", text: "動態運勢・互動式時間軸" }),
        el("h2", { text: activeFy.year + " " + activeFy.ganZhi + "年（" + activeMetric.energy.trendTag + "）" })
      ]),
      el("div", { className: "timeline-step-btns" }, [
        el("button", {
          type: "button",
          className: "btn btn-small btn-ghost",
          "aria-label": "切換至上一年",
          text: "◀ 上一年",
          onClick: () => stepSelectedYear(-1)
        }),
        el("button", {
          type: "button",
          className: "btn btn-small btn-ghost",
          text: "回到今年",
          onClick: () => {
            const lp = engine.findLuckPillarForYear(currentChart.luck, thisYear);
            if (lp) selectLuckAndYear(lp.step, thisYear);
          }
        }),
        el("button", {
          type: "button",
          className: "btn btn-small btn-ghost",
          "aria-label": "切換至下一年",
          text: "下一年 ▶",
          onClick: () => stepSelectedYear(1)
        })
      ])
    ]);

    // 1. 大運選擇列（8 步大運）
    const luckLabel = el("div", { className: "timeline-row-label" }, [
      el("span", { text: "選擇 10 年大運" }),
      el("span", {
        className: "timeline-row-hint",
        text: "目前：" + luckPillar.ganZhi + "大運（" + luckPillar.ageFrom + "–" + luckPillar.ageTo + " 歲・" + luckPillar.yearFrom + "–" + luckPillar.yearTo + "）"
      })
    ]);

    const luckGrid = el("div", { className: "timeline-luck-grid", role: "group", "aria-label": "八步大運選擇器" }, currentChart.luck.pillars.map((lp) => {
      const isSelected = lp.step === luckPillar.step;
      const isCurrent = thisYear >= lp.yearFrom && thisYear <= lp.yearTo;
      return el("button", {
        type: "button",
        className: "tl-luck-btn" + (isSelected ? " is-selected" : "") + (isCurrent ? " is-now" : ""),
        "aria-pressed": isSelected ? "true" : "false",
        onClick: () => selectLuckAndYear(lp.step)
      }, [
        el("span", { className: "tl-luck-age", text: lp.ageFrom + "歲" + (isCurrent ? "・當運" : "") }),
        el("span", { className: "tl-luck-gz" }, [
          el("span", { className: "gz-char el-" + lp.stemElement, text: lp.ganZhi[0] }),
          el("span", { className: "gz-char el-" + lp.branchElement, text: lp.ganZhi[1] })
        ]),
        el("span", { className: "tl-luck-years", text: lp.yearFrom + "–" + String(lp.yearTo).slice(-2) })
      ]);
    }));

    // 2. 流年選擇列（該大運內 10 個流年）
    const yearLabel = el("div", { className: "timeline-row-label" }, [
      el("span", { text: "點選流年即時檢視化學反應" }),
      el("span", { className: "timeline-row-hint", text: "干支以立春換年為基準" })
    ]);

    const yearGrid = el("div", { className: "timeline-year-grid", role: "group", "aria-label": "流年選擇器" }, yearMetrics.map((m) => {
      const fy = m.flowYear;
      const isSelected = fy.year === activeFy.year;
      const isThisYear = fy.year === thisYear;
      const hasHit = m.interactions.hasAny;
      return el("button", {
        type: "button",
        className: "tl-year-btn" + (isSelected ? " is-selected" : "") + (isThisYear ? " is-now" : ""),
        "aria-pressed": isSelected ? "true" : "false",
        onClick: () => {
          selectedYear = fy.year;
          renderDynamicSections();
        }
      }, [
        el("span", { className: "tl-year-num", text: fy.year + (isThisYear ? " 今" : "") }),
        el("span", { className: "tl-year-gz" }, [
          el("span", { className: "gz-char el-" + fy.stemElement, text: fy.ganZhi[0] }),
          el("span", { className: "gz-char el-" + fy.branchElement, text: fy.ganZhi[1] })
        ]),
        el("span", {
          className: "tl-year-dot" + (hasHit ? " has-hit" : ""),
          text: m.energy.overall + "分"
        })
      ]);
    }));

    // 3. 生命能量起伏折線圖（原生 SVG）
    const curveBox = el("div", { className: "curve-box" }, [
      el("div", { className: "curve-box-head" }, [
        el("span", { className: "curve-box-title", text: "十年生命能量起伏曲線（點擊圓點切換年份）" }),
        el("span", {
          className: "badge",
          text: activeFy.year + " 綜合指數 " + activeMetric.energy.overall + "／100"
        })
      ]),
      buildEnergyCurveSvg(yearMetrics, activeFy.year)
    ]);

    card.appendChild(header);
    card.appendChild(luckLabel);
    card.appendChild(luckGrid);
    card.appendChild(yearLabel);
    card.appendChild(yearGrid);
    card.appendChild(curveBox);
  }

  function buildInteractionArcsSvg(interactions) {
    const W = 400;
    const H = 56;
    const centers = [50, 150, 250, 350];
    const startX = 200;
    const startY = 4;
    const endY = 52;
    const children = [];

    // 中心起點圓點
    children.push(svgEl("circle", { cx: startX, cy: startY + 2, r: "3.5", class: "arc-origin" }));

    for (let idx = 0; idx < 4; idx++) {
      const rels = interactions.byPillar[idx] || [];
      if (rels.length === 0) continue;
      const primary = rels.find((r) => r.relationType === "clash") || rels[0];
      const endX = centers[idx];
      const d = "M " + startX + " " + (startY + 2) +
        " C " + startX + " 34, " + endX + " 20, " + endX + " " + (endY - 4);

      children.push(svgEl("path", {
        d,
        class: "interaction-arc arc-" + primary.tone
      }));
      children.push(svgEl("circle", {
        cx: endX,
        cy: endY - 4,
        r: "4",
        class: "arc-tip arc-tip-" + primary.tone
      }));
      const midX = Math.round((startX + endX) / 2);
      const midY = 27;
      children.push(svgEl("rect", {
        x: midX - 18,
        y: midY - 9,
        width: "36",
        height: "18",
        rx: "9",
        class: "arc-pill-bg arc-pill-" + primary.tone
      }));
      children.push(svgEl("text", {
        x: midX,
        y: midY + 4,
        "text-anchor": "middle",
        class: "arc-pill-text",
        text: primary.shortBadge
      }));
    }

    return svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      class: "interaction-arcs-svg",
      "aria-hidden": "true"
    }, children);
  }

  function buildAdvancedDetails(chart) {
    const thead = el("thead", null, [
      el("tr", null, [
        el("th", { className: "row-label", scope: "col", text: "項目" }),
        ...chart.pillars.map((p) => el("th", { scope: "col", text: p.label }))
      ])
    ]);

    const makeRow = (label, renderer) =>
      el("tr", null, [
        el("th", { className: "row-label", scope: "row", text: label }),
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

    const bars = el("div", { className: "element-bars" }, engine.ELEMENTS.map((name) => {
      const pct = chart.fiveElements.percentages[name] || 0;
      const raw = chart.fiveElements.rawCount[name] || 0;
      const width = Math.min(100, Math.max(pct, raw > 0 ? 4 : 0));
      return el("div", { className: "el-bar-row" }, [
        el("span", { className: "el-tag el-" + name, text: name }),
        el("div", {
          className: "bar-track",
          role: "progressbar",
          "aria-label": name + "五行比例",
          "aria-valuemin": "0",
          "aria-valuemax": "100",
          "aria-valuenow": String(pct)
        }, [
          el("div", {
            className: "bar-fill fill-" + name,
            style: { width: width + "%" }
          })
        ]),
        el("span", { className: "el-stat", text: pct + "%（明字 " + raw + "）" })
      ]);
    }));

    const astroItems = [
      ["當年立春交節（換年基準）", chart.meta.lichunExactTime + "（UTC+8）"],
      ["當月節氣邊界（換月基準）", chart.meta.currentTermName + " " + chart.meta.currentTermTime + " → " + chart.meta.nextTermName + " " + chart.meta.nextTermTime],
      ["精確起運推算", chart.luck.direction + "｜距「" + chart.luck.refTermName + "」" + chart.luck.diffTermText + " → " + chart.luck.startAgeText + "（公曆 " + chart.luck.startDateText + " 起運）"],
      ["內建天文曆法引擎", chart.meta.precisionLabel]
    ];

    const astroGrid = el("div", { className: "astro-precision-grid" }, astroItems.map(([k, v]) =>
      el("div", { className: "astro-precision-item" }, [
        el("span", { className: "astro-precision-label", text: k }),
        el("span", { className: "astro-precision-value", text: v })
      ])
    ));

    const details = el("details", {
      className: "advanced-details",
      open: advancedDetailsOpen ? true : false,
      onToggle: (e) => {
        advancedDetailsOpen = Boolean(e.target.open);
      }
    }, [
      el("summary", { className: "advanced-summary" }, [
        el("span", { text: "進階專業檢視（完整藏干、十神、納音、空亡、五行分佈與天文節氣校驗）" }),
        el("span", { className: "advanced-summary-hint", text: "展開／收合" })
      ]),
      el("div", { className: "advanced-body" }, [
        el("div", { className: "table-wrap" }, [
          el("table", { className: "bazi-table" }, [thead, tbody])
        ]),
        el("div", { className: "advanced-sub-title", text: "五行能量分佈（天干 1.0｜藏干 本氣 1.0 / 中氣 0.6 / 餘氣 0.3）" }),
        bars,
        el("div", { className: "advanced-sub-title", text: "節氣與起運天文校驗（零外部依賴・本機高精度計算）" }),
        astroGrid
      ])
    ]);

    return details;
  }

  function renderPillarsStage(ctx) {
    const card = document.getElementById("pillarsCard");
    clearNode(card);

    const { activeMetric } = ctx;
    const fy = activeMetric.flowYear;
    const interactions = activeMetric.interactions;

    card.appendChild(el("div", { className: "card-header" }, [
      el("div", { className: "section-kicker-wrap" }, [
        el("span", { className: "section-kicker", text: "本命四柱 × 流年化學反應" }),
        el("h2", { text: "四柱命盤與沖合互動" })
      ]),
      el("span", {
        className: "badge badge-muted",
        text: interactions.hasAny
          ? fy.year + " 年觸動 " + interactions.byPillar.filter((arr) => arr.length > 0).length + " 個本命宮位"
          : fy.year + " 年本命四柱平穩無沖刑"
      })
    ]));

    // 上方選定流年焦點膠囊
    const flowFocus = el("div", { className: "flow-focus-bar" }, [
      el("div", { className: "flow-focus-pill" }, [
        el("span", { className: "flow-focus-year", text: fy.year + " 流年" }),
        el("span", { className: "flow-focus-gz" }, [
          el("span", { className: "gz-char el-" + fy.stemElement, text: fy.ganZhi[0] }),
          el("span", { className: "gz-char el-" + fy.branchElement, text: fy.ganZhi[1] })
        ]),
        el("span", { className: "flow-focus-meta", text: fy.tenGod + " / " + fy.branchTenGod })
      ])
    ]);

    card.appendChild(flowFocus);

    if (interactions.hasAny) {
      card.appendChild(buildInteractionArcsSvg(interactions));
    } else {
      card.appendChild(el("div", {
        className: "calm-connector",
        text: "✦ " + fy.year + "（" + fy.ganZhi + "）與本命四柱無劇烈沖刑害，氣場流轉平穩"
      }));
    }

    const palaceShortNames = ["原生・人脈", "事業・場域", "自我・伴侶", "作品・願景"];

    // 極簡四柱直立卡片
    const minimalGrid = el("div", { className: "minimal-pillars-grid" }, currentChart.pillars.map((p, idx) => {
      const rels = interactions.byPillar[idx] || [];
      const hasHit = rels.length > 0;
      const primaryTone = hasHit
        ? (rels.find((r) => r.relationType === "clash") || rels[0]).tone
        : "";
      const stemHit = rels.some((r) => r.targetPart === "stem");
      const branchHit = rels.some((r) => r.targetPart === "branch");

      return el("div", {
        className: "pillar-mini-card" + (hasHit ? " is-hit hit-" + primaryTone : "") + (idx === 2 ? " is-daymaster" : "")
      }, [
        el("div", { className: "pm-head" }, [
          el("span", { className: "pm-label", text: p.label }),
          el("span", { className: "pm-palace", text: palaceShortNames[idx] })
        ]),
        p.unknown
          ? el("div", { className: "pm-glyph-unknown", text: "時辰未知" })
          : el("div", { className: "pm-glyphs" }, [
              el("div", { className: "pm-char el-" + p.stemElement + (stemHit ? " char-hit" : "") }, [
                el("span", { className: "pm-big", text: p.stemText }),
                el("span", { className: "pm-sub", text: p.stemYinYang + p.stemElement })
              ]),
              el("div", { className: "pm-char el-" + p.branchElement + (branchHit ? " char-hit" : "") }, [
                el("span", { className: "pm-big", text: p.branchText }),
                el("span", { className: "pm-sub", text: p.branchElement + "・" + p.zodiac })
              ])
            ]),
        el("div", { className: "pm-tengod", text: p.tenGod }),
        hasHit
          ? el("div", { className: "pm-hits" }, rels.map((r) =>
              el("span", { className: "hit-chip hit-chip-" + r.tone, text: r.pairText })
            ))
          : el("div", { className: "pm-hits-empty", text: "平穩" })
      ]);
    }));

    card.appendChild(minimalGrid);
    card.appendChild(buildAdvancedDetails(currentChart));
  }

  function buildRadarSvg(dimensions) {
    const W = 344;
    const H = 264;
    const cx = 172;
    const cy = 136;
    const R = 78;
    const count = dimensions.length;

    const pointAt = (idx, ratio) => {
      const angle = (-90 + (360 / count) * idx) * (Math.PI / 180);
      return {
        x: Math.round((cx + R * ratio * Math.cos(angle)) * 10) / 10,
        y: Math.round((cy + R * ratio * Math.sin(angle)) * 10) / 10
      };
    };

    const children = [];

    // 三層五邊形參考網格
    for (const lvl of [0.33, 0.66, 1.0]) {
      const pts = [];
      for (let i = 0; i < count; i++) {
        const pt = pointAt(i, lvl);
        pts.push(pt.x + "," + pt.y);
      }
      children.push(svgEl("polygon", { points: pts.join(" "), class: "radar-grid" }));
    }

    // 放射軸線與標籤
    for (let i = 0; i < count; i++) {
      const outer = pointAt(i, 1.0);
      children.push(svgEl("line", { x1: cx, y1: cy, x2: outer.x, y2: outer.y, class: "radar-axis" }));
      const lblPt = pointAt(i, 1.24);
      const anchor = Math.abs(lblPt.x - cx) < 12 ? "middle" : (lblPt.x > cx ? "start" : "end");
      const dy = lblPt.y < cy - 30 ? -2 : (lblPt.y > cy + 40 ? 10 : 4);
      children.push(svgEl("text", {
        x: lblPt.x,
        y: lblPt.y + dy,
        "text-anchor": anchor,
        class: "radar-label",
        text: dimensions[i].label
      }));
    }

    // 資料多邊形與圓點
    const dataPts = dimensions.map((d, i) => pointAt(i, Math.max(0.15, Math.min(1, d.score / 100))));
    children.push(svgEl("polygon", {
      points: dataPts.map((pt) => pt.x + "," + pt.y).join(" "),
      class: "radar-shape"
    }));
    for (const pt of dataPts) {
      children.push(svgEl("circle", { cx: pt.x, cy: pt.y, r: "4", class: "radar-dot" }));
    }

    return svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      class: "radar-svg",
      role: "img",
      "aria-label": "流年五維領域能量雷達圖"
    }, children);
  }

  function renderYearInsightCard(ctx) {
    const card = document.getElementById("yearInsightCard");
    clearNode(card);

    const { luckPillar, activeMetric } = ctx;
    const fy = activeMetric.flowYear;
    const energy = activeMetric.energy;
    const modern = interpret.generateYearModernInsights(
      currentChart,
      luckPillar,
      fy,
      activeMetric.interactions,
      energy
    );

    card.appendChild(el("div", { className: "card-header" }, [
      el("div", { className: "section-kicker-wrap" }, [
        el("span", { className: "section-kicker", text: "降維翻譯・現代生活解讀" }),
        el("h2", { text: fy.year + " 年（" + fy.ganZhi + "）運勢關鍵標籤與領域雷達" })
      ]),
      el("span", { className: "badge", text: "年度節奏：" + energy.trendTag })
    ]));

    card.appendChild(el("p", { className: "year-headline", text: modern.yearHeadline }));

    // 白話生活標籤卡（預設不堆術語，點擊才展開八字原理）
    const tagsGrid = el("div", { className: "plain-tags-grid" }, modern.plainTags.map((item) =>
      el("div", { className: "plain-tag-card tone-" + item.tone }, [
        el("div", { className: "plain-tag-head" }, [
          el("span", { className: "plain-tag-pill tone-pill-" + item.tone, text: item.badge })
        ]),
        el("p", { className: "plain-tag-text", text: item.plainText }),
        el("details", { className: "principle-details" }, [
          el("summary", { text: "查看背後的八字原理" }),
          el("p", { className: "principle-text", text: item.principle })
        ])
      ])
    ));

    // 五維領域雷達圖 ＋ 橫向能量條
    const radarWrap = el("div", { className: "radar-layout" }, [
      el("div", { className: "radar-svg-wrap" }, [
        buildRadarSvg(energy.dimensions)
      ]),
      el("div", { className: "radar-bars" }, energy.dimensions.map((d) =>
        el("div", { className: "dim-row" }, [
          el("div", { className: "dim-head" }, [
            el("span", { className: "dim-label", text: d.label }),
            el("span", { className: "dim-score", text: d.score + " 分" })
          ]),
          el("div", {
            className: "bar-track dim-track",
            role: "progressbar",
            "aria-label": d.label + "能量指數",
            "aria-valuemin": "0",
            "aria-valuemax": "100",
            "aria-valuenow": String(d.score)
          }, [
            el("div", { className: "bar-fill dim-fill", style: { width: d.score + "%" } })
          ])
        ])
      ))
    ]);

    card.appendChild(tagsGrid);
    card.appendChild(el("h3", { className: "sub-section-title", text: "五維生活領域能量分布" }));
    card.appendChild(radarWrap);
  }

  function renderDynamicSections() {
    if (!currentChart) return;
    const ctx = getActiveCycleContext();
    renderTimelineCard(ctx);
    renderPillarsStage(ctx);
    renderYearInsightCard(ctx);
  }

  function copyPlainText(text, buttonEl) {
    const finishSuccess = () => {
      if (buttonEl) {
        const prev = buttonEl.textContent;
        buttonEl.textContent = "已複製 ✓";
        buttonEl.disabled = true;
        window.setTimeout(() => {
          buttonEl.textContent = prev;
          buttonEl.disabled = false;
        }, 1800);
      }
      showBanner("已複製本命解析文字摘要，可直接貼上保存或分享。", "info");
    };
    const fallbackCopy = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        finishSuccess();
      } catch (_err) {
        showBanner("目前瀏覽器限制自動複製，請手動選取內容複製。", "warn");
      } finally {
        document.body.removeChild(ta);
      }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(finishSuccess).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function renderInterpretation(chart, report) {
    const card = document.getElementById("interpretCard");
    clearNode(card);

    const copyBtn = el("button", {
      type: "button",
      className: "btn btn-small btn-ghost",
      text: "複製文字摘要",
      onClick: () => copyPlainText(report.plainSummaryText || "", copyBtn)
    });

    card.appendChild(el("div", { className: "card-header interpret-header" }, [
      el("div", { className: "section-kicker-wrap" }, [
        el("span", { className: "section-kicker", text: "先天結構・深度閱讀" }),
        el("h2", { text: "本命深度解析摘要" })
      ]),
      el("div", { className: "interpret-head-actions" }, [
        el("span", { className: "badge", text: "日主強弱：" + report.strengthLabel }),
        copyBtn
      ])
    ]));

    // 一、日主特質與出生季節調候
    card.appendChild(el("div", { className: "interpret-section" }, [
      el("h3", { text: "一、日主特質：" + report.dayMasterTitle }),
      el("p", { text: report.dayMasterSummary }),
      report.seasonReading
        ? el("div", { className: "season-box" }, [
            el("span", {
              className: "season-pill",
              text: report.seasonName + "季格局・" + report.seasonLabel
            }),
            el("p", { text: report.seasonReading })
          ])
        : null,
      el("p", { text: "溫馨提醒：" + report.dayMasterReminder })
    ]));

    // 二、五行平衡、加分與留意元素
    const balanceChips = el("div", { className: "balance-chip-row" }, [
      el("div", { className: "balance-chip-group" }, [
        el("span", { className: "balance-chip-label", text: "加分／順勢元素：" }),
        ...(report.favorableElements || [report.favorableHint]).map((name) =>
          el("span", { className: "balance-chip is-good el-" + name, text: name })
        )
      ]),
      (report.cautionElements && report.cautionElements.length > 0)
        ? el("div", { className: "balance-chip-group" }, [
            el("span", { className: "balance-chip-label", text: "留意／易失衡元素：" }),
            ...report.cautionElements.map((name) =>
              el("span", { className: "balance-chip is-caution el-" + name, text: name })
            )
          ])
        : null
    ]);

    card.appendChild(el("div", { className: "interpret-section" }, [
      el("h3", { text: "二、五行平衡與喜用參考" }),
      el("p", { text: report.elementHeadline }),
      balanceChips,
      el("p", { text: report.balanceReason || ("日主與印比佔比評估為「" + report.strengthLabel + "」（參考分數 " + report.selfStrengthScore + "%）：" + report.balanceNote) }),
      el("p", { text: report.missingText }),
      el("p", { text: report.lifestyleTip })
    ]));

    // 三、現代人生三大維度（事業／財富／感情）
    if (Array.isArray(report.lifeDimensions) && report.lifeDimensions.length > 0) {
      card.appendChild(el("div", { className: "interpret-section" }, [
        el("h3", { text: "三、現代人生三大維度" }),
        el("div", { className: "life-dim-grid" }, report.lifeDimensions.map((dim) =>
          el("div", { className: "life-dim-card" }, [
            el("div", { className: "life-dim-label", text: dim.label }),
            el("div", { className: "life-dim-badge", text: dim.badge }),
            el("p", { text: dim.text }),
            el("details", { className: "principle-details" }, [
              el("summary", { text: "查看命理依據" }),
              el("p", { className: "principle-text", text: dim.basis })
            ])
          ])
        ))
      ]));
    }

    // 四、原局內在化學反應（本命四柱內部合沖刑害）
    card.appendChild(el("div", { className: "interpret-section" }, [
      el("h3", { text: "四、原局內在化學反應（四柱合沖刑害）" }),
      (Array.isArray(report.natalInteractions) && report.natalInteractions.length > 0)
        ? el("div", { className: "plain-tags-grid" }, report.natalInteractions.map((item) =>
            el("div", { className: "plain-tag-card tone-" + item.tone }, [
              el("div", { className: "plain-tag-head" }, [
                el("span", { className: "plain-tag-pill tone-pill-" + item.tone, text: item.badge })
              ]),
              el("p", { className: "plain-tag-text", text: item.plainText }),
              el("details", { className: "principle-details" }, [
                el("summary", { text: "查看命理依據" }),
                el("p", { className: "principle-text", text: item.principle })
              ])
            ])
          ))
        : el("p", { text: "✦ 本命四柱內部無明顯沖、刑、害，整體內在能量流轉相對平緩穩定，做事較不易受內部拉扯干擾。" })
    ]));

    // 五、四柱宮位語意解讀
    card.appendChild(el("div", { className: "interpret-section" }, [
      el("h3", { text: "五、四柱宮位語意解讀" }),
      el("div", { className: "palace-grid" }, report.palaceNotes.map((p) =>
        el("div", { className: "palace-box" }, [
          el("h4", { text: p.title }),
          el("div", { className: "palace-scope", text: p.scope }),
          el("p", { text: p.text }),
          p.basis
            ? el("details", { className: "principle-details" }, [
                el("summary", { text: "查看命理依據" }),
                el("p", { className: "principle-text", text: p.basis })
              ])
            : null
        ])
      ))
    ]));

    card.appendChild(el("p", { className: "disclaimer", text: report.disclaimer }));
  }

  function isMobileViewport() {
    return typeof window.matchMedia === "function" && window.matchMedia("(max-width: 900px)").matches;
  }

  function updateCollapsedSummary() {
    const summary = document.getElementById("collapsedSummary");
    if (!summary) return;
    clearNode(summary);
    const input = getFormInput();
    const timeText = input.birthTime === "unknown" ? "未知時辰" : input.birthTime;
    summary.appendChild(el("span", {
      className: "collapsed-summary-text",
      text: input.name + "｜" + (input.gender === "M" ? "男命" : "女命") + "・" + input.birthDate + " " + timeText
    }));
    summary.appendChild(el("button", {
      type: "button",
      className: "btn btn-small btn-ghost",
      text: "修改",
      onClick: () => setFormCollapsed(false)
    }));
  }

  function setFormCollapsed(collapsed) {
    const section = document.getElementById("inputSection");
    const btn = document.getElementById("toggleFormBtn");
    const summary = document.getElementById("collapsedSummary");
    if (!section || !btn || !summary) return;
    const shouldCollapse = Boolean(collapsed) && isMobileViewport();
    section.classList.toggle("is-collapsed", shouldCollapse);
    summary.classList.toggle("hidden", !shouldCollapse);
    btn.textContent = shouldCollapse ? "展開表單" : "收合表單";
    btn.setAttribute("aria-expanded", shouldCollapse ? "false" : "true");
    if (shouldCollapse) {
      updateCollapsedSummary();
    }
  }

  function scrollToElement(id) {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function setActiveMobileNav(targetId) {
    const links = document.querySelectorAll("#mobileNav .mobile-nav-link");
    for (const link of links) {
      const isMatch = link.dataset.target === targetId;
      link.classList.toggle("active", isMatch);
      if (isMatch) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    }
  }

  function initMobileNavObserver() {
    if (typeof window.IntersectionObserver !== "function") return;
    const targetIds = ["inputSection", "timelineCard", "pillarsCard", "yearInsightCard", "interpretCard"];
    const observer = new window.IntersectionObserver(
      (entries) => {
        if (!isMobileViewport()) return;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.target.id) {
            setActiveMobileNav(entry.target.id);
          }
        }
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: 0.05 }
    );
    for (const id of targetIds) {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    }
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
        el("button", {
          type: "button",
          className: "profile-info",
          "aria-current": isActive ? "true" : null,
          onClick: () => {
            const res = storage.setActiveProfile(p.id);
            currentState = res.state;
            applyProfileToForm(p);
            showBanner(res.warning, res.warning ? "warn" : null);
            runCalculation();
            renderProfileList();
            if (isMobileViewport()) {
              setFormCollapsed(true);
              scrollToElement("metaCard");
            }
          }
        }, [
          el("span", { className: "profile-name", text: p.name }),
          el("span", {
            className: "profile-sub",
            text: (p.gender === "M" ? "男" : "女") + "・" + p.birthDate + " " + (p.birthTime === "unknown" ? "時辰未知" : p.birthTime)
          })
        ]),
        el("button", {
          type: "button",
          className: "btn btn-small btn-danger-ghost",
          "aria-label": "刪除命盤「" + p.name + "」",
          text: "刪除",
          onClick: () => {
            const editingId = document.getElementById("profileId").value.trim();
            const res = storage.deleteProfile(p.id);
            currentState = res.state;
            if (editingId === p.id) {
              const nextActive = currentState.activeProfileId
                ? currentState.profiles.find((itemProfile) => itemProfile.id === currentState.activeProfileId)
                : null;
              if (nextActive) {
                applyProfileToForm(nextActive);
                runCalculation();
              } else {
                document.getElementById("profileId").value = "";
              }
            }
            showBanner(res.warning || "已刪除命盤「" + p.name + "」。", res.warning ? "warn" : "info");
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
      showBanner("請先選擇有效的國曆出生日期（1900–2100 年）。", "error");
      return;
    }
    try {
      currentChart = engine.calculateBaZi(input);
      currentReport = interpret.generateInterpretation(currentChart);

      const thisYear = new Date().getFullYear();
      const defaultLuck = engine.findLuckPillarForYear(currentChart.luck, thisYear);
      selectedLuckStep = defaultLuck ? defaultLuck.step : 1;
      selectedYear =
        defaultLuck && thisYear >= defaultLuck.yearFrom && thisYear <= defaultLuck.yearTo
          ? thisYear
          : (defaultLuck ? defaultLuck.yearFrom : thisYear);

      renderHeroCard(currentChart, currentReport, input.name);
      renderDynamicSections();
      renderInterpretation(currentChart, currentReport);
      updateCollapsedSummary();
    } catch (err) {
      showBanner("排盤失敗：" + (err && err.message ? err.message : "請檢查輸入格式。"), "error");
    }
  }

  function initTheme() {
    const saved = storage.loadTheme();
    document.documentElement.setAttribute("data-theme", saved);
    updateThemeBtnLabel(saved);
  }

  function updateThemeBtnLabel(theme) {
    const btn = document.getElementById("themeToggleBtn");
    const isDark = theme === "dark";
    btn.textContent = isDark ? "宣紙淺色" : "墨夜模式";
    btn.setAttribute("aria-pressed", isDark ? "true" : "false");
  }

  function initFontScale() {
    const saved = storage.loadFontScale();
    document.documentElement.setAttribute("data-font", saved);
    updateFontBtnLabel(saved);
  }

  function updateFontBtnLabel(scale) {
    const btn = document.getElementById("fontToggleBtn");
    if (!btn) return;
    const isLarge = scale === "large";
    btn.textContent = isLarge ? "標準字級" : "大字閱讀";
    btn.setAttribute("aria-pressed", isLarge ? "true" : "false");
  }

  function bindEvents() {
    document.getElementById("baziForm").addEventListener("submit", (e) => {
      e.preventDefault();
      showBanner(null);
      runCalculation();
      if (isMobileViewport()) {
        setFormCollapsed(true);
        scrollToElement("metaCard");
      }
    });

    document.getElementById("toggleFormBtn").addEventListener("click", () => {
      const section = document.getElementById("inputSection");
      setFormCollapsed(!section.classList.contains("is-collapsed"));
    });

    const navLinks = document.querySelectorAll("#mobileNav .mobile-nav-link");
    for (const link of navLinks) {
      link.addEventListener("click", (e) => {
        const targetId = link.dataset.target;
        if (!targetId) return;
        e.preventDefault();
        if (targetId === "inputSection") {
          setFormCollapsed(false);
        }
        setActiveMobileNav(targetId);
        scrollToElement(targetId);
      });
    }

    document.getElementById("backToFormBtn").addEventListener("click", () => {
      setFormCollapsed(false);
      setActiveMobileNav("inputSection");
      scrollToElement("inputSection");
    });

    document.getElementById("backToTopBtn").addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    window.addEventListener("resize", () => {
      if (!isMobileViewport()) {
        setFormCollapsed(false);
      }
    });

    document.getElementById("timeUnknown").addEventListener("change", () => {
      syncTimeControls();
      runCalculation();
    });

    document.getElementById("useTrueSolar").addEventListener("change", () => {
      syncTimeControls();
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
      if (!res.ok) {
        showBanner(res.warning || "儲存失敗。", "error");
      } else if (res.warning) {
        showBanner(res.warning, "warn");
      } else {
        showBanner("已儲存「" + input.name + "」至瀏覽器本機。", "success");
      }
      renderProfileList();
      runCalculation();
    });

    document.getElementById("newProfileBtn").addEventListener("click", () => {
      setFormCollapsed(false);
      document.getElementById("profileId").value = "";
      document.getElementById("profileName").value = "";
      document.getElementById("profileName").focus();
      showBanner("已切換為新增模式，填寫後按「儲存至本機」。", "info");
    });

    document.getElementById("exportBtn").addEventListener("click", () => {
      const data = storage.exportJson();
      const blob = new Blob([data], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = el("a", { href: url, download: "bazi-profiles-backup.json" });
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showBanner("已匯出本機命盤備份檔。", "success");
    });

    document.getElementById("importBtn").addEventListener("click", () => {
      document.getElementById("importInput").click();
    });

    document.getElementById("importInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > storage.MAX_IMPORT_BYTES) {
        showBanner("匯入檔案過大（上限 512 KB），請確認是否為有效的命盤備份檔。", "error");
        e.target.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const res = storage.importJson(String(reader.result || ""));
        if (!res.ok) {
          showBanner(res.warning || "匯入失敗。", "error");
        } else {
          currentState = res.state;
          showBanner(
            res.warning || "已成功匯入命盤檔案。",
            res.warning ? "warn" : "success"
          );
          if (currentState.activeProfileId) {
            const active = currentState.profiles.find((p) => p.id === currentState.activeProfileId);
            if (active) applyProfileToForm(active);
          }
          renderProfileList();
          runCalculation();
        }
        e.target.value = "";
      };
      reader.onerror = () => {
        showBanner("讀取匯入檔案時發生錯誤，請重新嘗試。", "error");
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
      showBanner(res.warning || "已清空所有本機命盤檔案。", res.warning ? "warn" : "info");
      renderProfileList();
    });

    document.getElementById("fontToggleBtn").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-font") === "large" ? "large" : "normal";
      const next = storage.saveFontScale(cur === "large" ? "normal" : "large");
      document.documentElement.setAttribute("data-font", next);
      updateFontBtnLabel(next);
    });

    document.getElementById("themeToggleBtn").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      const next = storage.saveTheme(cur === "dark" ? "light" : "dark");
      document.documentElement.setAttribute("data-theme", next);
      updateThemeBtnLabel(next);
    });

    document.getElementById("printBtn").addEventListener("click", () => {
      window.print();
    });
  }

  function init() {
    initTheme();
    initFontScale();
    const loaded = storage.loadState();
    currentState = loaded.state;
    if (loaded.warning) {
      showBanner(loaded.warning, "warn");
    }
    if (currentState.activeProfileId) {
      const active = currentState.profiles.find((p) => p.id === currentState.activeProfileId);
      if (active) applyProfileToForm(active);
    } else {
      syncTimeControls();
    }
    bindEvents();
    renderProfileList();
    runCalculation();
    initMobileNavObserver();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

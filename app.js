/**
 * LStock — 모바일 주식 시뮬레이션 게임
 * 설치 없이 실행되는 바닐라 JS SPA.
 * 전체 설정은 config/defaults.json 에서 관리합니다.
 */

// ── 전역 상태 객체 ──────────────────────────────────────────────────────────
// 앱 전체에서 공유되는 단일 상태. 직접 변경 후 renderAll() 또는 persist() 호출.
const state = {
  config: null,           // defaults.json 설정값
  cash: 0,               // 현재 보유 현금 (원)
  holdings: {},          // { 심볼: 보유수량 } 맵
  avgCosts: {},          // { 심볼: 평균매수가 } 맵
  stocks: [],            // 종목 객체 배열 (가격·히스토리 포함)
  indices: [],           // 지수(KOSPI 등) 배열
  news: [],              // 발행된 뉴스 피드 배열
  selectedSymbol: null,  // 현재 차트/거래 대상 심볼
  chartType: "candlestick", // 차트 타입: candlestick | line | area
  chart: null,           // lightweight-charts Chart 인스턴스
  series: null,          // 현재 활성 시리즈 인스턴스
  seriesType: null,      // 마지막으로 생성된 시리즈 타입 (불필요한 재생성 방지)
  chartFitted: false,    // fitContent() 최초 1회만 호출하기 위한 플래그
  timers: []             // clearInterval/clearTimeout 용 타이머 ID 목록
};

const el = {};

const numberFmt = new Intl.NumberFormat("ko-KR");
const percentFmt = new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// DOM이 완전히 파싱된 뒤 앱 초기화 시작
document.addEventListener("DOMContentLoaded", bootstrap);

// ── 앱 초기화 ──────────────────────────────────────────────────────────────
/** 앱 진입점. DOM 바인딩 → 설정 로드 → 상태 복원 → 시뮬레이션 시작 순서로 실행. */
async function bootstrap() {
  bindElements();
  bindUiEvents();
  lockDefaultBrowserActions();
  await setupManifestLink();

  const config = await loadConfig();
  state.config = config;
  applyTheme(config.theme);
  hydrateState(config);
  buildStaticUi();
  initChart();
  renderAll();
  registerPwa();
  runSimulation();
}

/**
 * PWA manifest 링크 태그가 없을 때 동적으로 <head>에 추가한다.
 * 일부 호스팅 환경(GitHub Codespaces 터널 등)에서 자동 주입이 안 되는 경우를 대비.
 */
async function setupManifestLink() {
  if (document.querySelector('link[rel="manifest"]')) {
    return;
  }

  try {
    const response = await fetch("./manifest.webmanifest", { cache: "no-store" });
    if (!response.ok) {
      return;
    }

    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "./manifest.webmanifest";
    document.head.appendChild(link);
  } catch {
    // In some hosted dev tunnels, unauthenticated requests redirect to sign-in and can fail CORS.
  }
}

// ── DOM 바인딩 & 이벤트 ──────────────────────────────────────────────────
/** 자주 쓰는 DOM 요소를 el 객체에 캐싱해 매번 querySelector 호출을 줄인다. */
function bindElements() {
  el.appName = document.querySelector("#appName");
  el.resetButton = document.querySelector("#resetButton");
  el.totalAsset = document.querySelector("#totalAsset");
  el.totalYield = document.querySelector("#totalYield");
  el.totalCash = document.querySelector("#totalCash");
  el.marketList = document.querySelector("#marketList");
  el.portfolioList = document.querySelector("#portfolioList");
  el.newsList = document.querySelector("#newsList");
  el.tickerTrack = document.querySelector("#tickerTrack");
  el.indices = document.querySelector("#indices");
  el.symbolName = document.querySelector("#symbolName");
  el.symbolPrice = document.querySelector("#symbolPrice");
  el.orderCash = document.querySelector("#orderCash");
  el.orderHolding = document.querySelector("#orderHolding");
  el.orderMaxBuy = document.querySelector("#orderMaxBuy");
  el.qtyInput = document.querySelector("#qtyInput");
  el.installHint = document.querySelector("#installHint");
  el.tabButtons = Array.from(document.querySelectorAll("[data-tab]"));
  el.panels = Array.from(document.querySelectorAll(".panel"));
  el.typeButtons = Array.from(document.querySelectorAll("[data-chart]"));
}

/** 탭 전환, 차트 타입, 매수/매도, 빠른 주문, 화면 리사이즈 이벤트를 등록한다. */
function bindUiEvents() {
  if (el.resetButton) {
    el.resetButton.addEventListener("click", resetGameData);
  }

  el.tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  el.typeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.chartType = btn.dataset.chart;
      el.typeButtons.forEach((node) => node.classList.toggle("active", node === btn));
      drawChart();
    });
  });

  document.querySelector("#buyButton").addEventListener("click", () => placeOrder("buy"));
  document.querySelector("#sellButton").addEventListener("click", () => placeOrder("sell"));

  document.querySelectorAll("[data-quick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const percent = btn.dataset.percent ? Number(btn.dataset.percent) : null;
      runQuickOrder(btn.dataset.quick, percent);
    });
  });

  window.addEventListener("resize", () => {
    if (state.chart && resizeChartToContainer() && isChartPanelActive()) {
      drawChart();
    }
  });
}

// ── 설정 로드 ─────────────────────────────────────────────────────────────
/** config/defaults.json을 fetch해 파싱된 객체를 반환한다. */
async function loadConfig() {
  const response = await fetch("./config/defaults.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("설정 파일을 불러오지 못했습니다.");
  }
  return response.json();
}

/** config.theme 값을 CSS 변수(--up, --down, --accent)에 반영해 전체 색 테마를 적용한다. */
function applyTheme(theme) {
  document.documentElement.style.setProperty("--up", theme.up);
  document.documentElement.style.setProperty("--down", theme.down);
  document.documentElement.style.setProperty("--accent", theme.accent);
}

// ── 상태 복원 ─────────────────────────────────────────────────────────────
/**
 * localStorage에 저장된 게임 데이터를 불러와 state에 주입한다.
 * 저장 데이터가 없으면 config 기본값을 사용한다.
 */
function hydrateState(config) {
  const saved = loadUserData(config.app.storageKey, config.app.securitySalt);
  state.cash = saved?.cash ?? config.user.initialCash;
  state.holdings = saved?.holdings ?? {};
  state.avgCosts = saved?.avgCosts ?? {};

  state.stocks = config.stocks.map((item) => ({
    ...item,
    prevClose: item.price,
    bias: 0,
    history: seedHistory(item.price, config.simulation.historySize)
  }));

  if (saved?.stockSnapshots) {
    for (const stock of state.stocks) {
      const snap = saved.stockSnapshots[stock.symbol];
      if (!snap) {
        continue;
      }
      stock.price = snap.price;
      stock.prevClose = snap.prevClose;
      stock.bias = snap.bias;
      if (Array.isArray(snap.history) && snap.history.length > 10) {
        stock.history = snap.history.slice(-config.simulation.historySize);
      }
    }
  }

  state.indices = config.indices.map((item) => ({ ...item, delta: 0 }));
  state.news = Array.isArray(saved?.news) ? saved.news : [];
  state.selectedSymbol = saved?.selectedSymbol ?? state.stocks[0].symbol;
}

/** config에서 읽은 앱 이름을 헤더에 표시하고, 첫 번째 차트 타입 버튼을 활성화한다. */
function buildStaticUi() {
  el.appName.textContent = state.config.app.name;
  el.typeButtons[0].classList.add("active");
}

/**
 * 하단 탭을 전환한다.
 * 탭 버튼과 패널에 active 클래스를 토글하며, 차트 탭 진입 시
 * requestAnimationFrame 이후 차트를 리사이즈·재드로우해 빈 화면을 방지한다.
 */
function switchTab(tab) {
  el.tabButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === tab));
  el.panels.forEach((panel) => panel.classList.toggle("active", panel.id === `panel-${tab}`));

  if (tab === "chart") {
    window.requestAnimationFrame(() => {
      if (resizeChartToContainer()) {
        drawChart();
      }
    });
  }
}

/**
 * 앱 첫 실행 시 차트에 표시할 가짜 과거 데이터를 생성한다.
 * 소폭의 랜덤 변동을 누적해 자연스러운 과거 흐름처럼 보이게 한다.
 */
function seedHistory(startPrice, historySize) {
  const rows = [];
  let price = startPrice;
  const startTime = Math.floor(Date.now() / 1000) - historySize * 60;

  for (let i = 0; i < historySize; i += 1) {
    const delta = (Math.random() - 0.5) * 0.012;
    price = Math.max(500, Math.round(price * (1 + delta)));
    rows.push({ time: startTime + i * 60, value: price });
  }

  return rows;
}

// ── 시뮬레이션 루프 ──────────────────────────────────────────────────────
/**
 * 시장 틱(가격 갱신)과 뉴스 발행 타이머를 시작한다.
 * 시장 틱: setInterval로 tickMs마다 실행.
 * 뉴스: 랜덤 간격(newsMinMs~newsMaxMs)의 재귀 setTimeout으로 실행.
 */
function runSimulation() {
  const marketTimer = setInterval(() => {
    updateMarketTick();
    updateIndices();
    renderAll();
  }, state.config.simulation.tickMs);

  const newsTimer = scheduleNewsTick();

  state.timers.push(marketTimer, newsTimer);
}

/**
 * 다음 뉴스 발행을 랜덤 지연 후 실행하는 재귀 setTimeout 스케줄러.
 * 완료 후 자기 자신을 다시 예약해 불규칙한 주기를 만든다.
 */
function scheduleNewsTick() {
  const delay = getNewsDelayMs();

  return setTimeout(() => {
    generateNews();
    persist();
    renderAll();

    const nextTimer = scheduleNewsTick();
    state.timers.push(nextTimer);
  }, delay);
}

/**
 * config의 newsMinMs ~ newsMaxMs 범위에서 무작위 지연 시간(ms)을 반환한다.
 * 구형 설정(newsMs 단일 값)도 폴백으로 지원한다.
 */
function getNewsDelayMs() {
  const simulation = state.config?.simulation ?? {};

  const minMs = Number.isFinite(simulation.newsMinMs) ? simulation.newsMinMs : simulation.newsMs;
  const maxMs = Number.isFinite(simulation.newsMaxMs) ? simulation.newsMaxMs : simulation.newsMs;

  if (!Number.isFinite(minMs) || !Number.isFinite(maxMs) || minMs <= 0 || maxMs <= 0) {
    return 10000;
  }

  const low = Math.min(minMs, maxMs);
  const high = Math.max(minMs, maxMs);
  return Math.floor(low + Math.random() * (high - low + 1));
}

// ── 시장 가격 갱신 ────────────────────────────────────────────────────────
/**
 * 매 틱마다 모든 종목의 가격을 갱신한다.
 * 랜덤 충격(volatility 기반) + 뉴스 bias 가중치를 합산해 등락률을 결정.
 * bias는 매 틱 0.82배씩 감쇠돼 뉴스 효과가 서서히 사라진다.
 */
function updateMarketTick() {
  const now = Math.floor(Date.now() / 1000);

  state.stocks.forEach((stock) => {
    const randomShock = (Math.random() - 0.5) * stock.volatility;
    const drift = stock.bias * 0.35;
    const pct = clamp(randomShock + drift, -11.8, 11.8) / 100;

    stock.prevClose = stock.price;
    stock.price = Math.max(500, Math.round(stock.price * (1 + pct)));
    stock.history.push({ time: now, value: stock.price });

    if (stock.history.length > state.config.simulation.historySize) {
      stock.history.shift();
    }

    stock.bias *= 0.82;
  });

  persist();
}

/** KOSPI·KOSDAQ·KRX100 지수값을 소폭 랜덤 변동시킨다. 주가와 독립적으로 동작. */
function updateIndices() {
  state.indices.forEach((index) => {
    const delta = (Math.random() - 0.5) * 1.1;
    index.delta = delta;
    index.value = Math.max(100, Number((index.value * (1 + delta / 100)).toFixed(2)));
  });
}

// ── 뉴스 생성 ─────────────────────────────────────────────────────────────
/**
 * 뉴스 템플릿을 무작위로 선택해 종목명/업종을 치환하고 발행한다.
 * 뉴스 텍스트에 포함된 종목명·업종과 일치하는 모든 종목의 가격이 즉시 영향을 받는다.
 */
function generateNews() {
  const template = pick(state.config.newsTemplates);
  const stock = pick(state.stocks);
  const createdAt = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  const text = template.text.replaceAll("{name}", stock.name).replaceAll("{sector}", stock.sector);

  const impact = template.impact;

  state.stocks.forEach((item) => {
    if (text.includes(item.name) || text.includes(item.sector)) {
      item.bias += impact / 6;
      const jump = 1 + impact / 100;
      item.prevClose = item.price;
      item.price = Math.max(500, Math.round(item.price * jump));
      item.history.push({ time: Math.floor(Date.now() / 1000), value: item.price });
    }
  });

  state.news.unshift({
    id: crypto.randomUUID(),
    text,
    effect: impact,
    createdAt
  });

  if (state.news.length > state.config.simulation.maxNews) {
    state.news.length = state.config.simulation.maxNews;
  }
}

// ── 렌더링 ────────────────────────────────────────────────────────────────
/** 모든 UI 구성요소를 한 번에 갱신한다. 차트는 탭이 활성화된 경우에만 그린다. */
function renderAll() {
  renderHeader();
  renderIndices();
  renderMarket();
  renderPortfolio();
  renderNews();
  renderTicker();
  renderSelected();

  if (isChartPanelActive()) {
    drawChart();
  }
}

/** 총 자산 / 총 수익률 / 보유 현금을 헤더에 표시한다. */
function renderHeader() {
  const portfolioValue = state.stocks.reduce((sum, stock) => {
    const quantity = state.holdings[stock.symbol] ?? 0;
    return sum + stock.price * quantity;
  }, 0);

  // 평균 매수가 기준 총 매입 원가
  const totalCost = state.stocks.reduce((sum, stock) => {
    const quantity = state.holdings[stock.symbol] ?? 0;
    const avgCost = state.avgCosts[stock.symbol] ?? stock.price;
    return sum + avgCost * quantity;
  }, 0);

  const total = state.cash + portfolioValue;
  // 보유 종목이 없으면 수익률 0%, 있으면 매입원가 대비 평가손익률
  const yieldRate = totalCost > 0 ? ((portfolioValue - totalCost) / totalCost) * 100 : 0;

  el.totalAsset.textContent = `${numberFmt.format(total)}원`;
  el.totalYield.textContent = `${yieldRate >= 0 ? "+" : ""}${percentFmt.format(yieldRate)}%`;
  el.totalYield.className = yieldRate > 0 ? "up" : yieldRate < 0 ? "down" : "flat";
  el.totalCash.textContent = `${numberFmt.format(state.cash)}원`;
}

function renderIndices() {
  el.indices.innerHTML = state.indices
    .map((index) => {
      const cls = index.delta > 0 ? "up" : index.delta < 0 ? "down" : "flat";
      const sign = index.delta >= 0 ? "+" : "";
      return `
        <div class="index-box">
          <div class="index-name">${escapeHtml(index.name)}</div>
          <div class="index-value">${numberFmt.format(index.value)}</div>
          <div class="sub ${cls}">${sign}${percentFmt.format(index.delta)}%</div>
        </div>
      `;
    })
    .join("");
}

/** 시장 탭의 전체 종목 목록을 렌더링한다. 클릭 시 해당 종목 차트로 이동. */
function renderMarket() {
  el.marketList.innerHTML = state.stocks
    .map((stock) => {
      const change = ((stock.price - stock.prevClose) / Math.max(1, stock.prevClose)) * 100;
      const cls = change > 0 ? "up" : change < 0 ? "down" : "flat";
      const sign = change >= 0 ? "+" : "";
      return `
        <button class="market-item" data-symbol="${stock.symbol}" aria-label="${escapeHtml(stock.name)} 선택">
          <div>
            <strong>${escapeHtml(stock.name)}</strong>
            <div class="sub">${escapeHtml(stock.symbol)} · ${escapeHtml(stock.sector)}</div>
          </div>
          <div class="price">
            <strong>${numberFmt.format(stock.price)}원</strong>
            <div class="sub ${cls}">${sign}${percentFmt.format(change)}%</div>
          </div>
        </button>
      `;
    })
    .join("");

  el.marketList.querySelectorAll("[data-symbol]").forEach((node) => {
    node.addEventListener("click", () => openChartForSymbol(node.dataset.symbol));
  });
}

/**
 * 포트폴리오 탭에 보유 종목 목록을 렌더링한다.
 * 평단가 대비 수익률을 퍼센트로 표시하고, 수익(빨강)/손실(파랑) 색으로 구분한다.
 */
function renderPortfolio() {
  const rows = state.stocks
    .map((stock) => {
      const qty = state.holdings[stock.symbol] ?? 0;
      if (!qty) {
        return null;
      }
      const amount = qty * stock.price;
      const avgCost = state.avgCosts[stock.symbol] ?? stock.price;
      const pnlPct = ((stock.price - avgCost) / avgCost) * 100;
      const pnlSign = pnlPct >= 0 ? "+" : "";
      const pnlClass = pnlPct >= 0 ? "up" : "down";
      return `
        <div class="portfolio-item portfolio-clickable" data-symbol="${stock.symbol}" role="button" tabindex="0" aria-label="${escapeHtml(stock.name)} 차트 보기">
          <div class="row">
            <strong>${escapeHtml(stock.name)}</strong>
            <strong class="${pnlClass} pf-pnl">${pnlSign}${percentFmt.format(pnlPct)}%</strong>
          </div>
          <div class="sub">평단 ${numberFmt.format(Math.round(avgCost))}원 · 현재가 ${numberFmt.format(stock.price)}원 · ${numberFmt.format(qty)}주</div>
          <div class="sub pf-amount">${numberFmt.format(amount)}원</div>
        </div>
      `;
    })
    .filter(Boolean);

  el.portfolioList.innerHTML = rows.length
    ? rows.join("")
    : "<div class=\"portfolio-item\">아직 보유 종목이 없습니다. 시장 탭에서 종목을 선택해 거래해보세요.</div>";

  el.portfolioList.querySelectorAll("[data-symbol]").forEach((node) => {
    node.addEventListener("click", () => openChartForSymbol(node.dataset.symbol));
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openChartForSymbol(node.dataset.symbol);
      }
    });
  });
}

/** 심볼을 선택하고 차트 탭으로 전환한다. 시장·포트폴리오 탭에서 공통 사용. */
function openChartForSymbol(symbol) {
  if (!symbol) {
    return;
  }

  state.selectedSymbol = symbol;
  state.chartFitted = false;
  persist();
  renderSelected();
  drawChart();
  switchTab("chart");
}

/** 뉴스 피드 목록을 렌더링한다. 영향도(%)를 상승/하락 색으로 표시. */
function renderNews() {
  el.newsList.innerHTML = state.news.length
    ? state.news
        .map((item) => {
          const cls = item.effect >= 0 ? "up" : "down";
          const sign = item.effect >= 0 ? "+" : "";
          return `
            <div class="news-item">
              <div class="row">
                <strong>${escapeHtml(item.text)}</strong>
                <span class="${cls}">${sign}${item.effect}%</span>
              </div>
              <div class="sub">발행 ${escapeHtml(item.createdAt)}</div>
            </div>
          `;
        })
        .join("")
    : "<div class=\"news-item\">뉴스 대기 중입니다. 잠시 후 자동으로 뉴스가 생성됩니다.</div>";
}

/**
 * 상단 뉴스 티커 마퀴 콘텐츠를 갱신한다.
 * 최신 뉴스 6개를 두 번 복제해 끊김 없는 슬라이드 효과를 만든다.
 */
function renderTicker() {
  const feed = state.news.slice(0, 6).map((item) => item.text);
  const fallback = ["장 시작 대기", "AI/반도체 강세", "에너지 섹터 주목"];
  const lines = (feed.length ? feed : fallback).map((line) => `<span>${escapeHtml(line)}</span>`).join("");
  el.tickerTrack.innerHTML = lines + lines;
}

/**
 * 차트 탭 상단의 종목명·현재가 및 주문 패널의 현금·보유수량·최대매수 수치를 갱신한다.
 * selectedSymbol 이 바뀔 때마다 호출된다.
 */
function renderSelected() {
  const stock = getSelectedStock();
  if (!stock) {
    return;
  }

  const ownQty = state.holdings[stock.symbol] ?? 0;
  const maxBuyQty = Math.floor(state.cash / stock.price);

  el.symbolName.textContent = `${stock.name} (${stock.symbol})`;
  el.symbolPrice.textContent = `${numberFmt.format(stock.price)}원`;

  if (el.orderCash) {
    el.orderCash.textContent = `${numberFmt.format(state.cash)}원`;
  }
  if (el.orderHolding) {
    el.orderHolding.textContent = `${numberFmt.format(ownQty)}주`;
  }
  if (el.orderMaxBuy) {
    el.orderMaxBuy.textContent = `${numberFmt.format(maxBuyQty)}주`;
  }
}

// ── 차트 ──────────────────────────────────────────────────────────────────
/**
 * lightweight-charts 인스턴스를 생성하고 다크 테마 옵션을 적용한다.
 * 차트 컨테이너 크기를 측정해 초기 width/height를 설정한다.
 */
function initChart() {
  if (!window.LightweightCharts) {
    document.querySelector("#chartContainer").innerHTML = "<div class=\"sub\" style=\"padding: 12px;\">차트 라이브러리를 불러오지 못했습니다.</div>";
    return;
  }

  const target = document.querySelector("#chartContainer");
  const width = Math.max(120, target.clientWidth || 280);
  const height = Math.max(120, target.clientHeight || 180);

  state.chart = LightweightCharts.createChart(target, {
    width,
    height,
    layout: {
      background: { color: "#0a1220" },
      textColor: "#9badc8"
    },
    rightPriceScale: {
      borderColor: "rgba(255,255,255,0.08)"
    },
    timeScale: {
      borderColor: "rgba(255,255,255,0.08)",
      timeVisible: true,
      secondsVisible: false
    },
    grid: {
      vertLines: { color: "rgba(255,255,255,0.04)" },
      horzLines: { color: "rgba(255,255,255,0.04)" }
    },
    crosshair: {
      mode: 0
    },
    handleScale: {
      pinch: true,
      mouseWheel: true
    }
  });

  resizeChartToContainer();
}

/**
 * 현재 선택된 종목의 히스토리 데이터로 차트를 그린다.
 * chartType이 바뀐 경우에만 시리즈를 재생성하고, 그렇지 않으면 기존 시리즈를 재사용한다.
 */
function drawChart() {
  if (!state.chart) {
    return;
  }

  const stock = getSelectedStock();
  if (!stock) {
    return;
  }

  const lineData = normalizeLineData(stock.history);
  if (lineData.length < 3) {
    return;
  }

  if (state.series && state.seriesType !== state.chartType) {
    try {
      state.chart.removeSeries(state.series);
    } catch {
      // Ignore stale series cleanup errors from chart internals.
    }
    state.series = null;
    state.seriesType = null;
    state.chartFitted = false;
  }

  if (state.chartType === "line") {
    if (!state.series) {
      state.series = createSeries("line", {
        color: "#f59e0b",
        lineWidth: 2
      });
      state.seriesType = "line";
    }

    safeSetSeriesData(state.series, lineData);
  } else if (state.chartType === "area") {
    if (!state.series) {
      state.series = createSeries("area", {
        lineColor: "#f59e0b",
        topColor: "rgba(245,158,11,0.35)",
        bottomColor: "rgba(245,158,11,0.04)"
      });
      state.seriesType = "area";
    }

    safeSetSeriesData(state.series, lineData);
  } else {
    if (!state.series) {
      state.series = createSeries("candlestick", {
        upColor: "#ef4444",
        downColor: "#3b82f6",
        wickUpColor: "#ef4444",
        wickDownColor: "#3b82f6",
        borderVisible: false
      });
      state.seriesType = "candlestick";
    }

    const candles = toCandles(lineData);
    if (candles.length < 2) {
      return;
    }

    safeSetSeriesData(state.series, candles);
  }

  if (isChartPanelActive() && !state.chartFitted) {
    state.chart.timeScale().fitContent();
    state.chartFitted = true;
  }
}

/**
 * series.setData()를 try-catch로 감싸 호출한다.
 * lightweight-charts 내부 오류 발생 시 시리즈를 초기화해 다음 드로우에서 자동 복구한다.
 */
function safeSetSeriesData(series, data) {
  if (!series || !Array.isArray(data) || data.length === 0) {
    return;
  }

  try {
    series.setData(data);
  } catch {
    // Reset series on malformed/stale state and recover on next draw.
    state.series = null;
    state.seriesType = null;
    state.chartFitted = false;
  }
}

/**
 * lightweight-charts v4(addLineSeries 등) / v5(addSeries + 생성자) API 양쪽을 지원하는
 * 시리즈 생성 래퍼. 버전별 API 차이를 여기서 흡수한다.
 */
function createSeries(type, options) {
  if (!state.chart) {
    return null;
  }

  if (type === "line" && typeof state.chart.addLineSeries === "function") {
    return state.chart.addLineSeries(options);
  }
  if (type === "area" && typeof state.chart.addAreaSeries === "function") {
    return state.chart.addAreaSeries(options);
  }
  if (type === "candlestick" && typeof state.chart.addCandlestickSeries === "function") {
    return state.chart.addCandlestickSeries(options);
  }

  if (typeof state.chart.addSeries !== "function" || !window.LightweightCharts) {
    toast("차트 API를 찾지 못했습니다.");
    return null;
  }

  const constructors = {
    line: window.LightweightCharts.LineSeries,
    area: window.LightweightCharts.AreaSeries,
    candlestick: window.LightweightCharts.CandlestickSeries
  };

  const ctor = constructors[type];
  if (!ctor) {
    toast("현재 차트 타입이 지원되지 않습니다.");
    return null;
  }

  return state.chart.addSeries(ctor, options);
}

/**
 * 라인 데이터(종가 배열)를 OHLC 캔들 데이터로 변환한다.
 * 실제 틱별 고가/저가가 없으므로 종가 기준으로 소폭 랜덤 노이즈를 추가한다.
 */
function toCandles(history) {
  const result = [];

  for (let i = 1; i < history.length; i += 1) {
    const prev = history[i - 1].value;
    const curr = history[i].value;
    const open = prev;
    const close = curr;
    const high = Math.max(open, close) * (1 + Math.random() * 0.004);
    const low = Math.min(open, close) * (1 - Math.random() * 0.004);

    result.push({
      time: history[i].time,
      open: Math.round(open),
      high: Math.round(high),
      low: Math.round(low),
      close: Math.round(close)
    });
  }

  return result;
}

/**
 * 히스토리 배열을 정규화한다.
 * - 중복 타임스탬프 제거 (Map 사용)
 * - NaN / 0 이하 값 필터
 * - 시간 오름차순 정렬
 */
function normalizeLineData(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  const deduped = new Map();

  for (const row of history) {
    const t = Math.floor(Number(row?.time));
    const v = Number(row?.value);

    if (!Number.isFinite(t) || !Number.isFinite(v) || v <= 0) {
      continue;
    }

    deduped.set(t, Math.round(v));
  }

  return Array.from(deduped.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([time, value]) => ({ time, value }));
}

/** 차트 패널이 현재 화면에 보이는지(active 클래스 여부)를 반환한다. */
function isChartPanelActive() {
  const panel = document.querySelector("#panel-chart");
  return Boolean(panel && panel.classList.contains("active"));
}

/**
 * #chartContainer의 실제 크기(clientWidth/Height)를 측정해 차트에 적용한다.
 * 80px 미만이면 레이아웃이 아직 확정되지 않은 것으로 보고 건너뛴다.
 */
function resizeChartToContainer() {
  if (!state.chart) {
    return false;
  }

  const target = document.querySelector("#chartContainer");
  if (!target) {
    return false;
  }

  const width = Math.floor(target.clientWidth);
  const height = Math.floor(target.clientHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 80 || height < 80) {
    return false;
  }

  try {
    state.chart.applyOptions({ width, height });
    return true;
  } catch {
    return false;
  }
}

// ── 거래 주문 ─────────────────────────────────────────────────────────────
/** 수량 입력창의 값을 읽어 executeOrder 에 전달한다. */
function placeOrder(side) {
  const qty = Number(el.qtyInput.value);
  executeOrder(side, qty);
}

/**
 * 빠른 주문 버튼(25%/50%/풀매수 등)을 처리한다.
 * percent 값을 기반으로 매수 가능 현금 또는 보유 수량의 일정 비율만큼 주문한다.
 */
function runQuickOrder(action, percent) {
  const stock = getSelectedStock();
  if (!stock) {
    return;
  }

  const own = state.holdings[stock.symbol] ?? 0;
  let qty = 0;

  if (action === "full-buy") {
    qty = Math.floor(state.cash / stock.price);
    if (qty <= 0) {
      toast("풀매수 가능한 수량이 없습니다.");
      return;
    }
    executeOrder("buy", qty);
    return;
  }

  if (action === "full-sell") {
    qty = own;
    if (qty <= 0) {
      toast("풀매도 가능한 보유 수량이 없습니다.");
      return;
    }
    executeOrder("sell", qty);
    return;
  }

  if (!Number.isFinite(percent)) {
    return;
  }

  if (action === "buy") {
    qty = Math.floor((state.cash * (percent / 100)) / stock.price);
  } else if (action === "sell") {
    qty = Math.floor(own * (percent / 100));
  } else {
    return;
  }

  if (qty <= 0) {
    toast("주문 가능한 수량이 없습니다.");
    return;
  }

  executeOrder(action, qty);
}

/**
 * 실제 매수/매도를 처리한다.
 * 매수: 현금 차감, 평균매수가 갱신, 보유수량 증가.
 * 매도: 현금 증가, 보유수량 감소, 전량 매도 시 평단가 초기화.
 */
function executeOrder(side, qty) {
  const stock = getSelectedStock();
  if (!stock || !Number.isFinite(qty) || qty <= 0) {
    toast("주문 수량을 확인해주세요.");
    return;
  }

  const price = stock.price;
  const amount = qty * price;
  const ownQty = state.holdings[stock.symbol] ?? 0;

  if (side === "buy") {
    if (amount > state.cash) {
      toast("보유 현금이 부족합니다.");
      return;
    }
    state.cash -= amount;
    const prevAvg = state.avgCosts[stock.symbol] ?? price;
    state.avgCosts[stock.symbol] = ((prevAvg * ownQty) + (price * qty)) / (ownQty + qty);
    state.holdings[stock.symbol] = ownQty + qty;
    toast(`${stock.name} ${numberFmt.format(qty)}주 매수 체결`);
  } else {
    if (qty > ownQty) {
      toast("보유 수량이 부족합니다.");
      return;
    }
    state.cash += amount;
    state.holdings[stock.symbol] = ownQty - qty;
    if (state.holdings[stock.symbol] <= 0) {
      delete state.avgCosts[stock.symbol];
    }
    toast(`${stock.name} ${numberFmt.format(qty)}주 매도 체결`);
  }

  persist();
  renderAll();
}

/**
 * 하단 힌트 영역에 메시지를 2.6초간 표시한다.
 * 다른 토스트가 끼어들지 않은 경우에만 원래 텍스트로 복원한다.
 */
function toast(text) {
  el.installHint.textContent = text;
  window.setTimeout(() => {
    if (el.installHint.textContent === text) {
      el.installHint.textContent = "홈 화면에 추가하면 앱처럼 빠르게 실행됩니다.";
    }
  }, 2600);
}

/** 헤더의 초기화 버튼 클릭 시 저장 데이터를 지우고 기본 상태로 되돌린다. */
function resetGameData() {
  if (!state.config) {
    return;
  }

  const confirmed = window.confirm("게임 데이터를 초기화할까요? 보유 종목과 수익 기록이 모두 사라집니다.");
  if (!confirmed) {
    return;
  }

  localStorage.removeItem(state.config.app.storageKey);
  hydrateState(state.config);
  persist();

  if (el.qtyInput) {
    el.qtyInput.value = "";
  }

  switchTab("market");
  renderAll();
  toast("게임 데이터가 초기화되었습니다.");
}

/** state.selectedSymbol에 해당하는 종목 객체를 반환한다. 없으면 undefined. */
function getSelectedStock() {
  return state.stocks.find((stock) => stock.symbol === state.selectedSymbol);
}

// ── 데이터 저장·복원 ──────────────────────────────────────────────────────
/**
 * 현재 게임 상태를 localStorage에 저장한다.
 * 종목 히스토리는 historySize 개수로 잘라 저장 용량을 제한한다.
 */
function persist() {
  const snapshots = {};
  state.stocks.forEach((stock) => {
    snapshots[stock.symbol] = {
      price: stock.price,
      prevClose: stock.prevClose,
      bias: stock.bias,
      history: stock.history.slice(-state.config.simulation.historySize)
    };
  });

  const payload = {
    cash: state.cash,
    holdings: state.holdings,
    avgCosts: state.avgCosts,
    selectedSymbol: state.selectedSymbol,
    stockSnapshots: snapshots,
    news: state.news
  };

  saveUserData(state.config.app.storageKey, state.config.app.securitySalt, payload);
}

/**
 * 게임 데이터를 XOR 인코딩 후 base64로 변환해 localStorage에 저장한다.
 * 단순 난독화로 브라우저 개발자 도구에서 직접 수정을 방지한다.
 */
function saveUserData(key, salt, data) {
  const raw = JSON.stringify(data);
  const mixed = raw
    .split("")
    .map((ch, idx) => String.fromCharCode(ch.charCodeAt(0) ^ salt.charCodeAt(idx % salt.length)))
    .join("");
  localStorage.setItem(key, btoa(unescape(encodeURIComponent(mixed))));
}

/** localStorage에서 데이터를 읽어 XOR 복호화 후 파싱해 반환한다. 실패 시 null을 반환. */
function loadUserData(key, salt) {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) {
      return null;
    }

    const decoded = decodeURIComponent(escape(atob(saved)));
    const plain = decoded
      .split("")
      .map((ch, idx) => String.fromCharCode(ch.charCodeAt(0) ^ salt.charCodeAt(idx % salt.length)))
      .join("");

    return JSON.parse(plain);
  } catch {
    return null;
  }
}

// ── 브라우저 기본 동작 차단 & PWA 등록 ──────────────────────────────────
/**
 * 앱 UX를 해치는 브라우저 기본 동작을 차단한다.
 * - 우클릭 메뉴, 텍스트 선택, 드래그, 핀치줌(Ctrl+휠/키) 비활성화.
 */
function lockDefaultBrowserActions() {
  const blockEvents = ["contextmenu", "copy", "cut", "selectstart", "dragstart", "gesturestart"];
  blockEvents.forEach((name) => {
    document.addEventListener(name, (event) => event.preventDefault(), { passive: false });
  });

  document.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey) {
        event.preventDefault();
      }
    },
    { passive: false }
  );

  document.addEventListener("keydown", (event) => {
    const key = event.key;
    if ((event.ctrlKey || event.metaKey) && (key === "+" || key === "-" || key === "0")) {
      event.preventDefault();
    }
  });
}

/**
 * Service Worker(sw.js)를 등록해 PWA 오프라인 캐시를 활성화한다.
 * 지원하지 않는 환경에서는 조용히 건너뛴다.
 */
function registerPwa() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      // 새 SW가 대기 중이면 즉시 전환 요청
      const activate = (worker) => {
        worker.postMessage({ type: "SKIP_WAITING" });
      };

      if (reg.waiting) {
        activate(reg.waiting);
      }

      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) {
          return;
        }
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            // 새 버전 설치 완료 → 즉시 활성화 후 페이지 새로고침
            activate(newWorker);
          }
        });
      });
    }).catch(() => {});

    // SW가 controllerchange(새 SW 활성화)되면 페이지를 자동 새로고침
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }

  el.installHint.textContent = "홈 화면에 추가하면 앱처럼 빠르게 실행됩니다.";
}

// ── 유틸리티 ─────────────────────────────────────────────────────────────
/** 배열에서 무작위 요소 하나를 반환한다. */
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 숫자 value를 [min, max] 범위로 제한한다. */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** XSS 방지를 위해 HTML 특수문자를 엔티티로 이스케이프한다. */
function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

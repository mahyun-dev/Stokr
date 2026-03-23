# 📈 LStock — 모바일 주식 시뮬레이션 게임

> 설치 없이 즐기는 실감나는 모바일 주식 거래 시뮬레이터

<p align="center">
  <a href="https://mahyun-dev.github.io/lstock/" target="_blank">
    <img src="https://img.shields.io/badge/▶%20지금%20바로%20실행하기-LStock-f59e0b?style=for-the-badge&logo=github" alt="LStock 실행하기" />
  </a>
</p>

---

## 🚀 바로 실행

**👉 [여기를 클릭해서 LStock 실행하기](https://mahyun-dev.github.io/lstock/)**

스마트폰 브라우저에서 열면 홈 화면에 추가해 앱처럼 사용할 수 있습니다 (PWA 지원).

---

## 🎮 게임 소개

LStock은 실제 주식 시장을 모방한 모바일 전용 시뮬레이션 게임입니다.  
초기 자본 **5,000만 원**으로 시작해 20개 종목을 자유롭게 매수·매도하며 자산을 불려나가세요.

- 실시간 시세 변동 (2.2초 간격)
- 랜덤 경제 뉴스 발행 (15~30초 간격) — 주가에 즉각 영향
- 루미노아 그룹 계열사 8개 + 독립 기업 12개, 총 20개 종목
- 평단가 자동 계산 및 수익률 색상 표시
- KOSPI / KOSDAQ / KRX100 지수 실시간 연동
- PWA — 홈 화면 추가 후 앱처럼 실행 가능

---

## 📱 화면 구성

| 탭 | 설명 |
|---|---|
| 시장 | 전체 종목 시세, 지수 요약, 실시간 뉴스 티커 |
| 차트 | 선택 종목의 라인 / 캔들 / 에리어 차트, 1탭 거래 |
| 포트폴리오 | 보유 종목 목록, 평단가, 수익률(%) |
| 뉴스 | 최근 경제 뉴스 피드 및 주가 영향 |

---

## 🏢 등록 종목 (20개)

### 루미노아 그룹 계열사
| 심볼 | 이름 | 업종 |
|------|------|------|
| LUM | 루미노아 | 복합기업지주 |
| LDEV | 루미노아 개발사 | 소프트웨어 |
| LMALL | 루미노아 쇼핑 | 커머스 |
| LPAY | 루미노아 페이 | 핀테크 |
| LLOG | 루미노아 로지스틱스 | 물류 |
| LCLD | 루미노아 클라우드 | 클라우드 |
| LBIO | 루미노아 바이오랩 | 바이오 |
| LENT | 루미노아 엔터테인먼트 | 콘텐츠 |

### 독립 상장 기업
| 심볼 | 이름 | 업종 |
|------|------|------|
| SKYS | 스카이세미 | 반도체 |
| NXR | 넥스트론 | 소프트웨어 |
| NVGM | 노바게임 | 게임 |
| HLXM | 헬릭스메드 | 헬스케어 |
| JBOT | 지봇 | 로보틱스 |
| VLTM | 볼타모빌 | 모빌리티 |
| GRNE | 그리넷에너지 | 신재생에너지 |
| AEDU | 에이블에듀 | 에듀테크 |
| ADNX | 애드넥스 | 광고기술 |
| PFARM | 플레이팜 | 푸드테크 |
| WTRV | 윙스트래블 | 여행 |
| ZINS | 제로인슈 | 보험테크 |

---

## ⚙️ 기술 스택
- **lightweight-charts** — TradingView 오픈소스 차트 라이브러리
- **CSS Custom Properties** — 다크 테마 변수 기반 스타일링
- **PWA** — Service Worker + Web App Manifest
- **localStorage** — 게임 데이터 자동 저장 (XOR 인코딩)

---

## 📂 파일 구조

```
LStock/
├── index.html              # 앱 HTML 구조 (단일 페이지)
├── app.js                  # 전체 앱 로직 (시뮬레이션, 렌더링, 거래)
├── styles.css              # 모바일 전용 다크 테마 스타일
├── sw.js                   # Service Worker (오프라인 캐시)
├── manifest.webmanifest    # PWA 설정
├── icon.svg                # 앱 아이콘
└── config/
    └── defaults.json       # 주식 종목, 뉴스 템플릿, 시뮬레이션 설정
```

---
## 🗂️ config/defaults.json 사용법

모든 게임 수치는 `config/defaults.json` 하나에서 관리됩니다.  
코드를 수정하지 않고 이 파일만 편집해도 게임 전체가 달라집니다.

### app — 앱 기본 정보

```jsonc
"app": {
  "name": "LStock",           // 화면에 표시되는 앱 이름
  "version": "1.0.0",
  "storageKey": "lumiverse_user_v1",  // localStorage 키 (변경 시 기존 세이브 데이터 초기화)
  "securitySalt": "luminoa-kr-2026"   // XOR 인코딩용 솔트 (변경 시 기존 세이브 데이터 복호화 불가)
}
```

### theme — 색상 테마

```jsonc
"theme": {
  "up": "#EF4444",     // 상승 색 (기본: 빨강, 한국 주식 컨벤션)
  "down": "#3B82F6",   // 하락 색 (기본: 파랑)
  "accent": "#F59E0B"  // 강조 색 (탭 활성, 포트폴리오 hover 등)
}
```

### simulation — 시뮬레이션 속도 및 용량

```jsonc
"simulation": {
  "tickMs": 2200,       // 시장 시세 갱신 주기 (밀리초). 낮출수록 빠른 게임
  "newsMinMs": 15000,   // 뉴스 최소 발행 간격 (ms)
  "newsMaxMs": 30000,   // 뉴스 최대 발행 간격 (ms). 이 범위에서 무작위 선택
  "maxNews": 24,        // 뉴스 피드에 보관할 최대 개수
  "historySize": 180    // 종목당 보관할 가격 히스토리 개수 (차트 표시 길이)
}
```

> **뉴스 주기 예시:** `newsMinMs: 5000`, `newsMaxMs: 8000` → 5~8초마다 뉴스 발행  
> **빠른 게임:** `tickMs: 800` 으로 낮추면 시세가 초당 1회 이상 갱신

### user — 게임 초기값

```jsonc
"user": {
  "initialCash": 50000000  // 초기 지급 현금 (원). 저장 데이터 없을 때만 적용
}
```

### indices — 상단 지수 패널

```jsonc
"indices": [
  { "name": "KOSPI",  "value": 2748.11 },  // 표시 이름 + 시작 값
  { "name": "KOSDAQ", "value": 912.75  },
  { "name": "KRX100", "value": 6732.3  }
]
```

> 지수는 주식 가격과 독립적으로 매 틱마다 ±0.55% 범위에서 랜덤 변동합니다.

### stocks — 종목 목록

```jsonc
"stocks": [
  {
    "symbol": "LUM",           // 고유 식별자 (대문자 영문). KEY로 사용되므로 중복 불가
    "name": "루미노아",          // 화면에 표시되는 종목명
    "sector": "복합기업지주",     // 업종 (뉴스 {sector} 치환에 사용)
    "price": 91800,            // 시작 가격 (원). 최솟값 500원
    "volatility": 3.1          // 변동성 계수. 높을수록 하루 등락폭이 커짐
  }
]
```

> **volatility 가이드:**  
> `1.0~2.0` — 우량주형 (안정적)  
> `2.5~3.5` — 일반 성장주  
> `4.0~5.0` — 바이오·게임 등 고변동 섹터

### newsTemplates — 뉴스 템플릿

```jsonc
"newsTemplates": [
  {
    "text": "속보 | {name}, 2분기 영업이익 예상치 상회",
    // {name}   → 랜덤 선택된 종목명으로 치환
    // {sector} → 해당 종목 업종으로 치환
    "impact": 5,        // 주가 영향 %. 양수=상승, 음수=하락. 범위: -10 ~ +10 권장
    "bias": "positive"  // "positive" | "negative" (표시 전용, 로직에는 impact 사용)
  }
]
```

> **뉴스가 주가에 미치는 영향:**  
> 뉴스 텍스트에 종목명 또는 업종명이 포함되면 해당 종목 가격이 즉시 `impact%` 만큼 변동합니다.  
> `bias` 값은 추세 가중치(`impact / 6`)로도 누적되어 이후 몇 틱 동안 방향성에 영향을 줍니다.

---

## 🛠️ 로컬 개발

```bash
# 저장소 클론
git clone https://github.com/mahyun-dev/test.git
cd test

# 로컬 서버 실행 (Python)
python -m http.server 8080

# 브라우저에서 열기
open http://localhost:8080
```

> `index.html`을 파일로 직접 열면 Service Worker와 Fetch API가 제대로 동작하지 않으니 반드시 로컬 서버를 통해 열어주세요.

---

## 📄 라이선스

MIT

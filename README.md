# web: 화면 (Next.js 16)

## 실행

```bash
nvm use            # 루트 .nvmrc = Node 24 (Next 16은 Node 20.9 이상 필요)
npm install
npm run dev        # http://localhost:3000
```

## 화면

| 경로 | 화면 | 명세 |
|---|---|---|
| `/` | 플랫폼 랜딩 (문제, 작동 방식, 이용 대상, 안전 구조) | — |
| `/login` | 로그인 · 조직 선택 (지갑 연결은 아직 데모 계정) | S0 |
| `/shipper` | 화주 대시보드 (한도, 처리할 일, 진행 중 화물, 담보 현황) | S1 |
| `/shipper/shipments`, `/shipper/shipments/[bl]` | 화물 목록, B/L 타임라인 + D/O | S4 |
| `/shipper/collateral` | 담보 (스테이블코인 잠금·해제, 수익증권 증명) | S2 |
| `/shipper/rules` | 자동승인 규칙 | S3 |
| `/shipper/repay` | 상환·연체 | S7 |
| `/carrier`, `/carrier/arrivals`, `/carrier/invoices`, `/carrier/invoices/[bl]`, `/carrier/invoices/new`, `/carrier/shippers`, `/carrier/settings` | 선사 대시보드, 입항 예정 B/L(적하목록·자동 청구 상태), 청구서 목록·상세 + 최종 금액 확정, 청구서 작성(추가 청구 / 예상 청구 수동 발행), 거래 화주, 설정(자동 청구·요율표) | S5 |
| `/gate`, `/gate/history` | D/O 확인·반출 (휴대폰 우선: QR 카메라 스캔, 컨테이너 대조, 하단 고정 반출 버튼), 반출 기록 | S6 |
| `/do/[id]` | 트럭 기사용 D/O (로그인 없이 링크로 열기, 실제 QR, 반출되면 자동으로 "사용됨") | S6 |
| `/demo` | 데모 컨트롤 = 외부 시스템 시뮬레이터. 장면 점프(0 처음 ~ 7 연체), 시계, 출처별 이벤트(선사 시스템 적하목록·입항 예정 변경 / PORT-MIS 입항 / 증권사 평가액·질권 / 터미널 반납 지연), 돈의 흐름, 백단 로그. 메뉴에 노출 안 됨, 랜딩 푸터에서만 링크 | S8 |

역할별 화면은 `src/components/AppShell.tsx` 하나로 그린다 (로고, 역할 메뉴, 조직·지갑, 로그아웃). 브라우저 탭을 역할별로 여러 개 열면 같은 상태를 1.5초 간격으로 함께 봅니다.

디자인: 팔레트 A. Harbor Navy (`docs/palette.html`), 폰트 Pretendard. 브랜드 네이비는 주 버튼·진행 완료, 오렌지는 입항·지급+D/O 순간에만 쓴다.

## 휴대폰으로 게이트 데모하기

- 같은 와이파이에서 휴대폰으로 `http://<PC의 IP>:3000` 접속 (dev 서버가 실행 시 Network 주소를 보여 준다)
- 휴대폰 카메라는 **HTTPS에서만** 켜진다. HTTP로 접속하면 스캐너가 자동으로 "QR 사진 찍어서 읽기"로 바뀌고, 이 방식은 HTTP에서도 동작한다
- 실시간 카메라 스캔까지 보여 주려면 `npx next dev --experimental-https` (자체 서명 인증서라 휴대폰에서 경고를 한 번 넘겨야 함) 또는 Vercel 배포
- 장면: 화주 화물 상세 → "기사에게 D/O 보내기" → 기사 폰에서 `/do/...` QR 표시 → 게이트 폰 `/gate` "QR 스캔" → 컨테이너 체크 → 반출 처리 → 기사 폰 화면이 "사용됨"으로 바뀜

## 구조

```
src/lib/domain/   프로그램 규칙의 TS 사본 (mock). instruction 하나 = engine.apply()의 case 하나
  types.ts        계정 구조 (명세 B1)
  engine.ts       한도 계산, 자동승인 규칙, 입항 지급+D/O, 확정, 상환, 연체
  seed.ts         데모 초기 상태와 샘플 값 (prototype.html과 같은 숫자)
src/lib/server/   서버 메모리 원장 (재시작하면 초기화)
src/app/api/      GET /api/state (인덱서 역할), POST /api/actions (트랜잭션 전송 역할)
src/lib/client/   상태 polling + act()
src/lib/labels.ts 결정 대기 항목에 따라 바뀔 표기 (LENDER 등, DECISIONS 12장)
```

## Anchor 프로그램이 나오면

1. `POST /api/actions`가 mock 엔진 대신 실제 instruction을 보낸다. 화주·선사 서명은 브라우저 지갑으로 옮긴다 (D-6).
2. `GET /api/state`는 RPC나 인덱서에서 계정을 읽어 같은 `LedgerState` 모양으로 돌려준다.
3. 화면 코드는 바꾸지 않는다. `engine.ts`는 프로그램 테스트의 기대값으로 쓴다.

## 데모 순서 (샘플)

발표 중 꼬이면 `/demo` 맨 위 "장면으로 이동"에서 해당 단계로 바로 점프한다. 장면 정의는 `src/lib/domain/seed.ts`의 `SCENARIOS`.


1. 화주 `/shipper/collateral` → 50,000,000 잠그기 (한도 6,000만 → 1억 500만)
2. 화주 `/shipper/rules` → 규칙 저장
3. `/demo` 시계 "11/28 선사 자동 청구" → 선사 시스템이 요율표로 506,000원 예상 청구서 자동 발행 (화주 규칙 통과 → 자동 승인, 예약 607,200). 선사는 아무것도 누르지 않음
4. `/demo` 시계 "12/03 입항" → 입항 이벤트 (선사 503,470 수령, D/O 발급)
5. `/demo` 시계 "12/09 반출" → 게이트 `/gate` → D/O 조회 → 반출 처리 (입항 후 6일, 무료 보관 3일)
6. `/demo` 시계 "12/09 확정" → 선사 대시보드 "확정 필요" → 시스템이 계산한 보관료(유료 3일 × 2대 = 48,000) 확인하고 확정 (남은 예약 53,200 복귀)
6-1. (선택) `/demo` 터미널 "지연 통보" 3일 → 선사 대시보드 "터미널 통보" → 청구서 작성에 반납 지연료 60,000(요율표 3일 × 2대)과 사유가 미리 채워짐 → 추가 청구 (규칙 통과 → 즉시 지급, 별도 대출) / ETC는 화주 승인 필요
7. `/demo` 시계 "12/13 만기" → 화주 `/shipper/repay` → 555,727원 상환 (원금 554,000 + 이자 1,727)

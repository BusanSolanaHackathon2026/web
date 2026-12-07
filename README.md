# D&D Pass

**입항하는 순간, 바로 반출.**

선박이 입항하는 순간 선사 부대비용 지급과 D/O(화물인도지시서) 발급을 Solana 트랜잭션 한 건으로 처리하는 화주용 서비스입니다.

> D&D = **Demurrage & Detention** (체선료·지체료). 화주가 화물을 제때 빼지 못해 내는 비용을 말합니다.

| 저장소                                                             | 내용                                               |
| ------------------------------------------------------------------ | -------------------------------------------------- |
| [web](https://github.com/BusanSolanaHackathon2026/web) (이 저장소) | 화주·선사·게이트 화면, 데모 컨트롤, 체인 연결 서버 |
| [program](https://github.com/BusanSolanaHackathon2026/program)     | Anchor 프로그램 (Solana 온체인 로직), 흐름 테스트  |

---

## 문제

배가 도착한 뒤 화주가 화물을 찾아가기 위해서 **부대비용 선납 → 선사의 입금 확인 → D/O 발급**의 과정을 거치는데 이는 사람이 건마다 직접 처리합니다. 이 과정에서 선납 송금이 늦거나 금액이 틀릴 경우, 선사의 입금 확인이 오래 걸리는 경우, 주말·공휴일·해외 송금 등의 이유로 늦어질 경우 그 며칠 동안 D&D가 쌓입니다.

- **중소 화주**: 신용거래처 대우를 못 받아 건마다 선납, 현금 흐름 부담
- **대기업 화주**: 포워더 대납과 내부 결재 단계에 묶여 지연
- **포워더**: 화주 대신 돈을 내느라 자금이 묶임
- **선사**: 입금 확인·D/O 발급이 수작업, 화물이 방치되면 보관·처리 비용을 떠안음

## 해결

**한도는 한 번, 입항하는 순간 지급과 D/O 발급이 한 번에.**

1. **한도**: 여신기관이 화주의 신용과 담보를 심사해 한도를 정합니다. 화주는 한도 안에서 카드처럼 자유롭게 씁니다(리볼빙).
2. **입항 전**: 선사 시스템이 적하목록·요율표로 예상 청구서를 자동 발행하고, 화주가 미리 정한 자동승인 규칙으로 승인됩니다. (예: 한도에서 120%를 예약)
3. **입항**: 입항 오라클이 서명하면 **선사 지급 + 수수료 + 대출 생성 + D/O 발급**이 한 트랜잭션에서 일어납니다. 하나라도 실패하면 전부 취소됩니다.
4. **반출**: 트럭 기사가 D/O QR을 게이트에 보여 주면 반출. 보관료는 자동 계산되고, 남은 예약은 바로 한도로 돌아갑니다.
5. **상환**: 5~10일 후불. 갚으면 한도가 복원되고, 연체되면 자동 승인이 멈춥니다.

선사는 입항 당일 수금(미수금 0)하고, 화주는 선납 없이 화물을 바로 뺍니다. D&D Pass는 **돈도 담보도 보관하지 않고 보증도 서지 않습니다.** 한도 제공과 지급 실행은 여신기관이 합니다.

## 솔라나를 쓴 곳

|                              | 무엇                                                                                                                                     | 왜                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **원자적 실행**              | `attest_arrival` + `pay_and_issue_do`가 한 트랜잭션                                                                                      | 지급과 D/O가 동시에 일어나야 "보증"이 아니라 "이미 받은 돈"이 됨 |
| **D/O = PDA**                | 옮기는 instruction이 없어 양도 불가, 반출하면 `RELEASED`로 1회 사용, PDF 해시 기록                                                       | 위조·재사용 방지. 게이트는 계정만 조회하면 됨                    |
| **규칙을 코드로**            | 한도 계산, 자동승인 규칙(선사·항목·건당 상한), 예약 120%, 일할 이자                                                                      | 화주·선사·여신기관이 같은 규칙과 상태를 봄                       |
| **관리자 키로 돈을 못 옮김** | 자금을 옮기는 instruction은 정해진 조건(등록 선사 지급, 수수료, 상환, 공급자 인출)뿐                                                     | "우리는 돈을 맡지 않는다"를 코드로 보장                          |
| **두 가지 지급 방식**        | `RECORD`: 여신기관이 체인 밖에서 지급하고 서명으로 확인 (0~2단계) · `TRANSFER`: 유동성 풀에서 선사로 원화 스테이블코인 실제 이체 (3단계) | 현행법에서 시작해 법이 바뀌는 만큼 온체인으로 넓힘               |

프로그램 ID (devnet · localnet 공통): `DABmZLwFz58vxPSruSj1DDLjuMJzTPMbFCkWcgiD2bRC` · [devnet Explorer](https://explorer.solana.com/address/DABmZLwFz58vxPSruSj1DDLjuMJzTPMbFCkWcgiD2bRC?cluster=devnet)

## 구조

```mermaid
flowchart LR
  subgraph 화면[web]
    S[화주 앱] ; C[선사 콘솔] ; G[터미널 게이트] ; D[기사 D/O]
  end
  subgraph 체인[Solana · ddpass 프로그램]
    P[한도·담보 · 청구·자동승인 · 입항 지급·D/O · 확정·상환 · 유동성 풀]
  end
  CS[선사 시스템<br/>적하목록·요율표] -- 자동 청구 서명 --> P
  OR[입항 오라클<br/>PORT-MIS] -- 입항 서명 --> P
  L[여신기관<br/>한도 승인·지급 실행] -- 서명 --> P
  LP[유동성 공급자<br/>3단계] -- 예치 --> P
  S & C & G -- 서명 tx --> P
  P -- 계정 조회 --> 화면
```

instruction 20개 (자세한 내용은 [program](https://github.com/BusanSolanaHackathon2026/program) 저장소)

| 구분      | instruction                                                             |
| --------- | ----------------------------------------------------------------------- |
| 설정      | `init_config`, `set_params`, `register_carrier`, `init_shipper`         |
| 한도      | `attest_collateral`(여신기관 승인 한도), `lock_stable`, `unlock_stable` |
| 청구      | `set_auto_rule`, `issue_invoice`, `approve_invoice`, `reject_invoice`   |
| 입항·반출 | `attest_arrival`, `pay_and_issue_do`, `mark_released`                   |
| 정산      | `finalize_invoice`, `add_charge`, `repay`, `mark_overdue`               |
| 유동성 풀 | `deposit_liquidity`, `withdraw_liquidity`                               |

## 데모

- 영상: _링크 기입_ · 배포 주소: _링크 기입_
- 체인: Solana **devnet**. 모든 액션이 실제 instruction으로 나가고, `/demo` 로그의 tx를 누르면 Explorer가 열립니다.

### 직접 눌러 보기 (약 3분)

1. `/demo` → **장면으로 이동**에서 **0 처음**을 누릅니다. 여신기관 한도 6,000만 원만 승인된 상태에서 시작합니다.
2. **2 청구 직후**를 누릅니다. 선사 시스템이 예상 청구서를 자동 발행하고, 화주 자동승인 규칙을 통과해 한도에서 607,200원이 예약됩니다.
3. **PORT-MIS · 입항 오라클** 카드에서 **입항 이벤트**를 누릅니다. 선사 지급과 D/O 발급이 트랜잭션 한 건으로 처리됩니다.
4. `/gate`의 반출 대기 목록에서 D/O를 고르거나 **QR 스캔**을 누릅니다. 컨테이너를 모두 확인하고 **반출 처리**를 누르면 D/O가 "사용됨"으로 바뀌어 다시 쓸 수 없습니다.
5. `/demo`에서 **6 만기일**로 이동한 뒤 `/shipper/repay`에서 **…원 상환하기**를 누릅니다. 한도가 복원됩니다.

- 3단계 유동성 풀은 `/demo` "Solana 연결"에서 **3단계 · 실제 이체**로 바꾼 뒤 1~3을 다시 하면 됩니다. 풀에서 선사로 원화 스테이블코인이 실제로 이체되고, 상환 이자는 풀(공급자 몫)로 들어갑니다.
- devnet에서 단계마다 2~3초, 장면 0 준비에 약 15초 걸립니다.
- 같은 서버 상태를 모두가 함께 씁니다. 여러 사람이 동시에 장면을 바꾸면 상태가 섞일 수 있습니다.

### Explorer에서 서명자 확인

화면에서는 데모 서버가 역할 키로 대신 서명합니다(아래 "데모의 한계"). Explorer tx의 서명자 주소를 아래 표와 맞춰 보면 누가 서명했는지 알 수 있습니다.

| 역할 | devnet 주소 | 서명하는 instruction |
| --- | --- | --- |
| 관리자 (수수료 지불·설정) | `DHAhVoE2oceUGYEWiQwLrncGMH9wf7fr5zRb6HcDmGaQ` | `init_config`, `set_params`, 모든 tx의 수수료 |
| 입항 오라클 | `2GhrAFQ1GMp6At5aFMtxfCQMPCuATPkvPGae2Ccwf3Qs` | `attest_arrival`, 3단계 `pay_and_issue_do` |
| 여신기관 (지급 확인) | `9BbJjP8yhDXnj3s6BZy6C1bqoJ95V1fhyoDFLo5KrsmM` | 0~2단계 `pay_and_issue_do` |
| 여신기관 (한도 승인) | `8YswD5vYECExDyiAHNCz7RTahLang5gKWRJTidYzdnga` | `attest_collateral` |
| 터미널 게이트 | `2USQVgmMoy7Cdg5Mr14txmf84SCyEwn77HLaBPdcfaa8` | `mark_released` |
| 수수료 지갑 | `DnUx197NZNXVL7PrrH5Rjb67vFxxN1wNkREgehjVh2nk` | (받기만 함) |

선사(선사 시스템 키)와 화주 키는 장면 0을 누를 때마다 새로 만들어집니다.

## 실행

Node 24 (루트 `.nvmrc`). 로컬 체인 모드는 Solana CLI 2.1 · Anchor 0.30.1이 필요합니다. devnet 배포용 빌드는 [program README](https://github.com/BusanSolanaHackathon2026/program)를 보세요.

```bash
npm install
npm run dev            # http://localhost:3000 · mock 원장 (서버 메모리, 체인 없이 동작)
```

### 체인 모드

두 저장소를 **같은 폴더에 나란히** 받습니다. web 서버는 `../program/keys`의 역할 키를, 프로그램 테스트는 `../web`의 코드를 씁니다.

```
parent/
  web/
  program/
```

```bash
# 터미널 1: 로컬 검증기 + 프로그램 (매번 깨끗한 원장)
cd program && anchor build && ./scripts/localnet.sh
# (선택) 프로그램 흐름 테스트. 처음 실행 때 program/keys/ 역할 키 생성
node program/tests/flow.ts
# 터미널 2: 웹을 체인에 연결
cd web && npm run dev:chain
```

- `/demo`에서 **장면 0(처음)** 을 누르면 이번 실행용 선사·화주 계정을 새로 만듭니다. 이후 모든 액션이 실제 instruction으로 나가고, 로그의 tx를 누르면 Explorer가 열립니다.
- `/demo` "Solana 연결"에서 `RECORD`(0~2단계) ↔ `TRANSFER`(3단계, 유동성 풀에서 실제 이체)를 전환합니다.
- 체인 원장은 되돌릴 수 없어서, 장면 0마다 선사·화주 키를 새로 만들고 체인에 올리는 선박 이름에 실행 태그를 붙입니다(`HAEUN PIONEER#k3`). 그래서 매번 입항 기록이 새로 생깁니다.

### devnet에 연결

`web/.env.local`(git에 올라가지 않음)에 RPC 주소를 넣고 `npm run dev:chain`으로 띄웁니다. 쓸 수 있는 환경변수는 [.env.example](.env.example)에 있습니다.

```bash
DDPASS_RPC=https://devnet.helius-rpc.com/?api-key=...   # 주소에 "devnet"이 있어야 devnet으로 인식
```

- 공용 RPC(`https://api.devnet.solana.com`)는 요청 수 제한(429)에 금방 걸립니다. Helius 같은 전용 devnet RPC를 쓰세요.
- 역할 키는 `../program/keys`(또는 `DDPASS_KEYS_DIR`, `DDPASS_KEYS_JSON`). 관리자 키에 devnet SOL이 있어야 하고, 첫 실행 때 다른 역할 키에 0.2 SOL씩, 장면 0마다 선사·화주 키에 0.08 SOL씩 보냅니다.
- 프로그램 IDL이 바뀌면 `program/target/idl/ddpass.json`을 `src/lib/chain/idl/`로 복사합니다.

### 화면

| 경로       | 화면                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------- |
| `/`        | 서비스 소개                                                                                  |
| `/shipper` | 화주: 대시보드, 화물·B/L 타임라인·D/O, 한도, 자동승인 규칙, 상환                             |
| `/carrier` | 선사: 입항 예정 B/L, 청구서·최종 확정·추가 청구, 거래 화주, 설정                             |
| `/gate`    | 터미널 게이트: QR 스캔, 컨테이너 대조, 반출 (휴대폰 우선)                                    |
| `/do/[id]` | 트럭 기사용 D/O (로그인 없이 링크로, 반출되면 "사용됨")                                      |
| `/demo`    | 데모 컨트롤: 장면 점프, 시계, 외부 이벤트(선사 시스템·입항·여신기관·터미널), 돈의 흐름, 로그 |

휴대폰 카메라 QR 스캔은 HTTPS에서만 켜집니다. 같은 와이파이에서 `npx next dev --experimental-https`로 띄우거나 배포 주소를 쓰세요. HTTP에서는 "QR 사진 찍어서 읽기"로 바뀝니다.

### 코드 구조

```
src/lib/domain/   프로그램 규칙의 TS 사본. instruction 하나 = engine.apply()의 case 하나 (프로그램 테스트의 기대값)
src/lib/chain/    프로그램 클라이언트(ddpass.ts)와 IDL
src/lib/server/   원장: mock(서버 메모리) 또는 체인(엔진으로 검증 → 바뀐 부분을 instruction으로 전송)
src/app/api/      GET /api/state (인덱서 역할), POST /api/actions (트랜잭션 전송 역할)
```

## 로드맵

| 단계          | 내용                                                                                        | 출발 조건                    |
| ------------- | ------------------------------------------------------------------------------------------- | ---------------------------- |
| 0 · 지금      | 여신기관의 기존 한도대출에 연결. 체인은 규칙·D/O·상태 공유                                  | 여신기관 제휴 (현행법)       |
| 1 · 확장      | 여신기관과 물류비 전용 한도상품. 상환·용도 이력 온체인이 금리 인하 근거                     | 0단계 운영 데이터            |
| 2 · 법제화 후 | 원화 스테이블코인 락업분만큼 한도 추가 (인정비율·락업 권한은 금융기관)                      | 디지털자산기본법             |
| 3 · 이후      | D&D Pass 유동성 풀: 공급자 자금으로 대출 실행·지급을 한 트랜잭션에. 자금과 이자는 공급자 몫 | 온체인 결제 허용 · 규제 자문 |

## 데모의 한계

- 기관 역할 키(여신기관, 입항 오라클, 선사 시스템, 게이트)는 데모 서버가 대신 들고 서명합니다. 운영에서는 각 기관 안으로 옮깁니다.
- 지갑 연결 없이 데모 계정으로 들어가고, 화주·선사 서명도 서버가 대신합니다. 운영에서는 화주·선사는 지갑으로, 기관은 각자 시스템 키로 서명하고, 수수료는 서비스가 대신 냅니다. 입항 순간에는 화주 서명이 필요 없습니다(미리 서명한 자동승인 규칙으로 처리).
- 원화 스테이블코인은 아직 발행된 것이 없어 데모용 SPL 토큰(1코인 = 1원)을 씁니다.
- 프로그램 업그레이드 권한과 설정 관리자 키는 팀이 가지고 있습니다. 운영 시 기관 멀티시그로 옮기거나 업그레이드를 막습니다.
- 규제 해석(여신, 스테이블코인 락업 효력, 유동성 풀 구조)은 법률 검토 전 가정입니다.

---

## English summary

**D&D Pass** removes Demurrage & Detention for importers at Busan port. When a vessel arrives, a single Solana transaction pays the carrier's port charges and issues the Delivery Order (D/O) to the shipper — atomically, so the carrier is paid the moment cargo is released.

- **Credit line**: a licensed lender reviews the shipper's credit and collateral and sets a revolving credit line. D&D Pass never holds funds or collateral and never guarantees payment.
- **Before arrival**: the carrier's system auto-issues an estimated invoice from its manifest and tariff; the shipper's auto-approval rules approve it and reserve 120% of the amount from the credit line.
- **On arrival**: an arrival oracle signs, and `attest_arrival` + `pay_and_issue_do` run in one transaction: payment to the carrier, platform fee, loan creation and D/O issuance. If any part fails, nothing happens.
- **D/O as a PDA**: non-transferable and single-use (marked `RELEASED` at the gate), with the PDF hash on-chain.
- **Two settlement modes**: `RECORD` (the lender pays off-chain and signs a confirmation — works under current law) and `TRANSFER` (a D&D Pass liquidity pool pays the carrier in a KRW stablecoin on-chain; funds and interest belong to liquidity providers).
- **Roadmap**: (0) connect to lenders' existing credit lines → (1) co-launch a logistics-only credit product using on-chain repayment data → (2) add KRW-stablecoin lockups once legislated → (3) protocol liquidity pool.

Stack: Anchor 0.30.1 program (20 instructions), deployed on Solana devnet · Next.js 16 web app with a TypeScript mirror of the program rules used as the test oracle. Run `npm run dev` for the in-memory demo, or `npm run dev:chain` against a local validator or devnet (set `DDPASS_RPC` in `.env.local`). In the demo, the server signs with role keys; the README lists each role's devnet address so signers can be checked on Explorer.

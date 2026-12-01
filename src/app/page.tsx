import Link from "next/link";
import { LENDER, SERVICE } from "@/lib/labels";

// 플랫폼 랜딩. 역할별 업무 화면은 /login → /shipper, /carrier, /gate
export default function Landing() {
  return (
    <>
      <header className="lnav">
        <Link href="/" className="logo">
          <s />
          {SERVICE}
        </Link>
        <nav className="links" aria-label="소개">
          <a href="#how">작동 방식</a>
          <a href="#who">이용 대상</a>
          <a href="#trust">안전 구조</a>
          <a href="#contact">도입 문의</a>
        </nav>
        <div className="right">
          <Link href="/login" className="btn ghost-dark">
            로그인
          </Link>
          <Link href="/login?role=shipper" className="btn on-dark">
            시작하기
          </Link>
        </div>
      </header>

      <section className="lhero">
        <div style={{ position: "relative", zIndex: 1 }}>
          <span className="eyebrow">부산항 수입 부대비용 자동화 · Solana</span>
          <h1>
            배가 들어오는 순간,
            <br />
            <em>D/O가 나옵니다</em>
          </h1>
          <p className="lead">
            담보를 한 번 걸어 두면 입항과 동시에 부대비용 지급과 D/O 발급이 한 번에 끝납니다. 송금 실수도, 포워더 대납도,
            선사 미수금도 없습니다.
          </p>
          <div className="ctas">
            <Link href="/login?role=shipper" className="btn on-dark">
              화주로 시작하기
            </Link>
            <a href="#contact" className="btn ghost-dark">
              선사·터미널 제휴 문의
            </a>
          </div>
        </div>
        <div className="hcard" aria-label="입항 순간 예시">
          <div className="top">
            <div>
              <div className="mono" style={{ fontWeight: 600 }}>
                HNLU2611E0042
              </div>
              <div className="muted small">HAEUN PIONEER 2611E · 부산신항</div>
            </div>
            <span className="badge b-chain">D/O 발급</span>
          </div>
          <div className="ev">
            <span className="t">11/28</span>
            <span>청구서 접수 · 자동 승인</span>
            <span className="num muted">506,000</span>
          </div>
          <div className="ev hot">
            <span className="t">06:12</span>
            <span>
              <b>입항 확인</b>
            </span>
            <span className="badge b-acc">오라클</span>
          </div>
          <div className="ev hot">
            <span className="t">06:12</span>
            <span>
              <b>선사 지급 + D/O 발급</b>
            </span>
            <span className="badge b-acc">1 tx</span>
          </div>
          <div className="ev">
            <span className="t">09:40</span>
            <span>게이트 반출</span>
            <span className="badge b-ok">완료</span>
          </div>
          <div className="tx">
            <b>●</b> 지급과 D/O 발급은 한 트랜잭션이라 둘 중 하나만 일어나는 일이 없습니다
          </div>
        </div>
      </section>

      <section className="lsec">
        <div className="sh">
          <span className="k">문제</span>
          <h2>화물은 도착했는데, 서류와 송금이 늦습니다</h2>
          <p>수입 화물을 찾으려면 부대비용을 내고 D/O(화물인도지시서)를 받아야 합니다. 지금은 이 과정을 사람이 서류와 송금으로 처리합니다.</p>
        </div>
        <div className="cards3">
          <div className="lcard">
            <span className="who r-carrier" style={{ alignSelf: "flex-start" }}>선사</span>
            <h3>받지 못하는 돈</h3>
            <p>화주가 파산하면 부대비용을 받지 못하고 화물은 부두에 방치됩니다. 대기업과의 월말 정산은 현금 흐름을 늦춥니다.</p>
          </div>
          <div className="lcard">
            <span className="who r-shipper" style={{ alignSelf: "flex-start" }}>화주 · 포워더</span>
            <h3>대납과 송금 실수</h3>
            <p>포워더가 먼저 내주고 나중에 받거나, 담당자가 송금하다 실수해 화물이 늦게 나옵니다. 결재가 밀리면 그만큼 늦어집니다.</p>
          </div>
          <div className="lcard">
            <span className="who r-gate" style={{ alignSelf: "flex-start" }}>현장</span>
            <h3>늦어지는 반출</h3>
            <p>D/O가 늦으면 보관료와 디머리지가 매일 쌓입니다. 종이 D/O는 위조와 중복 반출 확인도 사람이 합니다.</p>
          </div>
        </div>
      </section>

      <section className="lsec alt" id="how">
        <div className="sh">
          <span className="k">작동 방식</span>
          <h2>처음 한 번 설정하면, 그다음은 자동입니다</h2>
          <p>카드 한도처럼 담보로 신용한도를 만들어 두고, 화주가 정한 규칙을 통과한 청구서는 입항하는 순간 자동으로 처리됩니다.</p>
        </div>
        <div className="cards4">
          <div className="lcard">
            <span className="n">1</span>
            <h3>담보로 한도 만들기</h3>
            <p>수익증권, 스테이블코인 등 담보를 인정비율로 환산해 하나의 신용한도로 합칩니다. 처음 한 번만 합니다.</p>
          </div>
          <div className="lcard">
            <span className="n">2</span>
            <h3>자동승인 규칙</h3>
            <p>거래 선사, 허용 항목, 건당 상한을 정해 두면 기준 안의 청구서는 결재 없이 바로 승인되고 한도가 예약됩니다.</p>
          </div>
          <div className="lcard hot">
            <span className="n">3</span>
            <h3>입항 = 지급 + D/O</h3>
            <p>입항이 확인되는 순간 제휴 {LENDER}이 선사에 지급하고, 같은 트랜잭션에서 D/O가 화주에게 발급됩니다.</p>
          </div>
          <div className="lcard">
            <span className="n">4</span>
            <h3>반출과 상환</h3>
            <p>게이트는 체인에서 D/O를 확인해 반출합니다. 화주는 만기에 원금과 이자를 갚고, 한도는 그대로 돌아옵니다.</p>
          </div>
        </div>
      </section>

      <section className="lsec" id="who">
        <div className="sh">
          <span className="k">이용 대상</span>
          <h2>화주, 선사, 터미널이 같은 기록을 봅니다</h2>
          <p>중소 화주는 운전자금 부담 없이, 대기업은 결재와 정산 업무 없이. 각자 자기 화면에서 필요한 일만 합니다.</p>
        </div>
        <div className="cards3">
          <div className="lcard role r-shipper">
            <span className="who r-shipper" style={{ alignSelf: "flex-start" }}>화주</span>
            <h3>현금을 묶지 않고 화물을 찾습니다</h3>
            <ul>
              <li>담보는 그대로, 이자·배당도 그대로</li>
              <li>기준 안의 청구서는 자동 승인</li>
              <li>입항하는 순간 D/O 자동 수령</li>
              <li>후불 기간 이자만 내고 상환하면 한도 복원</li>
            </ul>
            <Link href="/login?role=shipper" className="go">
              화주 페이지 →
            </Link>
          </div>
          <div className="lcard role r-carrier">
            <span className="who r-carrier" style={{ alignSelf: "flex-start" }}>선사</span>
            <h3>입항 당일 수금, 미수금 0</h3>
            <ul>
              <li>입항 전 요율표로 예상 청구 자동 발행</li>
              <li>돈이 들어온 건만 D/O 자동 발급</li>
              <li>직접 할 일은 반출 후 최종 금액 확정뿐</li>
              <li>D/O 수작업 발급 업무 제거</li>
            </ul>
            <Link href="/login?role=carrier" className="go">
              선사 페이지 →
            </Link>
          </div>
          <div className="lcard role r-gate">
            <span className="who r-gate" style={{ alignSelf: "flex-start" }}>터미널 게이트</span>
            <h3>위조·중복 반출 없이 바로 확인</h3>
            <ul>
              <li>QR 하나로 D/O 진위와 지급 여부 확인</li>
              <li>반출 처리는 체인에 기록</li>
              <li>같은 D/O로 두 번 반출 불가</li>
            </ul>
            <Link href="/login?role=gate" className="go">
              게이트 페이지 →
            </Link>
          </div>
        </div>
      </section>

      <section className="lsec alt" id="trust">
        <div className="trust">
          <div className="sh">
            <span className="k">안전 구조</span>
            <h2>{SERVICE}은 돈도 담보도 들고 있지 않습니다</h2>
            <p>
              담보는 각 기관이 보관하고, 대출과 지급은 제휴 {LENDER}이 합니다. {SERVICE}은 규칙이 지켜지도록 연결하고, 모든 과정을
              솔라나에 기록합니다.
            </p>
          </div>
          <div className="tbl">
            <table className="wt">
              <thead>
                <tr>
                  <th>무엇</th>
                  <th>누가 맡나</th>
                  <th>{SERVICE}의 역할</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>수익증권 담보</td>
                  <td>증권사 계좌 (질권)</td>
                  <td>증권사 증명을 한도에 반영</td>
                </tr>
                <tr>
                  <td>스테이블코인 담보</td>
                  <td>프로그램 락업 계정</td>
                  <td>옮길 수 있는 키 없음</td>
                </tr>
                <tr>
                  <td>대출 · 지급</td>
                  <td>제휴 {LENDER}</td>
                  <td>규칙 통과 건만 지급되도록 연결</td>
                </tr>
                <tr>
                  <td>D/O</td>
                  <td>선사 발급 · 화주 보유</td>
                  <td>지급과 같은 트랜잭션에서 발급</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="lsec" id="contact">
        <div className="lcta">
          <div>
            <h2>부산항 수입 건부터 시작합니다</h2>
            <p>서렌더 B/L, 해상화물운송장, 전자 B/L 화물이 대상입니다. 선사·터미널·금융기관 제휴를 기다립니다.</p>
          </div>
          <div className="row">
            <Link href="/login?role=shipper" className="btn on-dark lg">
              화주로 시작하기
            </Link>
            <a href="mailto:contact@example.com" className="btn ghost-dark lg">
              제휴 문의
            </a>
          </div>
        </div>
      </section>

      <footer className="lfoot">
        <span>© 2026 {SERVICE} · 부산 솔라나 해커톤</span>
        <span>
          Solana devnet ·{" "}
          <Link href="/demo" style={{ textDecoration: "underline" }}>
            데모 컨트롤
          </Link>
        </span>
      </footer>
    </>
  );
}

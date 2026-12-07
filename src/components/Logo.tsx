// D&D Pass 로고 마크 (발표 덱 표지의 쉐브론). 위 = 앰버, 아래 = 네이비 + 앰버 테두리.
export function LogoMark() {
  return (
    <svg viewBox="-4 -4 288 340" aria-hidden>
      <polygon points="0,0 100,0 280,166 180,166" fill="#FFC560" />
      <polygon points="180,166 280,166 100,332 0,332" fill="#0E1B2B" stroke="#FFC560" strokeWidth="14" strokeLinejoin="round" />
    </svg>
  );
}

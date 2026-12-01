// D/O QR에 담는 값 = 기사용 D/O 페이지 링크. 게이트 스캐너는 링크든 번호든 D/O 번호만 뽑아 쓴다.
export function doUrl(id: string) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/do/${id}`;
}

export function parseDoId(text: string): string | null {
  const m = text.toUpperCase().match(/DO-\d{4}-\d{5}/);
  return m ? m[0] : null;
}

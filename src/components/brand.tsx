// 동대문 모티프: 흥인지문 실루엣(이중 지붕 + 홍예문)과 청계천 물결

export function GateMark({ className = "h-8 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} fill="currentColor" aria-hidden="true">
      {/* 위층 지붕: 끝이 살짝 들린 처마 */}
      <path d="M8 15 Q14 14 17 9 H47 Q50 14 56 15 Q50 16.5 46 16 H18 Q14 16.5 8 15Z" />
      <rect x="21" y="16" width="22" height="5" rx="0.8" opacity=".85" />
      {/* 아래층 지붕 */}
      <path d="M2 25 Q9 24 12 19 H52 Q55 24 62 25 Q55 26.5 50 26 H14 Q9 26.5 2 25Z" />
      <rect x="15" y="26" width="34" height="4" rx="0.8" opacity=".85" />
      {/* 석축과 홍예문(아치) */}
      <path d="M7 31 H57 V46 H7Z M26 46 V39 A6 6 0 0 1 38 39 V46Z" fillRule="evenodd" />
    </svg>
  );
}

/** 청계천 물결 띠. 배경 장식용 */
export function WaveBand({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 60" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path d="M0 30 Q50 10 100 30 T200 30 T300 30 T400 30 T500 30 T600 30" fill="none" stroke="currentColor" strokeWidth="3" opacity=".35" />
      <path d="M0 44 Q50 24 100 44 T200 44 T300 44 T400 44 T500 44 T600 44" fill="none" stroke="currentColor" strokeWidth="2" opacity=".2" />
    </svg>
  );
}

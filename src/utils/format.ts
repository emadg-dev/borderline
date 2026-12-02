export function formatPopulationMillions(millions: number): string {
  if (millions >= 1000) {
    return `${(millions / 1000).toFixed(2)}B`;
  }
  if (millions >= 10) {
    return `${millions.toFixed(1)}M`;
  }
  if (millions >= 1) {
    return `${millions.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}M`;
  }
  const thousands = Math.round(millions * 1000);
  if (thousands >= 1) {
    return `${thousands}K`;
  }
  return `${Math.round(millions * 1_000_000)}`;
}

export function isTapGesture(
  dx: number,
  dy: number,
  elapsedMs: number
): boolean {
  const distance = Math.hypot(dx, dy);
  return distance < 10 && elapsedMs < 250;
}

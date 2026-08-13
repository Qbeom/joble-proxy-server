/**
 * 접근 제어용 IP 매칭 유틸.
 *
 * joble-proxy-iwinv 컨트롤 서버와 붙일 때 노드 에이전트가 같은 호스트의
 * 루프백에서 API/프록시 포트로 접근하므로, 정확 일치만 지원하던 기존 로직에
 * CIDR 과 루프백 허용을 추가했다.
 */

export function normalizeIp(raw: string | undefined | null): string {
  if (!raw) return '';
  let ip = raw.trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip === '::1') ip = '127.0.0.1';
  return ip;
}

export function isLoopback(ip: string): boolean {
  const n = normalizeIp(ip);
  return n === '127.0.0.1' || n.startsWith('127.');
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let out = 0;
  for (const part of parts) {
    const v = Number(part);
    if (!Number.isInteger(v) || v < 0 || v > 255) return null;
    out = (out << 8) | v;
  }
  return out >>> 0;
}

/** `1.2.3.4`, `1.2.3.0/24`, `*` 를 지원한다. */
export function ipMatches(ip: string, rule: string): boolean {
  const target = normalizeIp(ip);
  const pattern = rule.trim();
  if (!pattern) return false;
  if (pattern === '*' || pattern === '0.0.0.0/0') return true;
  if (!pattern.includes('/')) return target === normalizeIp(pattern);

  const [base, bitsRaw] = pattern.split('/');
  const bits = Number(bitsRaw);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const a = ipv4ToInt(target);
  const b = ipv4ToInt(base);
  if (a === null || b === null) return false;
  if (bits === 0) return true;
  const mask = (0xffffffff << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}

export function isIpAllowed(rawIp: string | undefined | null, rules: string[], allowLoopback: boolean): boolean {
  const ip = normalizeIp(rawIp);
  if (!ip) return false;
  if (allowLoopback && isLoopback(ip)) return true;
  return rules.some((rule) => ipMatches(ip, rule));
}

const OTP_KEYWORDS = [
  "otp",
  "verification code",
  "security code",
  "verify",
  "confirmation code",
  "mã xác minh",
  "mã xác nhận",
  "mã bảo mật",
];

const OTP_PATTERN = /(?<!\d)\d{4,8}(?!\d)/g;

function isLikelyYear(value: string) {
  if (value.length !== 4) return false;

  const number = Number(value);
  return number >= 1900 && number <= 2099;
}

function keywordDistance(source: string, start: number, end: number) {
  const contextStart = Math.max(0, start - 80);
  const contextEnd = Math.min(source.length, end + 80);
  const context = source.slice(contextStart, contextEnd).toLocaleLowerCase();

  return OTP_KEYWORDS.some((keyword) => context.includes(keyword));
}

export function extractOtpCode(subject: string, body: string) {
  const sources = [body, subject].filter(Boolean);
  const candidates = new Map<string, number>();

  sources.forEach((source, sourceIndex) => {
    for (const match of source.matchAll(OTP_PATTERN)) {
      const code = match[0];
      if (isLikelyYear(code)) continue;

      const start = match.index;
      const end = start + code.length;
      let score = code.length === 6 ? 2 : 0;

      if (keywordDistance(source, start, end)) score += 4;
      if (sourceIndex === 1) score += 1;

      candidates.set(code, Math.max(candidates.get(code) ?? 0, score));
    }
  });

  const best = [...candidates.entries()].sort((left, right) => right[1] - left[1])[0];

  return best && best[1] >= 2 ? best[0] : null;
}

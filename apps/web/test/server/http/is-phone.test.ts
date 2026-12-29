import { describe, expect, it } from 'vitest';
import { isPhone } from '@/server/http/is-phone';

const agent = (ua: string, hint?: string) => new Headers({ 'user-agent': ua, ...(hint !== undefined && { 'sec-ch-ua-mobile': hint }) });

describe('isPhone', () => {
  it('trusts the hint of the browser and, without it, the name of the device', () => {
    expect(isPhone(agent('x', '?1'))).toBe(true);
    expect(isPhone(agent('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148 Safari/604.1'))).toBe(true);
    expect(isPhone(agent('Mozilla/5.0 (Android 16; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'))).toBe(true);
  });
  it('computers, tablets and the unknown may be wide', () => {
    expect(isPhone(agent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15'))).toBe(false);
    expect(isPhone(agent('Mozilla/5.0 (Linux; Android 16; SM-X910) Chrome/140 Safari/537.36', '?0'))).toBe(false);
    expect(isPhone(new Headers())).toBe(false);
  });
});

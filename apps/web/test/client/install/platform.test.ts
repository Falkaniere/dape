import { describe, expect, it } from 'vitest';
import { detectInstallPlatform, isInstalled } from '@/client/install/platform';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0';

describe('detectInstallPlatform', () => {
  it.each([
    ['iPhone Safari', IPHONE, 5, 'ios'],
    ['iPad that identifies itself as a Mac', IPAD_AS_MAC, 5, 'ios'],
    ['Android Chrome', ANDROID, 5, 'android'],
    ['a real Mac', IPAD_AS_MAC, 0, null],
    ['Windows, even with a touch screen', WINDOWS, 10, null],
    ['a browser embedded in another iOS app, which cannot install', INSTAGRAM, 5, null],
    ['the Google app, which embeds a browser with a Safari token', IPHONE.replace('Version/26.0', 'GSA/400.0'), 5, null],
  ])('%s', (_name, userAgent, maxTouchPoints, expected) => {
    expect(detectInstallPlatform({ userAgent, maxTouchPoints })).toBe(expected);
  });
});

describe('isInstalled', () => {
  const windowWith = (matches: boolean, standalone?: boolean) => ({ matchMedia: () => ({ matches }), navigator: { standalone } }) as unknown as Window;
  it('recognizes the standalone display mode and the iOS flag', () => {
    expect(isInstalled(windowWith(true))).toBe(true);
    expect(isInstalled(windowWith(false, true))).toBe(true);
    expect(isInstalled(windowWith(false))).toBe(false);
  });
});

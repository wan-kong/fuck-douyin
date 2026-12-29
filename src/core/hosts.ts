const FEED_HOSTS = ['douyin.com', 'www.douyin.com'];
const LIVE_HOST = 'live.douyin.com';

export const matches = [...FEED_HOSTS, LIVE_HOST].map((host) => `https://${host}/*`);

export function isLiveHost(hostname: string): boolean {
  return hostname === LIVE_HOST;
}

export function isFeedHost(hostname: string): boolean {
  return FEED_HOSTS.includes(hostname);
}

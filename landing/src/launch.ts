// One shared deadline for every visitor; never restart the timer on page load.
export const LAUNCH_AT = '2026-10-14T18:00:00+05:30';
const launchTimestamp = Date.parse(LAUNCH_AT);

export function getCountdown(now: number) {
  const total = Math.max(0, Math.ceil((launchTimestamp - now) / 1000));
  return {
    total,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

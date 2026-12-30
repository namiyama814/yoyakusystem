export const slot = 1800000,
  day = slot * 48;
export function midnight(now: number) {
  return Math.floor((now + 18 * slot) / day) * day - 18 * slot;
}
export function valid(start: number, duration: number, now: number) {
  return (
    Number.isSafeInteger(start) &&
    start % slot === 0 &&
    start >= now &&
    start < midnight(now) + 8 * day &&
    [30, 60].includes(duration)
  );
}

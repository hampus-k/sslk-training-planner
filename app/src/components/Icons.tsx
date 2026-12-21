type P = { size?: number };
const s = (size = 20) => ({ width: size, height: size, 'aria-hidden': true as const, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const IconCalendar = ({ size }: P) => (
  <svg viewBox="0 0 22 22" {...s(size)}><rect x="3" y="4.5" width="16" height="14" rx="2" /><path d="M3 9h16M7.5 2.5v4M14.5 2.5v4" /></svg>
);
export const IconVideo = ({ size }: P) => (
  <svg viewBox="0 0 22 22" {...s(size)}><rect x="2.5" y="5" width="17" height="12" rx="2.5" /><path d="M9.5 8.5l4 2.5-4 2.5z" fill="currentColor" /></svg>
);
export const IconCoach = ({ size }: P) => (
  <svg viewBox="0 0 22 22" {...s(size)}><circle cx="11" cy="8" r="3.5" /><path d="M4 19c1-3.5 3.8-5 7-5s6 1.5 7 5" /></svg>
);
export const IconClock = ({ size = 16 }: P) => (
  <svg viewBox="0 0 16 16" {...s(size)}><circle cx="8" cy="8" r="6.5" /><path d="M8 4.5V8l2.5 1.5" /></svg>
);
export const IconMountain = ({ size = 16 }: P) => (
  <svg viewBox="0 0 16 16" {...s(size)}><path d="M2 13l4.5-8 3 5 1.5-2.5L14 13z" /></svg>
);
export const IconPlus = ({ size = 18 }: P) => (
  <svg viewBox="0 0 18 18" {...s(size)}><path d="M9 3v12M3 9h12" /></svg>
);
export const IconClose = ({ size = 18 }: P) => (
  <svg viewBox="0 0 18 18" {...s(size)}><path d="M4 4l10 10M14 4L4 14" /></svg>
);
export const IconUp = ({ size = 18 }: P) => (
  <svg viewBox="0 0 18 18" {...s(size)}><path d="M4 11l5-5 5 5" /></svg>
);
export const IconDown = ({ size = 18 }: P) => (
  <svg viewBox="0 0 18 18" {...s(size)}><path d="M4 7l5 5 5-5" /></svg>
);
export const IconBack = ({ size = 22 }: P) => (
  <svg viewBox="0 0 22 22" {...s(size)}><path d="M14 4l-7 7 7 7" /></svg>
);
export const IconSearch = ({ size = 18 }: P) => (
  <svg viewBox="0 0 18 18" {...s(size)}><circle cx="8" cy="8" r="5.5" /><path d="M12 12l4 4" /></svg>
);

export function Logo() {
  return <img className="logo" src="/logo.png" alt="" width={40} height={40} />;
}
export const IconFilm = ({ size }: P) => (
  <svg viewBox="0 0 22 22" {...s(size)}><rect x="3" y="3.5" width="16" height="15" rx="2" /><path d="M7 3.5v15M15 3.5v15M3 8h4M3 14h4M15 8h4M15 14h4" /></svg>
);
export const IconHistory = ({ size = 22 }: P) => (
  <svg viewBox="0 0 22 22" {...s(size)}><path d="M3.5 11a7.5 7.5 0 1 0 2.2-5.3L3.5 8" /><path d="M3.5 3.5V8H8M11 7v4l2.5 1.5" /></svg>
);

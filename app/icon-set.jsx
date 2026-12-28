// 24px line icons. They sit next to a label or inside a button that has one.
const PATHS = {
  games: 'M6 3h12a2 2 0 0 1 2 2v12h-2v4H6v-4H4V5a2 2 0 0 1 2-2zM8 7h8v6H8zM10 18v2M14 18v2', // a cartridge
  screens: 'M6 2h12a1.5 1.5 0 0 1 1.5 1.5V11h-15V3.5A1.5 1.5 0 0 1 6 2zM4.5 13h15v7.5A1.5 1.5 0 0 1 18 22H6a1.5 1.5 0 0 1-1.5-1.5zM8 5h8v3H8zM8 16h8v3H8z', // an open handheld
  sound: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  muted: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
  tip: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2.2h5c.1-1 .5-1.7 1.1-2.2A6 6 0 0 0 12 3z',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7.5 9.5h9M12 7.5v2M9 16.5c3-1 5.5-3.5 6-7M9.5 11.5c1 2.5 3 4 5.5 5',
  play: 'M8 5l11 7-11 7z',
  up: 'M12 6l7 11H5z', down: 'M12 18L5 7h14z', left: 'M6 12l11-7v14z', right: 'M18 12L7 19V5z',
  plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5',
};
export const Icon = ({ name }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;

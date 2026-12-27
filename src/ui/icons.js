// Small pictures of the things you carry, drawn for the backpack's grid (24 x 24, SVG). Each takes
// the colour the item has (a flower's, a fish's) where it has one.
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
export const ICONS = {
  rod: () => svg('<path d="M4 21 L19 3" stroke="#8a5a34" stroke-width="1.8" stroke-linecap="round"/><path d="M19 3 C22 9 21 14 17 18" stroke="#e9e2d6" stroke-width="0.8" fill="none"/><circle cx="7.5" cy="17" r="2.2" fill="#3b3b3b" stroke="#c9c2b6" stroke-width="0.8"/><circle cx="17" cy="18.5" r="1" fill="#e85a4f"/>'),
  fish: (c = '#7d9a8a') => svg(`<path d="M3 12 C7 6 14 6 18 12 C14 18 7 18 3 12 Z" fill="${c}"/><path d="M17.5 12 L22 7.5 L22 16.5 Z" fill="${c}"/><circle cx="7" cy="11" r="1.1" fill="#1d1d1d"/><path d="M10 9.5 C11.5 11 11.5 13 10 14.5" stroke="rgba(0,0,0,0.25)" stroke-width="0.9" fill="none"/>`),
  flower: (c = '#f3a6c4') => svg(`<path d="M12 13 L12 22" stroke="#4f7a36" stroke-width="1.6"/><path d="M12 18 C9 16 8 17 7.5 18.5 C9 19 10.5 19 12 18" fill="#5e8f3e"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="12" cy="6.2" rx="2.6" ry="3.6" fill="${c}" transform="rotate(${a} 12 9.8)"/>`).join('')}<circle cx="12" cy="9.8" r="1.8" fill="#f2c230"/>`),
};

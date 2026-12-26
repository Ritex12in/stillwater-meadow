// The arrow keys in a grid of cells (the workshop's list, a chest, the backpack): from one cell to the next.

/** What each arrow key means: so far to the right, so far down. */
export const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** The cell that lies next to one (`from`, its number) in a direction, wherever the page has put them; -1 if there is none. */
export function beside(cells, from, dx, dy) {
  const mid = (c) => { const b = c.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, [ax, ay] = mid(cells[from]); let best = -1, bd = 1e9;
  cells.forEach((c, i) => { if (i === from || c.hidden) return; const [x, y] = mid(c), along = (x - ax) * dx + (y - ay) * dy; if (along < 4) return; const d = along + 3 * (Math.abs((x - ax) * dy) + Math.abs((y - ay) * dx)); if (d < bd) { bd = d; best = i; } });
  return best;
}
/** Is a key meant for something that is being typed in? */
export const typing = (e) => e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT');

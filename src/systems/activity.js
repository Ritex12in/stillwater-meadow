// What the player is doing right now. Exactly one activity is current; entering a new one
// remembers the previous so it can be resumed (e.g. naming a pet while petting). Each activity says which others may start on top of it, which is
// what stops lying down and petting, or photo mode and stargazing, from fighting each other.

const RULES = {
  // activity: { from: activities it can start from, locks: whether walking is blocked }
  sit:    { from: ['free'] },
  pet:    { from: ['free'] },
  fish:   { from: ['free', 'sit', 'ride'] }, // (ride: from a boat that lies still)
  lie:    { from: ['free'], locks: true },
  dialog: { from: ['free', 'pet', 'sit', 'fish'], locks: true },
  photo:  { from: ['free', 'sit', 'pet', 'fish', 'lie', 'ride'], locks: true },
  work:   { from: ['free'] }, // felling, digging, picking (features/gather.js): a move key stops it
  aloft:  { from: ['free'] },
  rest:   { from: ['free', 'sit', 'pet', 'fish', 'lie', 'dialog', 'aloft', 'journey', 'work', 'ride'], locks: true }, // hours go by: asleep, in a faint, a day lost (systems/needs.js)
  launch: { from: ['free', 'sit', 'pet'], locks: true }, // in the rocket, on your way (features/launch.js)
  landing: { from: ['free'], locks: true }, // coming down in what is left of the rocket, and out of its hatch (features/landed.js)
  ride:   { from: ['free'] }, // on a machine: skates, a boat, a plane (systems/ride.js)
  journey: { from: ['free'] }, // skating along the paths to a place you can travel to (features/journey.js): a move key stops it // off the ground: jumping, falling, climbing, sliding, gliding (characters/moves.js)
};

const listeners = new Set();
export const activity = {
  current: 'free',
  stack: [],
  is(name) { return this.current === name; },
  /** True if `name` is current or is waiting under another activity (e.g. a rest under photo mode). */
  within(name) { return this.current === name || this.stack.includes(name); },
  get free() { return this.current === 'free'; },
  canEnter(name) { return !!RULES[name] && RULES[name].from.includes(this.current); },
  /** Start an activity on top of the current one. Returns false if it isn't allowed now. */
  enter(name) {
    if (this.current === name) return true;
    if (!this.canEnter(name)) return false;
    this.stack.push(this.current);
    this.current = name;
    listeners.forEach((fn) => fn(name, 'enter'));
    return true;
  },
  /** End an activity. Ending one that isn't on top also ends everything started on top of it. */
  leave(name) {
    if (this.current !== name && !this.stack.includes(name)) return;
    while (this.current !== name) this.current = this.stack.pop() || 'free';
    this.current = this.stack.pop() || 'free';
    listeners.forEach((fn) => fn(name, 'leave'));
  },
  /** True while any activity in the stack blocks walking. */
  locksMovement() { return !!(RULES[this.current] && RULES[this.current].locks); },
  onChange(fn) { listeners.add(fn); },
};

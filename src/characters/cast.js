// Everyone who is sculpted, by name, and how each is made: for the page's helper, which makes them before the page asks (figures.js).
import { makeKid, KIDS } from './kid.js';
import { makeDog, makeCat } from './rigs.js';

// (after the owner's sheets: the first dog is the sheet's puppy, the first cat the sheet's calico)
export const PETS = {
  puppy: { coat: '#f6eee2', patch: '#d98a4a' },
  piebald: { coat: '#f3efe8', patch: '#3a3330', bandana: '#3f8f86', scale: 0.9 },
  golden: { coat: '#e2b46a', patch: '#b9853f', paw: '#f6ead6', bandana: '#4a6fb0', scale: 0.8 },
  calico: { fur: '#fbf6ee', patch: '#e58c3f', eye: '#8a6a2a' },
  grey: { fur: '#8f9298', belly: '#e9e7e2', eye: '#d9c14a', collar: '#3f6fa0' },
  black: { fur: '#2d2a29', belly: '#f1ede6', eye: '#d6c23a', collar: '#c4473a' },
  ginger: { fur: '#e8a35a', belly: '#fbf2e4', patch: '#c9783a', eye: '#6f9a3a' },
};
export const CAST = {};
for (const name of ['boy', 'girl', 'skipper', 'boyWinter', 'girlWinter']) CAST[name] = () => makeKid(KIDS[name]);
for (const name in PETS) CAST[name] = () => (PETS[name].fur ? makeCat : makeDog)(PETS[name]);

// Seeds whose planets pass the check of a new world (core/seedcheck.js), found beforehand: where a world picked by chance fails
// it, one of these is taken, so that one planet at the most is made in vain while somebody waits for the first screen.
// Made by `node tools/planet/check.mjs 1 480` (its last lines) for WORLD_GEN 11; make it again when core/globe.js, planet.js, goods.js or
// seedcheck.js change what passes. (Out of date it does no harm: each is still checked when it is picked, and passed over if it fails.)
// World 1 passes too and is left out: it is the world of saves from before there were others.
export const GOOD_SEEDS = `
  2 6 10 11 15 18 21 24 25 30 33 35 38 39 40 42 44 45 47 54 56 58 59 62 63 64 67 68 70 72 74 78 80 84 85 90 91 96 98 101 102 103 105 109 110 111 118 120
  125 129 131 135 144 145 146 147 150 151 153 155 156 157 159 164 168 169 170 174 176 183 188 194 195 202 204 205 207 208 211 212 215 220 222 225 226 229
  233 234 235 236 237 241 247 249 250 253 255 261 262 265 268 269 273 278 284 286 288 289 290 292 293 298 305 310 322 325 332 333 337 340 343 344 354 355
  357 358 360 364 366 367 371 376 378 379 382 383 385 386 387 390 395 397 398 399 404 405 409 411 412 415 418 419 422 423 426 430 432 437 443 446 449 455
  457 460 461 464 466 467 470 471 478`.trim().split(/\s+/).map(Number);

/** The gentler ones of them (`gentle` in core/seedcheck.js): iron and coal are near home, and the rocket can stand three weeks before the end. Somebody's first world is one of these. */
export const GENTLE_SEEDS = `
  11 15 25 33 39 47 62 68 90 102 103 105 118 120 125 131 135 147 156 159 168 174 195 204 212 215 220 222 233 235 236 241 247 249 253 255 269 273 288 290
  292 298 305 332 340 344 357 358 366 379 383 397 398 409 412 415 430 460 461 466 470 471 478`.trim().split(/\s+/).map(Number);

// Seeds whose planets pass the check of a new world (core/seedcheck.js), found beforehand: where a world picked by chance fails
// it, one of these is taken, so that one planet at the most is made in vain while somebody waits for the first screen.
// Made by `node tools/planet/check.mjs 1 407` (its last line); make it again when core/planet.js, goods.js or seedcheck.js
// change what passes. (Out of date it does no harm: each is still checked when it is picked, and passed over if it fails.)
// World 1 passes too and is left out: it is the world of saves from before there were others. So is 363: it passes, but a player
// followed day by day (tools/planet/pace.mjs) is not done there before day 76.
export const GOOD_SEEDS = `
  4 5 9 10 14 15 16 17 20 21 23 24 27 28 29 30 32 33 34 35 36 37 38 41 47 48 49 52 53 55 56 57 58 59 61 64 68 72 74 77 79 81 82 83 84 85 86 87 88 90
  93 97 98 100 102 106 107 111 112 113 114 119 122 123 125 127 133 136 138 139 140 141 143 144 145 146 150 153 154 155 156 157 159 161 163 164 166 169
  170 171 172 173 174 176 177 180 181 182 183 189 191 193 194 195 197 198 199 200 201 207 209 210 212 214 215 217 218 220 225 227 228 230 231 234 235
  236 238 239 244 245 246 248 249 251 254 258 260 263 264 265 267 269 270 272 275 282 283 286 292 295 299 300 302 305 309 310 314 317 318 319 322 328
  329 330 333 334 335 337 341 342 344 345 347 348 352 353 354 355 360 361 362 364 366 367 370 371 372 377 379 381 383 385 386 387 390 391 393 394 397
  400 401 402 403 404`.trim().split(/\s+/).map(Number);

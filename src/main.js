// Around the World in 80 Days: build the world in a fixed order, and run the frame loop. (The page begins in boot.js.)
import { updateAtmosphere, setCoolHaze, setHeightHaze, heightHazeView, clearAir, landAir } from './core/atmosphere.js'; // patches the fog shader; keep first
import * as THREE from 'three';
import { clamp, smooth, rng } from './core/math.js';
import { reduceMotion, debug } from './core/env.js';
import { scene, camera, canvas, createRenderer } from './core/render.js';
import './core/walk.js'; // (what is hidden or stands still is not reckoned anew for every picture)
import { buildAhead, askAll, rehearse, shadersReady, askRest, tendShaders, keepShaders, shadersView } from './core/ahead.js';
import { timeU, updateDetail, neonU, gustU, leafU, snowLitU, wxU } from './core/materials.js';
import { forms } from './core/sculpt.js';
import { rareAt, rarePlacesNear, lakeT, lakePoint, walkable, dockAt, dockDir, onDock, FIRE_SPOT, SPAWN, WORLD, height, rawHeight, heightAt, shrineSitesNear, coldAt, moistAt, snowCold, dryOf, lushOf, snowOf, groveAt, lakesNear, groundAt, kitOf, KIT, BENCH_SPOT, HOME, landNear, riverNear, slopeAt, continentAt, latitudeAt, beltOf, seaAt } from './core/shape.js';
import { travel, drift, rebase } from './core/fold.js';
import { onClosed } from './systems/needs.js';
import { hooks, seasonState, seats, world, obstacles } from './core/state.js';
import { clock } from './core/clock.js';
import { buildSky, sky, skyU, setSkyClouds, drawSkyClouds, cloudsApart } from './world/sky.js';
import { updateSkyClouds } from './world/skyclouds.js';
import { setCherryPetals, updateCherryPetals, resizeCherryPetals } from './world/cherrypetals.js';
import { buildLights, hemi, ambient, sun, placeSun, aimShadows } from './world/lights.js';
import { setCloudShade } from './world/cloudshade.js';
import { landUnder, buildGround, groundComes, updateGround, pumpGround, settleGround, groundStats, groundU, setGroundClear, landReach, landEnd } from './world/terrain.js';
import { beginHere } from './world/landahead.js';
import { figuresReady } from './characters/figures.js';
import { buildWater, updateWater, waterLakes, waterU, setWaterLook, seaShown, seaDrawnAt, lightSea, glowCoast } from './world/water.js';
import { updateRivers, riversShown, resizeRivers, riversView } from './world/rivers.js';
import { updateCrossings, crossingsShown } from './world/crossings.js';
import { updateTrailside, lightTrailside, trailsideShown, lanternSpots } from './world/trailside.js';
import { updatePathside, lightPathside, setPathsideLow, pathsideView } from './world/pathside.js';
import { updateTrailStones, trailStonesShown } from './world/trailstones.js';
import { buildTrees, buildRocks, buildGrass, buildFlowers, buildReedsAndPads, buildUndergrowth, treeSpots, TREE_REACH, MODEL_FAR } from './world/vegetation.js';
import { loadKit, kit } from './core/assets.js';
import { loadingStep, paint, loadingDone, covered, initScreen } from './ui/loading.js';
import { buildDockAndBench, buildChairs, buildLamps, lampMat, lampGlows, lampSpots } from './world/props.js';

import { buildWildflowers } from './world/wildflowers.js';
import { buildFarForest, cardsFrom } from './world/farforest.js';
import { chooseShrineSite, buildShrine, shrineNear } from './world/shrine.js';
import { buildClouds, showPuffs, buildFireflies, buildPollen, buildBirds, birds, birdMat, updateAmbientLife, tintClouds, ffMat, fireflies, pollen, pollenMat } from './world/ambient.js';
import { buildButterflies, updateButterflies, setButterflyCount, setButterflyCountry, butterflyView } from './world/butterflies.js';
import { buildCritters, updateCritters, setCritterTier, critterView } from './world/critters.js';
import { buildMist, updateMist, setMistOn, mistView } from './world/mist.js';
import { buildSunShafts, updateSunShafts, setSunShafts, sunShaftsView } from './world/sunshafts.js';
import { buildFootprints, updateFootprints, setFootprintsLow, footprintsView } from './world/footprints.js';
import { setShoreTier, updateShoreline, shoreView } from './world/shoreline.js';
import { fencePostsNear } from './world/pathside.js';
import { buildHerd, setHerdSize, herdView, herdAt } from './features/herd.js';
import { initWhales, whaleView, callWhale, whaleCoast } from './features/whales.js';
import { initWhiteStag, stagView, callStag, stagCountry } from './features/whitestag.js';
import { buildEffects, updateEffects, rippleView } from './world/effects.js';
import { player, hero, buildPlayer, updatePlayer } from './characters/player.js';
import { resetMoves, movesView, pressJump, dropFrom, MOVES } from './characters/moves.js';
import { animals, buildAnimals, updateAnimal, separateAnimals, shakeDogs } from './characters/animals.js';
import { registerPetting, updatePetting } from './characters/petting.js';
import { activity } from './systems/activity.js';
import { evaluateActions, bindKey } from './systems/actions.js';
import { audio, updateBeds } from './systems/audio.js';
import { camState, initPointer } from './systems/input.js';
import { updateCamera, camView, camTarget, cutCamera } from './systems/camera.js';
import { cur, sunDir, moonDir, lightDir, solar, timeCtl, advanceTime, periodName, formatHour, setManual, wrap24 } from './systems/time.js';
import { wx, weatherSaid, buildWeather, updateWeather, updatePrecip, weatherModify, onRainStopped, restoreWeather, resizeWeather } from './systems/weather.js';
import { quality, initQuality, tickQuality, onQualityChange, loadingStarted, loadingFinished } from './systems/quality.js';
import { grassU, updateGrassMap, resetGrassMap, plantU, setMeadowReach, setGrassTier, grassView } from './world/grassfield.js';
import { farForest } from './world/farforest.js';
import { setWoodReach, updateFarWoods, farWoodsStats } from './world/farwoods.js';
import { updateWilds, settleWilds, wildStats, growSquare, growRocks, growLogs, growSmall, growMiddle, growPicks, picksNear, growBiome, curioOf, nearestCurio } from './world/wilds.js';
import { setCuriosLow, curiosView, curioTris, CURIO_KINDS } from './world/curios.js';
import { buildMiddleLayer, setMiddleLayerLow, middleLayerView } from './world/undergrowth.js';
import { mossU } from './world/kitplants.js';
import { buildBiomeThings } from './world/biomethings.js';
import { biomesAt, biomeAt } from './core/biome.js';
import { initPost, resizePost, renderFrame, lastPicture, post } from './systems/post.js';
import { store, onSave, flush, saveSoon, landChanged, worldSeedText, lastSpot } from './systems/save.js';
import { keep } from './systems/kept.js';
import { initHud, updateHud, renderPrompts, setClockLabel, togglePanel, anyPanelOpen, reportProblem, showFatal, toast } from './ui/hud.js';
import { initWorldPanel, hereText } from './ui/world-panel.js';
import { initMenu, menuView } from './ui/menu.js';
import { initTravelLog } from './ui/travellog.js';
import { nearestCountries } from './ui/countries.js';
import { initConsole, runCommand, problems, typed } from './ui/console.js';
import { initCommands } from './features/commands.js';
import { initBackpack, backpackView } from './ui/backpack.js';
import { initFoundPlaces, foundView } from './features/places.js';
import { updateTarns, setTarnsLow, tarnsView, tarnsNear, tarnDepth } from './world/tarns.js';
import { initDiscovery, discoveryView, heardOf, showCard } from './features/discovery.js';
import { initWayRound } from './features/wayround.js';
import { initArrival, arrive, arrivalView } from './features/arrival.js';
import { DAWN, dayNow, daysLeft, setDays } from './systems/clock.js';
import { initMap, mapView } from './ui/map.js';
import { initWaypoints, waypointsView, travelToPoint, travelling, track } from './features/waypoints.js';
import { initJourney, startJourney, journeyView, journeyPoints, stopJourney, skipJourney, journeyMoment } from './features/journey.js';
import { initMachines } from './machines/index.js';
import { withLights, lightsView } from './machines/lights.js';
import { setDown, aloft, swift, air } from './world/aloft.js';
import { rideView, machinesView, boardAgain, cameDown, landFrom } from './systems/ride.js';
import { initLamp, withLamp, lampView } from './features/lamp.js';
import { initWorkshop } from './features/workshop.js';
import { built } from './systems/build.js';
import { initGather, gatherView } from './features/gather.js';
import { initMeals } from './features/meals.js';
import { initSleep } from './features/sleep.js';
import { initClothes } from './features/clothes.js';
import { initNeeds, needsView } from './ui/needs.js';
import { initAsteroid, redden, rockSeen } from './world/asteroid.js';
import { initMeteors, meteorView } from './world/meteors.js';
import { initObservatory } from './world/observatory.js';
import { initGoals, goalsView } from './features/goals.js';
import { initOmens } from './features/omens.js';
import { initWayTalk, wayTalkView } from './features/waytalk.js';
import { initAround, aroundView } from './features/around.js';
import { initOthers, othersView } from './features/others.js';
import { initComeUpon, comeUponView } from './features/comeupon.js';
import { initEnding } from './features/ending.js';
import { initRocket, rocketView } from './features/rocket.js';
import { initLanded, landedView } from './features/landed.js';
import { initSowing, bedsView } from './features/sowing.js';
import { doom } from './systems/doom.js';
import { initGlider, gliderView } from './features/glider.js';
import { initCamp } from './features/camp.js';
import { initLandmarks, updateLandmarks, finishLandmarks, landmarksView, landmarkBlocks, landmarkSeats } from './world/landmarks.js';
import { initCloudSea, cloudSea } from './world/cloudsea.js';
import * as pack from './systems/pack.js';
import { initCompass, compassView } from './ui/compass.js';
import { updateAnchor, moveAnchor, anchorId, settledAbout } from './systems/anchor.js';
import { initSettings } from './ui/settings.js';
import { initPetVoices } from './features/voices.js';
import { initDucks, duckState } from './features/ducks.js';
import { initWildlife, wildView } from './features/wildlife.js';
import { initSeasons } from './features/seasons.js';
import { initFlowers, flowerView } from './features/flowers.js';
import './features/rod.js';
import { initFishing, fishingState, fishingInfo } from './features/fishing.js';
import { initCampfire, fire } from './features/campfire.js';
import { initStargaze } from './features/stargaze.js';
import { initPhoto, photoSaveCount } from './features/photo.js';
import { initMusic } from './features/music.js';
import { initNames } from './features/names.js';
import { initPets, petsView, fetchView } from './features/pets.js';
import { initFriend, friendView, friend } from './features/friend.js';
import { initGreeting } from './features/greeting.js';
import { initFoley } from './features/foley.js';
import { updateLakeLife, updateLifeLake, lifeLake, lifeStats, lifeOf, setLakeLifeLow } from './world/lakelife.js';
import { seasonNow, holdPhase, settleSeason, moodsAtSpot } from './features/seasons.js';

let renderer;
try {
  renderer = createRenderer();
  buildAhead(renderer);
} catch (e) {
  showFatal('Your browser could not start WebGL, which this world is drawn with.');
  throw e;
}

// If the graphics card gives up (out of memory, a driver reset) and doesn't come back, save and start again a level lower.
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  setTimeout(() => { if (renderer.getContext().isContextLost()) { try { flush(); } catch (err) { /* nothing to save */ } loadingStarted(); location.reload(); } }, 3000);
});
loadingStarted(); // (cleared once the first frame is drawn: still set next time means this load crashed the tab)

// ── Build the world: the models and the things made once. What grows where is worked out as you walk. ──
// (the opening's ring of days follows along; `paint` lets the browser draw it between the heavy steps)
await loadKit((f) => loadingStep(0.05 + f * 0.5, 'Gathering trees and flowers…')); // nature models; the meadow falls back to hand-built shapes without them
loadingStep(0.58, 'Planting the forest…'); await paint();
buildSky();
buildLights();
// (first what asks nothing of the land: the ground is being made beside the page meanwhile, world/landahead.js)
buildTrees();
buildRocks();
buildGrass();
buildFlowers();
buildBiomeThings();
if (kit) buildUndergrowth();
buildMiddleLayer(); // (the middle layer of plants, made in code: heather, berries, dry shrubs, straw in the snow, reeds)
if (kit) buildWildflowers();
if (kit) await buildFarForest(renderer, paint);
loadingStep(0.68, 'Raising the hills…'); await paint();
// Where you begin: where you last were in this world (the save remembers), or `?at=x,z` in the
// address, or by the home lake (world/begin.js). From here on everything is made for the place where you are.
Object.assign(player, await beginHere());
{ const last = lastSpot(); if (last && last.face !== undefined && store.where.turn !== undefined) { player.rot = store.where.rot; camState.yaw = player.rot + Math.PI; } } // (and facing the way you did)
await buildGround(player.x, player.z);
player.y = groundAt(player.x, player.z);
buildWater();
chooseShrineSite();
buildReedsAndPads(player.x, player.z);
loadingStep(0.8, 'Setting out the jetty…'); await paint();
buildDockAndBench();
buildChairs();
buildLamps();
buildShrine(lampSpots);
waterU.lampW.value = Array.from({ length: 12 }, (_, i) => lampSpots[i] || new THREE.Vector3(0, -1e4, 0));
buildClouds();
buildFireflies();
buildButterflies();
buildCritters(fencePostsNear); // (rabbits, songbirds on the fence posts, lizards: step E)
buildMist(); buildSunShafts(); buildFootprints(); // (mist in the hollows, prints in the snow: step 1)
let butterfliesOut = false;
buildPollen();
buildBirds();
loadingStep(0.9, 'Waking the animals…'); await paint(); await figuresReady('ginger'); // (they are sculpted beside the page: characters/figures.js)
buildPlayer();
buildAnimals();
buildEffects();
buildWeather();
registerPetting();
shrineNear(player.x, player.z, true); // (the shrine stands at the site nearest where you start)
settleWilds(player.x, player.z);
// when the landmarks move to another lake: the grass keeps off them there, and the shadows are redrawn
hooks.anchor.push(() => { resetGrassMap(); renderer.shadowMap.needsUpdate = true; });

// ── Interface and systems ──
initHud();
initBackpack();
initCompass();
initPointer();
initSettings();
initWorldPanel();
initMenu();
/** Make everything ready that lies about (x, z): the ground, what grows and stands there, the water. */
function landHere(x, z) {
  updateAnchor(0, true); // (if this is another settled lake, its jetty, fire and bench are here when you arrive)
  updateLifeLake(0, x, z, true);
  shrineNear(x, z, true); // (and the shrine, if a site of its own is nearer here)
  settleSeason(x, z); // (and the season is the one here)
  settleGround(x, z); settleWilds(x, z); updateWater(x, z, true); updateRivers(x, z, true); updateCrossings(x, z, true); updateTrailside(x, z, true); updatePathside(x, z, true); updateTrailStones(x, z, true); updateLakeLife(x, z);
}
/** Go to a spot at once (the Places list): the ground and what grows there are made ready first. */
function travelTo(x, z, faceX, faceZ) {
  travel(x, z); // (core/fold.js: the land about there is laid out as it is)
  const by = rebase(x, z); if (by) { x += by.x; z += by.z; if (faceX !== undefined) { faceX += by.x; faceZ += by.z; } } // (many rounds out: by small numbers again)
  if (!walkable(x, z)) { const to = landFrom(x, z) || landNear(x, z); if (faceX === undefined && (to.x !== x || to.z !== z)) { faceX = x; faceZ = z; } x = to.x; z = to.z; travel(x, z); } // (out at sea, say: the nearest shore, facing it)
  resetMoves(); setDown(); cutCamera();
  player.x = x; player.z = z; player.slide = null; player.y = groundAt(x, z);
  if (faceX !== undefined) { player.rot = Math.atan2(faceX - x, faceZ - z); camState.yaw = Math.atan2(x - faceX, z - faceZ); }
  if (by) updateCamera(0, player); // (what follows is made about the camera)
  landHere(x, z);
  bringCompanions(x, z);
  flush();
}
/** Set down somewhere while the picture is closed (drifted ashore, or the plane laid anew): the buildings stand, too, when it opens. */
function landUnseen(x, z) { landHere(x, z); updateLandmarks(x, z); finishLandmarks(); }
hooks.landed.push(landUnseen);
// (while the picture is closed, asleep or as hours pass: is the plane to be laid anew, core/fold.js?)
onClosed(() => { if (rebase(player.x, player.z)) landUnseen(player.x, player.z); });
/** Your companions come with you: your friend if you walk together, and the dogs following you. */
function bringCompanions(x, z) {
  if (friend && friend.st && friend.st.together) { friend.st.x = x + 1; friend.st.z = z + 0.5; friend.st.y = groundAt(x + 1, z + 0.5); }
  for (const a of animals) if (a.state === 'follow') { const ang = Math.random() * Math.PI * 2; a.x = x + Math.cos(ang) * 2; a.z = z + Math.sin(ang) * 2; if (a.root) a.root.position.set(a.x, groundAt(a.x, a.z), a.z); }
}
/** Who was with you when you left is with you again: your friend, hand in hand, and the pets about you; and a friend you had parted from out in the world is where she was. */
function companyAgain() {
  const c = store.crew; if (!c) return;
  if (friend && c.together) friend.st.together = friend.st.met = true;
  else if (friend && Math.hypot(c.x - friend.st.x, c.z - friend.st.z) > 150) Object.assign(friend.st, { x: c.x, z: c.z, y: (Math.hypot(c.x - player.x, c.z - player.z) > 600 ? rawHeight : groundAt)(c.x, c.z) });
  for (const i of c.pets || []) { const a = animals[i]; if (!a || !a.tamed) continue; const by = { x: player.x - 1.5 - i * 0.7, z: player.z - 1 }; Object.assign(a, by, { home: by, state: a.kind === 'dog' ? 'follow' : 'idle', timer: 45, hasTarget: false }); a.root.position.set(a.x, groundAt(a.x, a.z), a.z); }
  bringCompanions(player.x, player.z);
}
/** The lakes within reach, for the Places list and the tests. */
const lakesAbout = (r = 1500) => lakesNear(player.x, player.z, r).map((L) => ({ id: L.id, name: L.name, x: L.x, z: L.z, r: L.R0, rmax: L.rmax, long: L.E, beach: L.beach, ring: L.ring, frozen: L.frozen, settled: !!L.settled, kit: L.settled ? Object.assign({}, kitOf(L)) : null, far: Math.round(Math.max(0, Math.hypot(L.x - player.x, L.z - player.z) - L.R0)) }));
/** Stand on a lake's shore, on the side you came from, facing the water. */
function visitLake(id) {
  const L = lakesNear(player.x, player.z, 6000).find((q) => q.id === id);
  if (!L) return false;
  const a = Math.atan2(player.z - L.z, player.x - L.x);
  for (let k = 0; k < 24; k++) {
    const p = L.point(a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.26, 1.24);
    if (walkable(p.x, p.z)) { travelTo(p.x, p.z, L.x, L.z); return true; }
  }
  return false;
}
initConsole();
initCommands({ go: travelTo, visitLake, report: makeReport });
initScreen();
const resizers = [];
const resize = () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizePost();
  const h = renderer.domElement.height;
  resizeWeather(h);
  resizeRivers(h);
  resizeCherryPetals(h);
  resizers.forEach((fn) => fn(h));
};
initPost(renderer, scene, camera);
// (no graphics card, the picture drawn by the processor (SwiftShader, llvmpipe, Microsoft's basic renderer): seconds a
// frame at the least. On Auto the meadow's own flowers and herbs are left out there, a third of such a frame; chosen
// by hand, they are drawn)
initQuality(renderer, resize, store.settings.quality || 'auto', store.settings.gfx || null);
const SOFTWARE = quality.software; // (drawn by the processor: systems/quality.js)
onQualityChange((o) => {
  grassU.density.value = o.grass;
  forms.full = o.grass >= 1 ? (o.view >= 2 ? 110 : 180) : o.grass >= 0.65 ? 220 : 330; // (the figures' full form: from where you play on Ultra, nearer to them on High, close up only on Low; core/sculpt.js)
  setMiddleLayerLow(o.grass < 0.65); setPathsideLow(o.grass < 0.65); setCuriosLow(o.grass < 0.65); setTarnsLow(o.grass < 0.65); setLakeLifeLow(o.grass < 0.65); hazeOn = o.grass >= 0.65; // (the height haze from Medium up) // (and the fences and lantern posts: boxes on Low) // (the middle layer: cheaper shapes and half as many on Low)
  setGrassTier(SOFTWARE && quality.setting === 'auto' ? 0 : o.grass >= 1 ? (o.view >= 2 ? 3 : 2) : o.grass >= 0.65 ? 1 : 0); // (the grass's blades: fewer on lower settings, and drawn by the processor)
  setMeadowReach(SOFTWARE && quality.setting === 'auto' ? 0 : o.grass >= 1 ? (o.view >= 2 ? 52 : 40) : o.grass >= 0.65 ? 26 : 16); // (the meadow's flowers and herbs: further on better settings; none drawn by the processor, below)
  plantU.flowers.value = o.flowers ? 1 : 0;
  { const tier = o.grass >= 1 ? (o.view >= 2 ? 3 : 2) : o.grass >= 0.65 ? 1 : 0; setButterflyCount([8, 14, 20, 24][tier]); setHerdSize([2, 3, 4, 4][tier]); setCritterTier(tier); }
  { const full = !(SOFTWARE && quality.setting === 'auto') && o.grass >= 1; post.grade = full; post.ao = !!o.ao; post.dayGlow = o.ao ? 0.28 : 0; setMistOn(full); gustU.value = o.grass >= 0.65 ? 1 : 0; // (one wind: rolling gusts from Medium up, a plain sway on Low)
    setFootprintsLow(o.grass < 0.65); post.moteShare = [0.4, 0.65, 1, 1][o.grass >= 1 ? (o.view >= 2 ? 3 : 2) : o.grass >= 0.65 ? 1 : 0]; } // (the grade and the mist banks are the full form, High and up; fewer motes on Low) // (the meadow's life: butterflies, and a herd of deer, fewer on lower settings)
  setShoreTier(SOFTWARE && quality.setting === 'auto' ? 0 : o.grass >= 1 ? (o.view >= 2 ? 3 : 2) : o.grass >= 0.65 ? 1 : 0); // (weed, shells and dune grass on the beaches)
  setSunShafts(!o.shadows || (SOFTWARE && quality.setting === 'auto') ? 0 : o.grass >= 1 ? 26 : o.grass >= 0.65 ? 20 : 14); // (shafts of light in a wood: as far as 36 m, less far on lower settings: world/sunshafts.js)
  groundU.mix.value = o.grass >= 0.65 ? 0.5 : 0.12; // (the far ground's pictures: two sizes at a time from Medium up, mostly one on Low)
  leafU.value.set(0.5, 0.9, o.grass >= 1 ? 0.1 : 0.14, o.grass >= 1 ? 1 : 0); // (light through blades and leaves: core/materials.js; how thick a crown is, read from the shadow map for each leaf, on High and up)
  setCherryPetals(o.grass >= 1 ? (o.view >= 2 ? 40 : 28) : o.grass >= 0.65 ? 18 : 10); // (petals falling from the wild cherries, a tree's at once)
  setWoodReach(o.forest && o.grass >= 1 && !(SOFTWARE && quality.setting === 'auto') ? (o.view >= 2 ? 1200 : 500) : 0); // (the woods out to the horizon: world/farwoods.js)
  farForest.forEach((m) => { m.visible = o.forest; });
  TREE_REACH.value = o.forest && farForest.length ? MODEL_FAR : Infinity; // (no cards to take over: keep the tree models at any distance)
  world.wildAllowed = o.flowers; world.wildOn = null; // re-applied with the season below
  const cl = renderer.capabilities.isWebGL2 ? o.clouds : 0; // (the sky's own clouds need 3D textures)
  setSkyClouds(cl); setCloudShade(cl); showPuffs(!cl);
  { const full = o.grass >= 1 && !(SOFTWARE && quality.setting === 'auto'), best = full && o.view >= 2; setGroundClear(setWaterLook(full ? cl : 0, best ? 5 : 3, best && renderer.capabilities.isWebGL2, renderer.capabilities.isWebGL2)); } // (the water mirrors the clouds on High and up; clear shallows on Ultra: world/water.js)
});
window.addEventListener('resize', resize);
askAll(camera, ...cloudsApart()); // (the shaders of all that is there by now: the browser builds them while the page goes on, core/ahead.js)

await figuresReady('girl');
// ── Features, each isolated so one failing can't take down the rest ──
const features = { initCloudSea, initFoundPlaces, initTravelLog, initDiscovery, initArrival, initMap, initWaypoints: () => initWaypoints(travelTo, () => groundStats().queued), initWayRound, initWorkshop, initGather: () => initGather((x, z) => travelTo(x, z)), initMachines, initJourney: () => initJourney(bringCompanions), initGlider, initCamp, initLandmarks, initPetVoices, initDucks, initWildlife, initHerd: buildHerd, initWhales, initWhiteStag, initSeasons, initFlowers, initFishing, initCampfire, initStargaze, initPhoto: () => initPhoto(renderNow), initMusic, initPets, initNames, initGreeting, initFriend, initLamp, initMeals, initSleep: () => initSleep((x, z) => travelTo(x, z)), initClothes, initNeeds, initAsteroid: () => initAsteroid(renderer), initMeteors, initObservatory: () => initObservatory(renderer), initGoals, initOmens, initWayTalk, initAround, initComeUpon, initOthers, initEnding, initRocket, initLanded, initSowing, initFoley };
for (const [name, init] of Object.entries(features)) {
  try {
    const r = init();
    if (r && r.resize) resizers.push(r.resize);
  } catch (e) { reportProblem(name.replace(/^init/, ''), e); }
}
resize();
// the landmarks stand where you are: at the settled lake you last left them by, or the one nearest you now
updateAnchor(0, true);
updateLifeLake(0, player.x, player.z, true); // (and the ducks, the heron and the mist are at the lake you are at)
safe('company', companyAgain);
const downHere = cameDown();
safe('machine', () => { const { x, z } = player; boardAgain(); if (Math.hypot(player.x - x, player.z - z) > 60) landUnseen(player.x, player.z); }); // (aboard what you left off on; if it is gone, on the nearest land)

// ── Hotkeys ──
bindKey('KeyH', () => togglePanel('controls'));
onRainStopped(shakeDogs);

// ── Persist the time and weather choice ──
if (store.time && !timeCtl.fromUrl && store.time.live === false && typeof store.time.hour === 'number') setManual(store.time.hour);
restoreWeather(store.weather);
onSave((s) => {
  s.time = { live: timeCtl.live, hour: timeCtl.target };
  s.weather = { auto: wx.auto, type: wx.type };
  if (friend) { const far = Math.hypot(player.x - HOME.x, player.z - HOME.z) > 300; s.crew = keep({ x: friend.st.x, z: friend.st.z, together: !!friend.st.together, pets: far ? animals.flatMap((a, i) => (a.tamed && Math.hypot(a.x - player.x, a.z - player.z) < 60 ? [i] : [])) : [] }); } // (at home the pets are at home)
  if (!player.mode && !player.riding) s.where = keep({ seed: WORLD.seed, x: player.x, z: player.z, rot: player.rot }); // (not on a face or in the air: you wake where you last stood; on a machine, where you could last have got off it: systems/ride.js)
});

// ── Apply the time-of-day palette to the scene ──
const waterLight = cur.light.clone();
const sunScreen = new THREE.Vector3();
// The air of a place: in a blossom grove the sky, the haze and the light turn toward pink and lavender, and
// a mist closes in (after the owner's picture of a cherry blossom valley: a third of it pink, a third of
// it bright, almost none of it green). Eased in as you walk into one; less at night, and under snow.
let groveAir = 0;
// (how much of what lies within some 45 m of you is grove. By the spot you stand on alone, the sky went from blue to violet over nine metres, a step from one of its trees to the next)
const about = { x: 1e9, z: 1e9, k: 0 };
function groveAbout() {
  const { x, z } = player; if (Math.hypot(x - about.x, z - about.z) < 1) return about.k;
  let k = 2 * groveAt(x, z); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 45 : 26; k += groveAt(x + Math.sin(a) * r, z + Math.cos(a) * r); }
  about.x = x; about.z = z; return (about.k = k / 10 * (1 - smooth(0.15, 0.6, seaAt(x, z))));
}
const airC = new THREE.Color(), coolC = new THREE.Color(), lumOf = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
// each country's mood (docs/beauty-and-discovery.md, step 1; the owner kept all of them, 2026-12-06): sky top and horizon (the
// haze takes the horizon's colour), the sun's colour and glow, the fill light from the sky and the ground, how near the haze
// closes in, the sun's strength, and how far toward them (k); and by day, with the sun up high, how strong the fill light is
// (`fill`, 1 where not named: in the snow less, so that the sun shapes the drifts; it had lit every side of them past white. Under a low sun all of it is wanted)
const MOODS = {
  meadow: { k: 0.8, top: '#3f84de', horizon: '#c2e0ff', sun: '#fffaf0', hemiSky: '#dcecff', hemiGround: '#6f8a4a', near: 1.3, far: 1.45, sunI: 1.08 }, // clear bright
  heath: { k: 0.85, top: '#aab8ca', horizon: '#e8ded2', sun: '#fff0dc', hemiSky: '#ebe4dc', hemiGround: '#7e6c5c', near: 0.35, far: 0.55, sunI: 0.85 }, // moorland mist
  desert: { k: 0.8, top: '#93a8dc', horizon: '#ffc19c', sun: '#ffbb80', hemiSky: '#ffd6b6', hemiGround: '#c27a50', near: 0.85, far: 0.8, sunI: 1.1 }, // rose heat
  snow: { k: 0.85, top: '#4a82d6', horizon: '#cfe3ff', sun: '#fff3de', hemiSky: '#c4dbff', hemiGround: '#b4c6e8', near: 1.4, far: 1.5, sunI: 1.12, fill: 0.7 }, // crystal cold (the snow throws light up under everything)
  swamp: { k: 0.85, top: '#7c9a98', horizon: '#a6c2ae', sun: '#e6efc6', hemiSky: '#b6cfbf', hemiGround: '#3c503e', near: 0.32, far: 0.5, sunI: 0.7 }, // green gloom
  lush: { k: 0.8, top: '#6fb0dc', horizon: '#dff0b8', sun: '#ffe8a0', hemiSky: '#def0c6', hemiGround: '#46682e', near: 0.5, far: 0.62, sunI: 1.08 }, // emerald light
  plains: { k: 0.75, top: '#5a94e0', horizon: '#e2eed2', sun: '#fff4d6', hemiSky: '#e6f0dc', hemiGround: '#7d9a4a', near: 1.2, far: 1.4, sunI: 1.06 }, // wide summer
  tundra: { k: 0.8, top: '#7f9cc8', horizon: '#dfe6ee', sun: '#fdf2e2', hemiSky: '#e2e8ee', hemiGround: '#8a8a78', near: 1.1, far: 1.3, sunI: 0.95 }, // pale north
  cliffs: { k: 0.75, top: '#4f8ad8', horizon: '#d6ecf6', sun: '#fffaf0', hemiSky: '#e0eef8', hemiGround: '#7a8a5a', near: 1.2, far: 1.4, sunI: 1.05 }, // sea wind
  coast: { k: 0.75, top: '#48a0e6', horizon: '#cfeef4', sun: '#fff6e6', hemiSky: '#def2f6', hemiGround: '#c8b88a', near: 1.2, far: 1.4, sunI: 1.06 }, // bright shore
  volcanic: { k: 0.8, top: '#8a8aa0', horizon: '#e0b08a', sun: '#ffb070', hemiSky: '#e6c4a8', hemiGround: '#5a3a2a', near: 0.6, far: 0.7, sunI: 0.9 }, // ember haze
  enchanted: { k: 0.85, top: '#7a7ac8', horizon: '#c8b8e8', sun: '#e8d8ff', hemiSky: '#d6ccf0', hemiGround: '#4a3a6a', near: 0.45, far: 0.6, sunI: 0.85 }, // twilight wood
};
const moodW = {};
var hazeOn; // (the height haze, step 4: Medium and up; a var with no starting value, as the quality's first call comes before this line runs)
/**
 * Each country's colour grade (post.js) and the motes in its air (the pollen system): saturation, contrast, the shadows'
 * tint (lift) and the lights' (gain); the motes' colour, size and how many (docs/beauty-and-discovery.md step 1).
 */
const GRADES = {
  meadow: { sat: 1.08, con: 1.04, lift: '#000000', gain: '#fffaf0', mote: '#fff6e0', size: 0.11, motes: 1 }, // white seeds
  heath: { sat: 0.9, con: 0.97, lift: '#1a1408', gain: '#fff0d4', mote: '#f2dc96', size: 0.09, motes: 0.8 }, // muted gold
  desert: { sat: 1.05, con: 1.06, lift: '#1e0e08', gain: '#ffe6cc', mote: '#e8b890', size: 0.07, motes: 1.4 }, // dust
  snow: { sat: 0.94, con: 1.08, lift: '#06122a', gain: '#eef6ff', mote: '#eef6ff', size: 0.06, motes: 1.3 }, // glitter
  swamp: { sat: 0.86, con: 0.95, lift: '#06201a', gain: '#e6f6e0', mote: '#a8ffd0', size: 0.1, motes: 1.2 }, // glowing spores
  lush: { sat: 1.12, con: 1.03, lift: '#081806', gain: '#fff6d4', mote: '#fff0a0', size: 0.1, motes: 1.2 }, // sunlit dust
  plains: { sat: 1.06, con: 1.03, lift: '#0a0804', gain: '#fff4e0', mote: '#fff2d0', size: 0.1, motes: 0.9 },
  tundra: { sat: 0.86, con: 1.02, lift: '#0a1018', gain: '#f2f4f6', mote: '#f4f6fa', size: 0.07, motes: 0.6 },
  cliffs: { sat: 1.0, con: 1.04, lift: '#04080e', gain: '#f4faff', mote: '#ffffff', size: 0.08, motes: 0.5 },
  coast: { sat: 1.08, con: 1.03, lift: '#020a0e', gain: '#f8fcff', mote: '#ffffff', size: 0.08, motes: 0.6 },
  volcanic: { sat: 0.9, con: 1.1, lift: '#200a04', gain: '#ffdcc4', mote: '#ffa060', size: 0.08, motes: 1.4 }, // embers and ash
  enchanted: { sat: 1.05, con: 1.02, lift: '#140a24', gain: '#f0e6ff', mote: '#d8b8ff', size: 0.12, motes: 1.4 }, // glitter of the wood
};
/** How much of the light falling through a wood shows in its air, by country (the meadow's: 1), more than there or less. */
const AIR = { lush: 0.4, swamp: 0.7, enchanted: 0.7, heath: 0.3, tundra: 0.1, snow: -0.2, desert: -0.5 }, shaftC = new THREE.Color(), MOONLIT = new THREE.Color('#a9c4ff');
let airIn = 0, airTo = 0, airNow = 0;
/** Who leaves footprints: you, and your friend, on foot on the ground. */
const onGround = (q) => Math.abs(q.y - heightAt(q.x, q.z)) < 0.4, WALKERS = [{ at: player, on: () => !player.seat && !player.ride && !aloft() && onGround(player) }];
const walkersNow = () => { if (friend && WALKERS.length < 2) WALKERS.push({ at: friend.st, on: () => friend.k.root.visible && !(friend.st.sitAmt > 0.2) && onGround(friend.st) }); return WALKERS; };
/** Bare sand underfoot: a beach or a desert (for footprints). */
const bareSand = (x, z) => { const h = heightAt(x, z), b = biomesAt(x, z, h); return h > 0.03 && Math.max(b.beach, b.desert) > 0.6; };
/** Shafts of light between the trees, where there are trees between you and the sun or the moon; none under a closed sky. */
function lightInWood() {
  if (--airIn <= 0) { airIn = 24; let n = 0; const x = player.x + lightDir.x * 14, z = player.z + lightDir.z * 14; for (const t of treeSpots) if ((t.x - x) ** 2 + (t.z - z) ** 2 < 1156) n++; airTo = smooth(3, 26, n); }
  airNow += (airTo - airNow) * 0.03;
  let thick = 1; for (const id in AIR) thick += AIR[id] * (moodW[id] || 0);
  const amount = airNow * thick * (1 - wx.cloud * 0.9) * (1 - wx.rain) * (1 - wx.snow * 0.8) * (1 - wx.fog * 0.6) * cur.lightI * 1.2;
  updateSunShafts(clock.elapsed, player.x, player.z, amount, shaftC.copy(cur.glow).lerp(cur.light, 0.6).lerp(MOONLIT, smooth(0, -5, solar.sunElev)), lightDir); // (moonlit only once the sun is down: under a low sun the shafts looked blue)
}
/**
 * Each country's clouds (world/skyclouds.js; docs/beauty-and-discovery.md, "Clouds by region"): how much more of the sky they cover than the weather alone
 * has it, how high their bellies and tops lie (metres), how frayed their edges are, how big they are, how drawn out along the wind (under 1: across it) and how light their bellies.
 * As the weather closes in, all come to be alike.
 */
const CLOUDS = {
  meadow: [0.03, 1100, 2140, 0.4, 1, 1, 1], // white heaps
  plains: [0.08, 1150, 2800, 0.34, 1.5, 1, 1], // towering ones, over wide land
  lush: [0.12, 1000, 2000, 0.42, 0.8, 1, 1], // many, soft
  heath: [0.7, 800, 1450, 0.5, 1.1, 1.5, 0.7], // a low grey lid with gaps in it
  desert: [-0.14, 1900, 2150, 0.75, 1.6, 3, 1], // a few high streaks
  snow: [0.02, 1300, 1800, 0.06, 0.9, 0.5, 1], // smooth ones, like lenses, over the peaks
  tundra: [0.26, 1700, 2100, 0.8, 1.2, 4, 1], // mares' tails
  swamp: [0.7, 850, 1750, 0.36, 1, 1, 0.8], // a heavy ceiling
  cliffs: [0.06, 1100, 1900, 0.62, 0.9, 1.7, 1], // torn by the wind
  coast: [0, 1050, 1650, 0.45, 0.55, 1, 1.05], // small ones, far apart
  volcanic: [0.36, 1000, 2200, 0.28, 1.2, 1, 0.66], // heavy, like smoke
  enchanted: [0.1, 1100, 2000, 0.16, 0.7, 1, 1], // like cotton
};
const STORMY = [0, 1100, 2400, 0.4, 1, 1, 1], cloudsHere = STORMY.slice(), cloudsAt = { x: 1e6, z: 0, jump: false };
/** The clouds of where you are, by its moods; after a journey, at once (`cloudsAt.jump`). */
function cloudsOfPlace() {
  cloudsAt.jump = Math.hypot(player.x - cloudsAt.x, player.z - cloudsAt.z) > 300; cloudsAt.x = player.x; cloudsAt.z = player.z;
  let sum = 0; cloudsHere.fill(0); const moods = cloudsAt.jump || !seasonState.moodHere ? moodsAtSpot(player.x, player.z) : seasonState.moodHere;
  for (const id in CLOUDS) { const w = moods[id] || 0; sum += w; for (let k = 0; k < 7; k++) cloudsHere[k] += CLOUDS[id][k] * w; }
  const rest = Math.max(0, 1 - sum); // (the blossom grove's share: as over the meadow)
  for (let k = 0; k < 7; k++) cloudsHere[k] = (cloudsHere[k] + CLOUDS.meadow[k] * rest) * (1 - wx.cloud) + STORMY[k] * wx.cloud;
  if (cloudsHere[0] > 0) cloudsHere[0] *= 0.35 + 0.65 * cur.day; // (by night the lids open: there are stars to be seen)
  return cloudsHere;
}
const gradeC = new THREE.Color(), moteC = new THREE.Color();
let moteSize = 0.11, moteAmt = 1; // (and post.moteShare: fewer motes on lower settings, set with the quality)
/** Blend the grade and the motes from the moods as they stand (eased with the air). */
function gradeOfPlace() {
  let sat = 0, con = 0, size = 0, motes = 0, sum = 0;
  post.lift.setRGB(0, 0, 0); post.gain.setRGB(0, 0, 0); moteC.setRGB(0, 0, 0);
  for (const id in GRADES) {
    const w = moodW[id] || 0;
    if (w <= 0) continue;
    const G = GRADES[id]; sum += w;
    sat += G.sat * w; con += G.con * w; size += G.size * w; motes += G.motes * w;
    post.lift.add(gradeC.set(G.lift).multiplyScalar(w)); post.gain.add(gradeC.set(G.gain).multiplyScalar(w)); moteC.add(gradeC.set(G.mote).multiplyScalar(w));
  }
  const rest = Math.max(0, 1 - sum); // (the blossom grove's share: left neutral)
  post.sat = sat + rest; post.con = con + rest; post.gain.add(gradeC.setRGB(rest, rest, rest)); moteC.add(gradeC.set('#fff1c2').multiplyScalar(rest));
  moteSize = size + 0.11 * rest; moteAmt = motes + rest;
}
/**
 * How much of the way to a country's air this frame goes: on foot it is about you within a second or two; the faster and the higher you go, the slower, and from high up you see many countries at once and none has the
 * light to itself. (It went by the frame, at any speed: under a jet the haze turned from blue to yellow-green all at once, over one stretch of heath.)
 */
let airOn = 0, mistyAir = 0;
function airTurns() { const dt = Math.min(0.25, Math.max(clock.elapsed - airOn, 1 / 240)); airOn = clock.elapsed; return 1 - Math.exp(-dt / (0.8 + 5 * smooth(12, 70, air.v) + 4 * smooth(40, 240, air.over) + 3 * Math.min(1, 4 * about.k * (1 - about.k)))); } // (and slower at the edge of a grove, whose violet comes over sixty metres)
function airOfPlace() {
  const turns = airTurns(), low = 1 - 0.55 * smooth(80, 420, air.over);
  groveAir += (groveAbout() * (seasonState.winterHere ? 0.35 : 1) * low - groveAir) * turns;
  // toward a colour, at about the brightness the thing already has (so night stays night), a little lifted
  const towardK = (c, hex, k, lift) => { airC.set(hex); c.lerp(airC.multiplyScalar(Math.min(1.7, (lumOf(c) + 0.03) / lumOf(airC) * lift)), k); };
  const here = seasonState.moodHere || {};
  for (const id in MOODS) {
    const M = MOODS[id], w = (moodW[id] = (moodW[id] || 0) + ((here[id] || 0) * low - (moodW[id] || 0)) * turns), k = M.k * w;
    if (k < 0.002) continue;
    towardK(cur.top, M.top, k, 1.05); towardK(cur.horizon, M.horizon, k, 1.08); towardK(cur.glow, M.sun, k * 0.7, 1.05);
    towardK(cur.light, M.sun, k, 1.05); towardK(cur.hemiSky, M.hemiSky, k, 1.05); towardK(cur.hemiGround, M.hemiGround, k, 1.05);
    cur.fogNear *= 1 + (M.near - 1) * w; cur.fogFar *= 1 + (M.far - 1) * w; cur.lightI *= 1 + (M.sunI - 1) * w;
    if (M.fill) { const f = 1 + (M.fill - 1) * w * cur.day * smooth(12, 38, solar.sunElev); cur.hemiI *= f; cur.amb *= f; }
  }
  // (moss on the boulders as much as the country is damp: none in the desert or the ember country, little on the heath)
  mossU.value = Math.max(0, 1 - (moodW.desert || 0) * 1.2 - (moodW.volcanic || 0) - (moodW.heath || 0) * 0.5 - (moodW.coast || 0) * 0.5 - (moodW.snow || 0) * 1.5 - (moodW.tundra || 0) * 0.6);
  // the valley whose mist never lifts (a rare place: core/shape.js): white air close about you at every hour, thickest at dawn and dusk, the sun a pale light in it. (Its banks and its haze in
  // the hollows are drawn from Medium up only: on Low its name card stood over a clear bright noon)
  mistyAir += ((seasonState.mistyHere || 0) * low - mistyAir) * turns;
  if (mistyAir > 0.002) {
    const m = mistyAir, noon = smooth(10, 45, solar.sunElev);
    towardK(cur.top, '#b7c5d3', 0.72 * m, 1.06); towardK(cur.horizon, '#e8eef2', 0.85 * m, 1.06); towardK(cur.glow, '#fff2dc', 0.6 * m, 0.9); towardK(cur.light, '#fff6ea', 0.6 * m, 1); towardK(cur.hemiSky, '#e4ebf1', 0.75 * m, 1.08);
    if (cur.cloud) towardK(cur.cloud, '#eef2f5', 0.6 * m, 1);
    cur.fogNear *= 1 - 0.95 * m; cur.fogFar *= 1 - (0.8 - 0.06 * noon) * m; cur.lightI *= 1 - (0.6 - 0.14 * noon) * m; cur.hemiI *= 1 + 0.4 * m; cur.amb *= 1 + 0.6 * m;
  }
  const g = smooth(0.06, 0.8, groveAir);
  if (g <= 0.002) return;
  const toward = (c, hex, k, lift = 1.12) => { airC.set(hex); c.lerp(airC.multiplyScalar(Math.min(1.7, (lumOf(c) + 0.03) / lumOf(airC) * lift)), k * g); };
  toward(cur.top, '#c3a2ea', 0.6); toward(cur.horizon, '#f8c3dd', 0.75, 1.2); toward(cur.glow, '#ffc7dc', 0.5);
  toward(cur.light, '#ffdfeb', 0.4); toward(cur.hemiSky, '#f5cde6', 0.55, 1.2); toward(cur.hemiGround, '#d6a0b6', 0.6, 1.25);
  if (cur.cloud) toward(cur.cloud, '#ffe3ef', 0.5);
  cur.fogNear *= 1 - 0.2 * g; cur.fogFar *= 1 - 0.12 * g; // (it was a third nearer: from the seat of a heart's view the cliff, 110 m off, was a pale ghost)
  cur.hemiI *= 1 + 0.22 * g; cur.amb *= 1 + 0.2 * g;
}
function applySky() {
  weatherModify(cur);
  airOfPlace(); redden(cur); // (and as the last weeks have them: world/asteroid.js)
  clearAir(cur, camera.position.y, Math.max(wx.fog, wx.rain * 0.5, wx.snow * 0.5), landEnd()); // (the haze lies low: from a height you see further, core/atmosphere.js)
  skyU.sunDir.value.copy(sunDir);
  skyU.moonDir.value.copy(moonDir);
  skyU.moonAmt.value = (1 - smooth(-4, 8, solar.sunElev)) * (1 - wx.cloud * 0.9) * (1 - smooth(0.35, 0.75, wx.cloud)); // (no moon behind rain clouds, nor the sun's disc: the owner's report of a grey evening with both in it)
  skyU.moonAmt.value *= smooth(0.997, 0.985, moonDir.dot(sunDir)); // (the moon's path starts where the sun sets: not on its disc)
  skyU.sunDisc.value = 1 - smooth(0.35, 0.75, wx.cloud);
  skyU.dusk.value = smooth(14, 3, solar.sunElev) * smooth(-9, -1, solar.sunElev) * (1 - smooth(0.3, 0.7, wx.cloud)) * (1 - wx.fog * 0.7); // (the sunset's bands: world/sky.js)
  // (and the haze away from the sun cool, lavender and blue, as the far hills are at dusk, not the sunset's beige)
  coolC.copy(cur.top).lerp(airC.set('#8c8ccc'), 0.6); coolC.multiplyScalar(Math.min(2, (lumOf(cur.horizon) * 0.8 + 0.01) / (lumOf(coolC) + 0.01)));
  setCoolHaze(coolC, Math.min(1, skyU.dusk.value * 1.2) * 0.85);
  skyU.moonPhase.value = solar.moonPhase;
  skyU.topColor.value.copy(cur.top);
  skyU.horizonColor.value.copy(cur.horizon);
  skyU.sunColor.value.copy(cur.glow);
  skyU.stars.value = cur.stars;
  skyU.aurora.value += ((seasonState.auroraHere || 0) * (1 - wx.cloud * 0.9) - skyU.aurora.value) * 0.01;
  neonU.value = (1 - smooth(-10, -2, solar.sunElev)) * (1 - wx.fog * 0.4) * (1 - wx.snow * 0.85); // the flowers glow neon once the sun is well down (dimmed under snow)
  landAir.x = 0.62 + 0.38 * clamp(Math.max(wx.fog, wx.rain * 0.5, wx.snow * 0.5, mistyAir * 0.9), 0, 1); // far hills show through the haze, unless the weather hides them
  groundU.bloom.value = seasonState.flowerFrac ?? 1;
  plantU.bloom.value = seasonState.flowerFrac ?? 1;
  const wildOn = seasonState.flowerFrac > 0.05 && world.wildAllowed !== false; // the wildflowers die back under the snow (or are switched off)
  if (world.wild && world.wildOn !== wildOn) { world.wildOn = wildOn; world.wild.forEach((h) => { h.visible = wildOn; }); }
  groundU.autumn.value += ((seasonState.autumnHere || 0) - groundU.autumn.value) * 0.02; // leaves gather and melt away slowly
  scene.fog.color.copy(cur.horizon);
  // (in a blossom grove the distance is violet against the pink sky: the far cliffs and the peak of the owner's picture, `#8780b8`)
  { const g = smooth(0.06, 0.8, groveAir); if (g > 0.002) { airC.set('#8f86c8'); scene.fog.color.lerp(airC.multiplyScalar(Math.min(1.7, lumOf(scene.fog.color) * 0.92 / lumOf(airC))), 0.6 * g); } }
  scene.fog.near = cur.fogNear; scene.fog.far = cur.fogFar;
  waterU.fogColor.value.copy(cur.horizon);
  waterU.fogGlow.value.copy(cur.glow); waterU.fogSun.value.copy(sunDir);
  waterU.lampAmt.value = cur.eve; lightSea(neonU.value * (1 - wx.rain * 0.5), player.x, player.z); // (on some coasts the surf glows by night)
  if (world.bloomMesh) world.bloomMesh.material.emissiveIntensity = 1 + cur.eve * 4; // lilies glow softly at night
  waterU.fogNear.value = cur.fogNear; waterU.fogFar.value = cur.fogFar;
  waterU.deep.value.copy(cur.deep); waterU.shallow.value.copy(cur.shallow);
  waterU.sunDir.value.copy(lightDir);
  // (the glints on the water are the sun's or the moon's own: none where clouds or fog hide it, as the sky does, world/skyclouds.js, and none on a night without a moon)
  wxU.shine.value = solar.disc * (1 - smooth(0.35, 0.75, wx.cloud)) * (1 - 0.8 * wx.rain) * Math.exp(-2 * wx.fog);
  waterU.sunColor.value.copy(waterLight.copy(cur.light).multiplyScalar(clamp(cur.lightI * 1.3, 0.45, 1.3) * solar.disc * (1 - smooth(0.35, 0.75, wx.cloud)) * Math.exp(-1.2 * wx.fog * wx.fog / Math.max(lightDir.y, 0.04))));
  waterU.uIceLight.value = (0.3 + 0.7 * Math.max(cur.day, 0.08)) * (1 - wx.cloud * 0.25);
  waterU.uLight.value = 0.3 + 0.7 * Math.max(cur.day, 0.1);
  sun.color.copy(cur.light); sun.intensity = cur.lightI;
  snowLitU.value = cur.day * (1 - 0.65 * smooth(12, 38, solar.sunElev)); // (core/materials.js: snow under a low sun is white, not grey)
  hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGround); hemi.intensity = cur.hemiI;
  ambient.intensity = cur.amb;
  tintClouds(cur.cloud, cur.glow, sunDir, camera.position);
  lampMat.emissiveIntensity = cur.eve * 1.6;
  lightTrailside(cur.eve); lightPathside(cur.eve);
  if (lampGlows.length) lampGlows[0].material.opacity = cur.eve * 0.75; // the lamps share one glow material
  lampGlows.forEach((g) => { g.visible = cur.eve > 0.02; });
  const ffAmt = Math.max(seasonState.bugs, seasonState.enchantedHere || 0); // (the enchanted wood has its fireflies in any season)
  ffMat.opacity = cur.eve * 0.95 * (1 - wx.rain) * (1 - wx.snow * 0.8) * ffAmt;
  fireflies.visible = cur.eve > 0.02 && ffAmt > 0.05;
  const showBf = cur.day > 0.5 && seasonState.bugs > 0.5 && wx.rain < 0.2 && wx.snow < 0.3 && wx.fog < 0.6 && wx.storm < 0.1;
  butterfliesOut = showBf; setButterflyCountry(moodW); // (their kinds and numbers by the country)
  // pollen glints in clear daylight, most of all in low golden sun
  const pollenAmt = cur.day * (1 - wx.rain) * (1 - wx.snow) * (1 - wx.fog * 0.8) * (1 - wx.cloud * 0.6) * (0.3 + 0.7 * seasonState.bugs);
  gradeOfPlace();
  pollenMat.color.copy(moteC); pollenMat.size = moteSize; // (the country's motes: seeds, dust, glitter, spores, embers)
  pollenMat.opacity = Math.min(1, pollenAmt * (0.45 + 0.35 * (1 - smooth(10, 40, solar.sunElev))) * moteAmt * (post.moteShare === undefined ? 1 : post.moteShare));
  pollen.visible = pollenAmt > 0.03;
  birds.visible = cur.day > 0.25 && wx.rain < 0.3 && wx.snow < 0.3 && wx.storm < 0.1;
  birdMat.color.copy(cur.hemiGround).multiplyScalar(0.55); // silhouettes, a little lifted by the haze
  post.bloom = smooth(0.2, 0.8, cur.eve) * (1 - wx.fog * 0.6);
  // sunbeams when the sun is on screen (or just off it), strongest when it is low
  sunScreen.copy(sunDir).multiplyScalar(500).add(camera.position).project(camera);
  const onScreen = sunScreen.z < 1 && Math.abs(sunScreen.x) < 1.4 && Math.abs(sunScreen.y) < 1.4;
  post.rays = onScreen ? cur.day * (1 - wx.cloud * 0.85) * (1 - wx.fog) * (1 - wx.rain) * (0.45 + 0.55 * (1 - smooth(8, 35, solar.sunElev))) * (1 - smooth(1.0, 1.4, Math.max(Math.abs(sunScreen.x), Math.abs(sunScreen.y)))) : 0;
  post.sunPos.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5);
  post.raysTint.copy(cur.glow).lerp(cur.light, 0.4);
  lightInWood();
  const falls = weatherSaid(), season = seasonSaid();
  setClockLabel(`${timeCtl.hour < DAWN ? 'Night' : 'Day'} ${dayNow()} · ` + formatHour(timeCtl.hour) + (timeCtl.live ? '' : ' · held') + (season ? ' · ' + season : '') + (falls ? ' · ' + falls : '')); // (after midnight it is the night of the same day: systems/clock.js. "Day 34, 2:10 AM" looked like a clock that had stopped)
}
let season = '', other = '', otherS = 0;
/** The season's name where you are. From the air it has to hold for some seconds: it turned over three times in twenty. */
function seasonSaid() {
  const now = seasonState.nameHere || ''; if (now === season || !(aloft() || swift())) { season = other = now; return season; }
  if (now !== other) { other = now; otherS = clock.elapsed; } if (clock.elapsed - otherS > 8) season = now; return season;
}

// ── The frame ──
function safe(name, fn) {
  try { fn(); } catch (e) { reportProblem(name, e); }
}
function runHooks(list, name, ...args) {
  for (let i = list.length - 1; i >= 0; i--) {
    try { list[i](...args); } catch (e) { reportProblem(name, e); list.splice(i, 1); }
  }
}
let actionTimer = 0;
const sunAim = new THREE.Vector3();
export function tick(dt) {
  travel(player.x, player.z); // (core/fold.js: over an edge of the sheet the ball is laid flat on?)
  clock.elapsed += dt;
  timeU.value += dt * (reduceMotion ? 0.35 : 1) * (1 + wx.wind * 0.7);
  waterU.uTime.value = clock.elapsed * (reduceMotion ? 0.4 : 1);
  skyU.uTime.value = waterU.uTime.value;
  safe('weather', () => updateWeather(dt, { hour: timeCtl.hour, sunElev: solar.sunElev, center: player }));
  safe('time', () => { advanceTime(dt, player.x, player.z); applySky(); });
  safe('player', () => {
    const x = player.x, z = player.z; updatePlayer(dt, updatePetting);
    // (straight on over the ball: the sheet's own straight lines bend a little)
    const dx = player.x - x, dz = player.z - z; if ((dx || dz) && Math.abs(dx) + Math.abs(dz) < 100) { const d = drift(x, z, dx, dz); camState.yaw -= d; player.rot -= d; }
  });
  safe('places', () => updateAnchor(dt));
  safe('lake life', () => updateLifeLake(dt, player.x, player.z));
  safe('camera', () => updateCamera(dt, player));
  audio.listener.x = camera.position.x; audio.listener.z = camera.position.z; audio.listener.yaw = camState.yaw;
  safe('animals', () => { for (const a of animals) updateAnimal(a, dt, clock.elapsed); separateAnimals(); });
  safe('ambient', () => updateAmbientLife(dt, clock.elapsed, camTarget, cur.day, wx.wind));
  safe('butterflies', () => updateButterflies(dt, clock.elapsed, camTarget, butterfliesOut));
  safe('critters', () => updateCritters(dt, player, moodW, cur.day * (1 - wx.rain * 0.7) * (1 - wx.storm), seasonState.moodHere || moodW));
  // mist in the hollows: on the heath and over the swamp, a little in the north and lush country; thickest at dawn and dusk
  safe('tarns', () => updateTarns(player.x, player.z)); // (the upland lakes round you: step 9)
  safe('mist', () => updateMist(dt, clock.elapsed, player.x, player.z, ((moodW.heath || 0) * 0.85 + (moodW.swamp || 0) + (moodW.tundra || 0) * 0.3 + (moodW.lush || 0) * 0.15 + (moodW.enchanted || 0) * 0.4) * (0.45 + 0.55 * (1 - smooth(4, 30, solar.sunElev))) * (1 - wx.rain * 0.5) + (seasonState.mistyHere || 0) * 0.6, scene.fog.color, wx.wind, seasonState.mistyHere || 0));
  safe('footprints', () => updateFootprints(dt, walkersNow(), wx.cover > 0.35 || (seasonState.moodHere && seasonState.moodHere.snow > 0.45), bareSand, wx.snow, sunDir)); // (on foot on the ground; footprints.js lays one each stride you cover)
  safe('effects', () => updateEffects(dt, cur.day));
  safe('precipitation', () => updatePrecip(dt, clock.elapsed, camera, cur, sunDir, solar.sunElev));
  safe('sound', () => updateBeds(dt, { nearWater: 1 - smooth(1.0, 1.9, lakeT(player.x, player.z)), day: cur.day, eve: cur.eve, rain: wx.rain, storm: wx.storm, snow: wx.snow, wind: wx.wind, bugs: seasonState.bugs, moods: moodW, birds: doom.stage < 4 })); // (moods: each country's own bed and voices, step 2)
  runHooks(hooks.frame, 'a feature', dt, clock.elapsed, camera);
  sky.position.copy(camera.position);
  updateSkyClouds(dt, camera.position, wx.wind, 0.18 + wx.cloud * 0.95, cur.cloud, cur.top, cur.horizon, cloudsOfPlace(), cloudsAt.jump);
  safe('cherry petals', () => updateCherryPetals(clock.elapsed, camera.position, wx.wind, wx.rain));
  sunAim.set(camTarget.x, camTarget.y - 1.55, camTarget.z);
  placeSun(sunAim, lightDir);
  if (TREE_REACH.value < Infinity) TREE_REACH.value = cardsFrom(MODEL_FAR, renderer.domElement.height); // (the grown trees give way to their cards where those look as good)
  safe('detail', () => updateDetail(camera, camTarget));
  safe('grass', () => { updateGrassMap(camera.position.x, camera.position.z); updateShoreline(); });
  updateAtmosphere(camera, sunDir, cur.glow, 1, withLights(withLamp(lampSpots), waterU.lampW.value), cur.eve);
  aimShadows(cur.day);
  // haze pooling in the low ground (step 4): by country (most on the heath, over the swamp and by the sea, little in the
  // clear snow), thicker in the low sun of morning and evening and in fog; its base 8 m below where you stand, so the
  // valleys below you fill and the hilltops stand clear. Medium and up; on Low the plain sun-tinted haze.
  { const g = (k) => moodW[k] || 0, low = 1 - smooth(4, 30, solar.sunElev);
    const dens = (0.0015 + g('heath') * 0.006 + g('swamp') * 0.009 + g('lush') * 0.003 + g('coast') * 0.004 + g('cliffs') * 0.003 + g('enchanted') * 0.005 + g('tundra') * 0.002 + g('desert') * 0.0015 - g('snow') * 0.001 + (seasonState.mistyHere || 0) * 0.012) * (1 + low * 1.5) * (1 + wx.fog * 2) * (1 - wx.rain * 0.3);
    setHeightHaze(Math.max(0, dens), 0.3 + 2.7 * wx.fog, (aloft() ? landUnder : heightAt)(player.x, player.z) - 8, hazeOn !== false, cloudSea.amt); } // (from the air by the tiles that are made: to ask the land itself, its trails and all, held the picture up for half a second now and then)
  actionTimer -= dt;
  if (actionTimer <= 0) { actionTimer = 0.1; safe('prompts', () => renderPrompts(evaluateActions())); }
  updateHud(dt);
}
function renderNow() {
  drawSkyClouds(renderer, camera, lastPicture());
  renderFrame(quality.opts.effects);
}

/**
 * A report of how things stand, for the `report` command (features/commands.js): the view as it is
 * drawn just now (a PNG, as a data URL; the game's own picture, without the interface over it) and
 * everything there is to say about where you are and what the game is doing.
 */
function makeReport() {
  const m = window.__meadow, x = player.x, z = player.z, gl = renderer.getContext();
  let gpu = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { gpu = 'unknown'; }
  const part = (fn) => { try { return fn(); } catch (e) { return 'failed: ' + e.message; } };
  renderNow(); // (drawn afresh, so the picture can be read back at once)
  const picture = part(() => canvas.toDataURL('image/png'));
  const info = {
    made: new Date().toISOString(), address: location.href, seed: WORLD.seed, seedText: worldSeedText,
    you: part(() => ({ x: +x.toFixed(2), z: +z.toFixed(2), y: +player.y.toFixed(2), facing: +player.rot.toFixed(3), ground: +groundAt(x, z).toFixed(2), slope: +slopeAt(x, z).toFixed(2), walkable: walkable(x, z), fromHome: Math.round(Math.hypot(x - HOME.x, z - HOME.z)), activity: activity.current, mode: player.mode || null, seat: player.seat ? player.seat.name : null, onFloor: !!player.floor, skating: !!player.skating, moving: +player.move.toFixed(2) })),
    moves: part(() => { const v = movesView(); return { mode: v.mode, vy: +v.vy.toFixed(2), speed: +v.speed.toFixed(2), landing: v.landing, rolling: v.rolling }; }),
    camera: part(() => ({ yaw: +camState.yaw.toFixed(3), pitch: +camState.pitch.toFixed(3), dist: +camState.dist.toFixed(2), x: +camera.position.x.toFixed(1), y: +camera.position.y.toFixed(1), z: +camera.position.z.toFixed(1), far: camera.far })),
    time: part(() => ({ day: dayNow(), hour: +wrap24(timeCtl.hour).toFixed(2), shown: formatHour(timeCtl.hour), live: timeCtl.live, period: periodName(timeCtl.hour) })),
    weather: part(() => ({ type: wx.type, auto: wx.auto, wind: +wx.wind.toFixed(2), wet: +wx.wet.toFixed(2) })),
    season: part(() => Object.assign({}, seasonState, { mapWeather: undefined })),
    here: part(() => hereText()),
    place: part(() => { const c = continentAt(x, z), L = latitudeAt(x, z), lake = lakesNear(x, z, 600)[0]; return { continent: c ? c.name : null, belt: beltOf(L), latitude: +L.toFixed(3), sea: +seaAt(x, z).toFixed(3), climate: m.climate(x, z), biomes: m.biomes(x, z), biome: m.biomeAt(x, z), river: !!riverNear(x, z), nearestLake: lake ? { name: lake.name, far: Math.round(Math.hypot(lake.x - x, lake.z - z)), frozen: !!lake.frozen } : null }; }),
    about: part(() => ({ landmarks: landmarksView().map((l) => ({ kind: l.kind, name: l.name, far: Math.round(Math.hypot(l.x - x, l.z - z)) })), actions: evaluateActions().map((a) => a.id) })),
    carried: part(() => ({ pack: pack.packView().filter(Boolean).map((it) => `${it.type}${it.key !== null && it.key !== undefined ? ':' + it.key : ''} x${it.n}${it.held ? ' (held)' : ''}`), glider: gliderView().has })),
    travel: part(() => { const w = waypointsView(); return { stonesRead: w.read.length, tracking: w.track, placesFound: foundView().length, mapCells: mapView().cells, mapKm2: +(mapView().cells * 32 * 32 / 1e6).toFixed(2) }; }),
    drawing: part(() => ({ fps: Math.round(quality.fps), quality: quality.level, setting: quality.setting, options: quality.opts, scale: quality.scale, pixelRatio: quality.dpr, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, ground: groundStats(), wilds: wildStats(), objects: m.objects() })),
    debug: { tickRate: clock.rate, frozen: clock.frozen, walkSpeed: clock.walk, landNumber: store.gen, typed: typed.slice(-20), problems: problems.slice() },
    machine: { screen: `${window.innerWidth}x${window.innerHeight}`, devicePixelRatio: window.devicePixelRatio, canvas: `${canvas.width}x${canvas.height}`, gpu, browser: navigator.userAgent, touch: matchMedia('(pointer: coarse)').matches, language: navigator.language },
  };
  return { picture, info };
}

let last = performance.now();
function frame(now) {
  const real = (now - last) / 1000;
  const dt = clamp(real, 0, 0.05);
  last = now;
  // (the opening is over everything: the world stands still and is not drawn, but the land goes on being made ready)
  if (covered()) { updateGround(camera.position.x, camera.position.z); pumpGround(4); updateWilds(camera.position.x, camera.position.z); updateFarWoods(camera.position.x, camera.position.z, 6); tendShaders(camera); requestAnimationFrame(frame); return; }
  // (the game's own time: as real time, unless a debug command has it faster, slower, frozen or stepping;
  // run faster, it is taken in steps no longer than a real frame's, so nothing moves too far at once)
  if (clock.frozen) { if (clock.steps > 0) { clock.steps--; tick(1 / 60); } else tick(0); }
  else if (clock.rate === 1) tick(dt);
  else { const n = Math.max(1, Math.ceil(clock.rate)); for (let i = 0; i < n; i++) tick(dt * clock.rate / n); }
  // (before drawing: a resolution change resizes the canvas, which clears it, so it must be redrawn at once
  // in the same frame; done after drawing, the cleared canvas would be shown for a frame as a black flicker)
  tickQuality(clamp(real, 0, 0.5));
  // the ground: choose the tiles round the camera, and spend a few milliseconds making new ones
  const far = Math.max([1900, 3200, 3600][quality.opts.view === undefined ? 1 : quality.opts.view], Math.ceil(landReach() * 1.15 / 100) * 100); if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); } // (the view distance setting; from high up, as far as there is land to be seen)
  updateGround(camera.position.x, camera.position.z, camTarget);
  pumpGround(3);
  updateWilds(camera.position.x, camera.position.z);
  updateFarWoods(camera.position.x, camera.position.z, quality.fast || travelling() ? 12 : groundStats().queued ? 1 : 3); // (more while a screen hides it: the start's, or a journey's)
  updateWater(camera.position.x, camera.position.z);
  updateRivers(camera.position.x, camera.position.z);
  updateCrossings(camera.position.x, camera.position.z);
  updateTrailside(camera.position.x, camera.position.z);
  updatePathside(camera.position.x, camera.position.z); // (fences and lantern posts along the trails)
  updateTrailStones(camera.position.x, camera.position.z);
  updateLakeLife(camera.position.x, camera.position.z);
  renderNow(); keepShaders(anyPanelOpen);
  requestAnimationFrame(frame);
}
advanceTime(0, player.x, player.z);
applySky();
updatePlayer(0, updatePetting);
updateCamera(0, player);
updateDetail(camera, camTarget);
const ground = groundComes(camera.position.x, camera.position.z); // (what is still missing of it: made beside the page while the shaders are waited for)
updateWater(camera.position.x, camera.position.z, true); updateRivers(camera.position.x, camera.position.z, true); // (at once, or whoever comes back aboard sits on bare sand for a moment: frame by frame the sea takes a second or two)
renderer.shadowMap.needsUpdate = true;
rehearse(camera); await Promise.all([shadersReady(), ground]); // (all the shaders of the first picture, side by side: core/ahead.js)
settleGround(camera.position.x, camera.position.z);
updateGrassMap(camera.position.x, camera.position.z);
renderer.shadowMap.needsUpdate = true;
renderNow();
askRest();
loadingFinished();
quality.fast = true; // tune quickly while the start screen is up
loadingDone((how) => { quality.fast = false; if (!how.plain) arrive(how); if (downHere) setTimeout(() => toast(downHere, 7), 3500); if (landChanged) setTimeout(() => { toast('The world has changed since you were last here: a round planet 80 km about, with lands and seas of its own. Your map, places and survey stones start afresh; what you carry and your journals are kept.', 12); saveSoon(); }, 6500); }); // (after the welcome's own line)
requestAnimationFrame(frame);

// A small handle for automated tests and the debug panel.
window.__meadow = {
  get undergrowth() { return world.undergrowth; }, trees: () => treeSpots, get shrine() { return world.shrine; }, get shrineStands() { return world.shrineStands; }, blockedAt: (x, z) => obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r), tick, player, animals, activity, wx, timeCtl, seasonState, store, camState, fire, quality, audio, moonDir, sunDir, solar, rng, get renderer() { return renderer; },
  actions: () => evaluateActions().map((a) => ({ id: a.id, key: a.key, label: a.label(), disabled: !!(a.disabled && a.disabled()) })),
  fishing: fishingState, fishingInfo, ducks: duckState, season: seasonNow, photoSaves: photoSaveCount, flowers: flowerView, pets: petsView, fetch: fetchView, friend: friendView, get friendSt() { return friend && friend.st; }, toast,
  geo: { get lakePoint() { return lakePoint; }, lakeT, riverNear, walkable, dockAt, dockDir, onDock, FIRE_SPOT, BENCH_SPOT, height, heightAt, bench: () => seats.find((s) => s.name === 'bench') }, // (lakePoint: whichever lake the landmarks stand at)
  seed: WORLD.seed,
  backpack: backpackView,
  found: foundView, landmarks: landmarksView,
  /** The backpack's contents and the ways to change them (systems/pack.js). */
  pack: { view: pack.packView, add: pack.add, addItem: pack.addItem, take: pack.take, count: pack.count, hold: pack.hold, held: pack.held, fish: () => pack.units('fish').map((u) => ({ id: u.key, cm: u.unit })) },
  compass: compassView,
  /** The map (ui/map.js): how it stands, and what of the land is explored. */
  get map() { return mapView(); },
  /** Survey stones (features/waypoints.js, survey.js): those read, the points you can travel to, those not read about you; and a way to travel to a point. */
  get waypoints() { return waypointsView(); }, travelToPoint, track,
  journey: { start: startJourney, get view() { return journeyView(); }, points: journeyPoints, stop: stopJourney, skip: skipJourney, moment: journeyMoment },
  /** Jumping, climbing, sliding, gliding (characters/moves.js): how it stands, and Space. */
  /** Run a debug command as typed (ui/console.js). */
  command: runCommand,
  get moves() { return movesView(); }, get glider() { return gliderView(); }, jump: pressJump, dropFrom, MOVES,
  /** The machine you are on, and those that stand about the world (systems/ride.js). */
  get ride() { return rideView(); }, machines: machinesView, lights: lightsView,
  /** What you need, what you gather and build, what is coming, what to do now, how the rocket stands. */
  get needs() { return needsView(); }, get gather() { return gatherView(); }, get comeUpon() { return comeUponView(); }, get wayTalk() { return wayTalkView(); }, get around() { return aroundView(); }, get others() { return othersView(); }, built, doom, rock: rockSeen, meteors: meteorView, get goals() { return goalsView(); }, get rocket() { return rocketView(); }, get landed() { return landedView(); }, get beds() { return bedsView(); }, lamp: lampView,
  /** The year: hold it at a phase (0 midwinter .. 0.5 midsummer; null lets it run), and how it is now. */
  year: { hold: holdPhase, get state() { return Object.assign({}, seasonState, { mapWeather: undefined }); } },
  /** The home lake's middle, and where you first arrive beside it. */
  get home() { return { x: HOME.x, z: HOME.z, r: HOME.R0, rmax: HOME.rmax }; }, get spawn() { return { x: SPAWN.x, z: SPAWN.z }; },
  /** Lakes: those about you, the ones with water drawn just now, and a way to go to one or to any spot. */
  lakes: lakesAbout, waterLakes, visitLake, travelTo,
  /** Lake life: the lake the creatures are at, and the reeds and lilies drawn just now. */
  life: () => Object.assign({ lake: lifeLake.id }, lifeStats),
  lakeLife: (id) => { const L = lakesNear(player.x, player.z, 6000).find((q) => q.id === id); if (!L) return null; const l = lifeOf(L); return { reeds: l.reeds.length, heads: l.heads.length, pads: l.pads.length, blooms: l.blooms.length, key: JSON.stringify([l.reeds, l.pads].map((list) => list.map((it) => [it.x, it.z, it.s]))) }; },
  /** The landmarks: which lake they stand at, what it has, the settled lakes about, and a way to send them to one. */
  anchor: anchorId, get kit() { return Object.assign({}, KIT); }, settled: settledAbout,
  moveAnchor: (id) => { const L = lakesNear(player.x, player.z, 6000).find((q) => q.id === id); return !!L && moveAnchor(L); },
  /** What the scene holds besides the ground's own pooled tiles (which fill up once and are then reused), and the lists things are registered in. */
  // (the biomes' buildings are left out: each kind's copies are made the first time one is needed, then reused)
  counts: () => { let n = 0; const walk = (o) => { if (o.userData.pooledLandmark) return; n++; o.children.forEach(walk); }; walk(scene); return { objects: n - groundStats().parts, obstacles: obstacles.length - landmarkBlocks(), seats: seats.length - landmarkSeats() }; },
  /** The climate at a spot: how much snow lies, how parched, how lush, how much of a blossom grove (each 0..1). */
  climate: (x, z) => { const wet = moistAt(x, z), cold = coldAt(x, z, height(x, z)); return { snow: snowOf(snowCold(cold, wet)), cold, wet, dry: dryOf(wet), lush: lushOf(wet), grove: groveAt(x, z) }; },
  // the ground's tiles: what is loaded, and ways to bring it up to date without waiting for frames
  ground: { stats: groundStats, update: updateGround, pump: pumpGround, settle: settleGround },
  // the trees beyond the valley: what is loaded, a way to bring it up to date, and one square's trees
  /** The shrine sites within `r` metres of you (the shrine stands at `shrine`, one of them). */
  shrines: (r = 1500) => shrineSitesNear(player.x, player.z, r), rawHeight,
  seaShown, seaDrawnAt, glowCoast, riversShown, riversView, crossingsShown, trailsideShown, lanternSpots,
  wild: () => wildView(),
  trailStones: () => trailStonesShown(),
  characters: () => ({ heroShown: hero.root.visible, friendShown: !!(friend && friend.k && friend.k.root.visible) }),
  countries: (x = player.x, z = player.z) => nearestCountries(x, z),
  /** The moods of the country at a spot (each 0..1; with the grove's air they sum to 1), and the air as it is now (docs/beauty-and-discovery.md step 1). */
  moods: (x = player.x, z = player.z) => moodsAtSpot(x, z), air: () => ({ horizon: '#' + scene.fog.color.getHexString(), rgb: [scene.fog.color.r, scene.fog.color.g, scene.fog.color.b], // (rgb: the haze can be brighter than white in a channel, and the hex string then wraps)
    near: scene.fog.near, far: scene.fog.far, weights: Object.assign({}, moodW) }),
  camView, // (step D: how far the camera has come to rest)
  /** Arriving (features/arrival.js), and the days (systems/clock.js). */
  arrival: { view: arrivalView, arrive }, days: { get now() { return dayNow(); }, get left() { return daysLeft(); }, set: setDays },
  herd: { view: herdView, at: herdAt }, whales: { view: whaleView, call: callWhale, coast: whaleCoast }, stag: { view: stagView, call: callStag, country: stagCountry }, butterflies: butterflyView, critters: critterView, mist: mistView, sunShafts: sunShaftsView, shore: shoreView, footprints: footprintsView, heightHaze: heightHazeView, tarns: { view: tarnsView, near: tarnsNear, depth: tarnDepth }, discovery: { view: discoveryView, heard: heardOf, card: showCard }, menu: menuView, rare: (x, z) => rareAt(x, z), rareNear: (x, z, r) => rarePlacesNear(x, z, r), held: () => solar.held || 0, grade: () => ({ on: post.grade, sat: post.sat, con: post.con, lift: '#' + post.lift.getHexString(), gain: '#' + post.gain.getHexString(), mote: '#' + moteC.getHexString() }), grass: grassView, ripples: rippleView,
  wilds: { stats: wildStats, beyond: farWoodsStats, growBeyond: updateFarWoods, settle: settleWilds, square: growSquare, rocks: (ix, iz) => growRocks(ix, iz, growSquare(ix, iz)), logs: (ix, iz) => growLogs(ix, iz, growSquare(ix, iz)), small: (ix, iz) => growSmall(ix, iz, growSquare(ix, iz)), middle: (ix, iz) => { const t = growSquare(ix, iz); return growMiddle(ix, iz, t, growRocks(ix, iz, t)); }, middleView: middleLayerView, pathside: pathsideView, picks: growPicks, picksNear, biome: growBiome,
    /** The small things to come upon (world/curios.js): those about you, one square's, the nearest of a kind, the kinds and their triangles. */
    curios: curiosView, curio: curioOf, nearestCurio, curioKinds: CURIO_KINDS, curioTris },
  /** The biomes at a spot (core/biome.js): their weights, and the strongest. */
  biomes: (x, z) => biomesAt(x, z, height(x, z)), biomeAt: (x, z) => biomeAt(x, z, height(x, z)),
  shaders: shadersView, // (those built beside the page: core/ahead.js)
  /** How many objects the scene holds (it must not creep up as you travel). */
  objects: () => { let n = 0; scene.traverse(() => { n++; }); return n; },
  hour: () => wrap24(timeCtl.hour),
};
if (debug) import('./debug.js').then((m) => m.initDebug(window.__meadow)).catch((e) => console.error(e));

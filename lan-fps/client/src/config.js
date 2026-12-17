// ALL gameplay numbers live here. Shared by the server (rules) and the client (HUD, animations, sounds).
// No three.js imports, so Node can load it too.
export const CONFIG = {
  player: {
    maxHp: 100,
    regenDelay: 5,          // seconds without taking damage before regen starts
    regenPerSec: 8,         // slow regen
    spawnProtect: 3,        // seconds of invulnerability after spawning
    endProtectOnFire: true, // firing a shot ends spawn protection early
    respawnMs: 3000,
    eye: 1.6,
    headR: 0.25, headY: 1.55,               // head sphere (standing)
    bodyR: 0.35, bodyY0: 0.35, bodyY1: 1.3, // body capsule (vertical segment + radius), standing
    walkSpeed: 6,           // m/s
    slide: {
      speed: 10,            // m/s at the start of a slide, fades out over `time`
      endSpeed: 2.5,        // m/s at the very end
      time: 0.9,            // seconds a slide lasts
      cooldown: 1.2,        // seconds after a slide ends before the next one
      eye: 1.0, height: 1.0, // camera height and collision height while sliding
      headY: 0.95, bodyY1: 0.7, // hitbox while sliding (what the SERVER uses; head is lower, so you are a smaller target)
      minSpeed: 3,          // you must be moving at least this fast to start a slide
    },
  },
  range: 100,              // max ray length (m)
  originMaxOffset: 2.0,    // how far (m) the client's reported eye may be from the server's last known position
  spread: { recoverTime: 0.3, heatMax: 1.5 }, // heat (extra degrees) from sustained fire, decays to 0 in recoverTime
  // The ONE gun. (Later: replace buildGun() in viewmodel.js and gunMesh() in remote.js with your .glb model.)
  weapon: {
    name: 'Rifle', auto: true, rpm: 600, dmg: 22, headMult: 2.0,
    mag: 30, reserve: 120, reload: 2.2,
    spread: { stand: 0.5, move: 1.5, air: 3.0, slide: 2.0 }, heatPerShot: 0.12, // degrees (cone half-angle)
    falloff: { start: 30, end: 70, min: 0.7 },
    recoil: { pitch: 0.012, yaw: 0.004 },   // radians of camera kick per shot (visual only)
    ads: {
      time: 0.16,           // seconds to aim down sights
      fovMult: 0.65,        // camera FOV is multiplied by this when fully aimed (smaller = more zoom)
      spreadMult: 0.35,     // spread is multiplied by this while aimed (server-side)
      speedMult: 0.65,      // walking speed multiplier while aimed
      recoilMult: 0.6,      // camera kick multiplier while aimed
    },
  },
};

// ALL gameplay numbers live here. Shared by the server (rules) and the client (HUD, animations, sounds).
// No three.js imports, so Node can load it too.
export const CONFIG = {
  player: {
    maxHp: 100,
    regenDelay: 4,          // seconds without taking damage before regen starts
    regenPerSec: 4,         // health restored per second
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
  // Match options (the lobby lets players pick one of each; 0 minutes = no time limit)
  match: { timeMinutes: [0, 3, 5, 10], defaultTime: 5, scoreLimits: [10, 20, 30], defaultScore: 20 },
  // Guns: each player picks ONE before the match and can only use that gun until they die (then keep it or change it).
  // Change any number here: damage, rpm, spread (degrees), range falloff (m), pellets (shotgun fires several rays per shot).
  defaultWeapon: 'rifle',
  weapons: {
    rifle: {
      id: 'rifle', name: 'Rifle', desc: 'Balanced, good at all ranges', auto: true, rpm: 600, dmg: 22, headMult: 2.0, pellets: 1,
      mag: 30, reserve: 120, reload: 2.2, len: 1.0,
      spread: { stand: 0.5, move: 1.5, air: 3.0, slide: 2.0 }, heatPerShot: 0.12,
      falloff: { start: 30, end: 70, min: 0.7 },
      recoil: { pitch: 0.012, yaw: 0.004 },
      ads: { time: 0.16, fovMult: 0.65, spreadMult: 0.35, speedMult: 0.65, recoilMult: 0.6 },
    },
    smg: {
      id: 'smg', name: 'SMG', desc: 'Fast fire, weak at range', auto: true, rpm: 900, dmg: 16, headMult: 1.8, pellets: 1,
      mag: 40, reserve: 160, reload: 1.8, len: 0.7,
      spread: { stand: 0.8, move: 1.8, air: 3.5, slide: 1.8 }, heatPerShot: 0.1,
      falloff: { start: 15, end: 45, min: 0.5 },
      recoil: { pitch: 0.008, yaw: 0.004 },
      ads: { time: 0.12, fovMult: 0.8, spreadMult: 0.5, speedMult: 0.8, recoilMult: 0.7 },
    },
    shotgun: {
      id: 'shotgun', name: 'Shotgun', desc: 'Deadly up close, slow reload', auto: true, rpm: 80, dmg: 12, headMult: 1.5, pellets: 8,
      mag: 6, reserve: 30, reload: 2.6, len: 0.85,
      spread: { stand: 4.0, move: 5.0, air: 6.0, slide: 4.5 }, heatPerShot: 0,
      falloff: { start: 8, end: 25, min: 0.15 },
      recoil: { pitch: 0.05, yaw: 0.01 },
      ads: { time: 0.18, fovMult: 0.85, spreadMult: 0.6, speedMult: 0.8, recoilMult: 0.7 },
    },
    sniper: {
      id: 'sniper', name: 'Sniper', desc: 'One headshot, 10 HP body shots', auto: false, rpm: 40, dmg: 90, headMult: 20,
      mag: 5, reserve: 0, reload: 3.0, len: 1.25,
      spread: { stand: 0.12, move: 1.2, air: 2.5, slide: 1.0 }, heatPerShot: 0.05,
      falloff: { start: 80, end: 100, min: 1 },
      recoil: { pitch: 0.09, yaw: 0.012 },
      ads: { time: 0.22, fovMult: 0.45, spreadMult: 0.15, speedMult: 0.55, recoilMult: 0.35 },
    },
  },
};
export const WEAPON_IDS = Object.keys(CONFIG.weapons);
export const weaponOf = id => CONFIG.weapons[id] || CONFIG.weapons[CONFIG.defaultWeapon];

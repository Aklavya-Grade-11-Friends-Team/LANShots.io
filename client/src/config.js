// ALL gameplay numbers live here. Shared by the server (rules) and the client (HUD, animations, sounds).
// No three.js imports, so Node can load it too.
export const CONFIG = {
  player: {
    maxHp: 100,
    regenDelay: 4,          // seconds without taking damage before regen starts
    regenPerSec: 4,         // slow regen
    killHeal: 25,           // health given back for every kill (never above maxHp)
    spawnProtect: 3,        // seconds of invulnerability after spawning
    endProtectOnFire: true, // firing a shot ends spawn protection early
    respawnMs: 3000,        // wait after dying; then the player presses Space to spawn
    eye: 1.55, height: 1.7, radius: 0.35,
    headR: 0.25, headY: 1.55,               // head sphere (standing)
    bodyR: 0.35, bodyY0: 0.35, bodyY1: 1.3, // body capsule (vertical segment + radius), standing
    walkSpeed: 6,           // m/s
    jumpSpeed: 8, padSpeed: 15.5, gravity: 25, // padSpeed = upward speed from a jump pad
    stepUp: 0.4,            // highest ledge (m) you can walk onto without jumping
    slide: {                // Shift while running
      speed: 10,            // m/s at the start of a slide, fades out over `time`
      endSpeed: 2.5,        // m/s at the very end
      time: 0.9,            // seconds a slide lasts
      cooldown: 1.2,        // seconds after a slide ends before the next one
      eye: 1.0, height: 1.1, // camera height and collision height while sliding
      headY: 0.95, bodyY1: 0.7, // hitbox while sliding (what the SERVER uses; head is lower, so you are a smaller target)
      minSpeed: 3,          // you must be moving at least this fast to start a slide
    },
    crouch: { eye: 1.05, height: 1.2, headY: 1.05, bodyY1: 0.8, speed: 2.8 }, // Shift while standing still (hold)
  },
  range: 150,              // max ray length (m)
  originMaxOffset: 2.0,    // how far (m) the client's reported eye may be from the server's last known position
  spread: { recoverTime: 0.3, heatMax: 1.5 }, // heat (extra degrees) from sustained fire, decays to 0 in recoverTime
  // Aim assist (settings slider 0-100 %, default 20 %). Numbers are for 100 %.
  aimAssist: { angle: 7, range: 60, slow: 0.6, pull: 4 }, // cone (degrees), max distance (m), how much the mouse slows on a target, how hard it follows
  lag: { viewDelay: 0.1, maxRewind: 0.45 }, // enemies are drawn 0.1 s in the past (smooth); the server rewinds them by the same time when you shoot (at most maxRewind)
  assistDmg: 30,           // damage you must have done to a player who is then killed by somebody else to get an assist
  multiKillSec: 4,         // kills within this time count as double / triple kill
  switchTime: 0.35,        // seconds before you can shoot after changing gun
  // Game modes: tdm = team deathmatch, ffa = everyone against everyone, gun = gun game (like ffa; every 2 kills you get the next gun)
  modes: { tdm: 'Teams', ffa: 'Solo', gun: 'Guns' },
  gunGame: { order: ['smg', 'rifle', 'shotgun', 'sniper', 'pistol'], killsEach: 2 },
  // Bots: the lobby option fills every team up to this many players. react = seconds before they shoot, error = aim error (degrees),
  // turn = degrees per second, burst = seconds they hold the trigger
  bots: { fill: [0, 1, 3, 5], default: 0, defaultSkill: 'normal', names: ['Bolt', 'Pixel', 'Turbo', 'Echo', 'Nova', 'Rusty', 'Zigzag', 'Comet', 'Bingo', 'Tango'],
    skills: { easy: { name: 'Easy', react: 0.9, error: 5, turn: 160, burst: 0.35 }, normal: { name: 'Mid', react: 0.55, error: 2.8, turn: 260, burst: 0.55 }, hard: { name: 'Hard', react: 0.3, error: 1.4, turn: 420, burst: 0.8 } } },
  // Match options (the lobby lets players pick one of each; 0 minutes = no time limit)
  match: { timeMinutes: [0, 3, 5, 10], defaultTime: 5, scoreLimits: [10, 20, 30], defaultScore: 20 },
  // Guns: each player picks ONE before the match and can only use that gun until they die (then keep it or change it).
  // Change any number here: damage, rpm, spread (degrees), range falloff (m), pellets (shotgun fires several rays per shot).
  // reserve: Infinity = never run out of spare ammo (you still have to reload).
  // recoil (degrees): up / side = kick per shot, max = the aim never climbs higher than this, recover = how fast it comes back down.
  defaultWeapon: 'rifle',
  weapons: {
    rifle: {
      id: 'rifle', name: 'Rifle', desc: 'Balanced', rpm: 600, dmg: 22, headMult: 2.0, pellets: 1,
      mag: 30, reserve: Infinity, reload: 2.2,
      spread: { stand: 0.5, move: 1.5, air: 3.0, slide: 2.0, crouch: 0.35 }, heatPerShot: 0.12,
      falloff: { start: 30, end: 70, min: 0.7 },
      recoil: { up: 0.5, side: 0.18, max: 3.5, recover: 7 },
      ads: { time: 0.16, fovMult: 0.65, spreadMult: 0.35, speedMult: 0.65, recoilMult: 0.7 },
    },
    smg: {
      id: 'smg', name: 'SMG', desc: 'Fast, close', rpm: 900, dmg: 16, headMult: 1.8, pellets: 1,
      mag: 40, reserve: Infinity, reload: 1.8,
      spread: { stand: 0.8, move: 1.8, air: 3.5, slide: 1.8, crouch: 0.6 }, heatPerShot: 0.1,
      falloff: { start: 15, end: 45, min: 0.5 },
      recoil: { up: 0.1, side: 0.05, max: 0.7, recover: 9 },
      ads: { time: 0.12, fovMult: 0.8, spreadMult: 0.5, speedMult: 0.8, recoilMult: 0.7 },
    },
    shotgun: {
      id: 'shotgun', name: 'Shotgun', desc: 'Heavy hits', rpm: 80, dmg: 12, headMult: 1.5, pellets: 8,
      mag: 6, reserve: Infinity, reload: 2.6,
      spread: { stand: 4.0, move: 5.0, air: 6.0, slide: 4.5, crouch: 3.6 }, heatPerShot: 0,
      falloff: { start: 8, end: 25, min: 0.15 },
      recoil: { up: 4.5, side: 0.8, max: 8, recover: 6 },
      ads: { time: 0.18, fovMult: 0.85, spreadMult: 0.6, speedMult: 0.8, recoilMult: 0.8 },
    },
    sniper: { // body = 90 damage (a full-health player is left on 10 HP), head = always a kill
      id: 'sniper', name: 'Sniper', desc: 'One shot', rpm: 45, dmg: 90, headMult: 3, pellets: 1, scope: true,
      mag: 5, reserve: Infinity, reload: 2.8,
      spread: { stand: 4.0, move: 6.0, air: 9.0, slide: 6.0, crouch: 3.0 }, heatPerShot: 0,
      falloff: { start: 200, end: 300, min: 1 },
      recoil: { up: 7, side: 1.0, max: 9, recover: 4.5 },
      ads: { time: 0.25, fovMult: 0.28, spreadMult: 0.02, speedMult: 0.45, recoilMult: 0.8 },
    },
    pistol: { // everybody carries it as the second gun (Q). semi = one shot per click
      id: 'pistol', name: 'Pistol', desc: 'Backup', rpm: 380, dmg: 26, headMult: 2, pellets: 1, semi: true, secondary: true,
      mag: 12, reserve: Infinity, reload: 1.4,
      spread: { stand: 0.6, move: 1.3, air: 2.6, slide: 1.4, crouch: 0.4 }, heatPerShot: 0.25,
      falloff: { start: 20, end: 45, min: 0.6 },
      recoil: { up: 1.3, side: 0.3, max: 4, recover: 9 },
      ads: { time: 0.1, fovMult: 0.8, spreadMult: 0.35, speedMult: 0.9, recoilMult: 0.75 },
    },
  },
};
export const WEAPON_IDS = Object.keys(CONFIG.weapons).filter(id => !CONFIG.weapons[id].secondary); // the guns you can choose
export const SECONDARY = 'pistol';
export const weaponOf = id => CONFIG.weapons[id] || CONFIG.weapons[CONFIG.defaultWeapon];
// Player skins: client/assets/chars/<name>.glb. The server gives every player a random one that nobody else is using.
export const SKINS = ['adventurer', 'astronaut', 'beach', 'business-man', 'casual', 'farmer', 'hoodie', 'king', 'punk', 'swat', 'woman', 'worker'];

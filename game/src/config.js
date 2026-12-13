// TIDE LEDGER — campaign table, cast, and refit economy.
// Balance rationale (no magic numbers): the tide clock is par-route
// seconds at 2.6 cells/sec walking speed, times a slack factor that
// shrinks from 2.4 on night 1 to 1.45 on night 9, plus 18s per crate
// detour the night asks for. A flooded dead end costs 6s of tide —
// about 15 cells of walking — so a wrong turn hurts but one mistake
// never ends a night. The hand-bell costs 8s: cheaper than two dead
// ends, dearer than remembering the map.

export const WALK_CELLS_PER_SEC = 3.1;
export const DEAD_END_TIDE_COST = 6;      // seconds of tide lost
export const BELL_TIDE_COST = 8;          // seconds to ring for a bearing
export const CRATE_SCORE = 150;
export const KEY_SCORE = 40;
export const SECOND_LEFT_SCORE = 10;
export const STEP_OVER_PAR_COST = 4;

// 9 nights: the market sinks a little more each night. Maze size,
// crank gates (walls that swing when you step on their crank plate),
// locked sluice doors, crates and flood speed all climb for a reason
// the player can read off this table.
export const NIGHTS = [
  { name: "THE FIRST ROB",        w: 11, h: 9,  crates: 3, gates: 0, doors: 0, slack: 2.40, flood: 0.0,
    story: "The tide (rob) takes the lower market. Sari learns the canals before dark." },
  { name: "MBOK RINI'S STALLS",   w: 13, h: 9,  crates: 3, gates: 1, doors: 0, slack: 2.25, flood: 0.0,
    story: "Mbok Rini's spice stalls stand in black water. Her crates first, then the bell." },
  { name: "THE CRANK YARD",       w: 13, h: 11, crates: 3, gates: 2, doors: 1, slack: 2.10, flood: 0.2,
    story: "Old crank gates still swing — step on a brass plate and a wall moves for you." },
  { name: "HALF THE PIER GONE",   w: 15, h: 11, crates: 3, gates: 2, doors: 1, slack: 1.95, flood: 0.35,
    story: "Half the pier is under. Pak Darma moors further out every night." },
  { name: "THE SALT WAREHOUSES",  w: 15, h: 13, crates: 3, gates: 2, doors: 2, slack: 1.85, flood: 0.5,
    story: "Salt sacks swell and burst in the warehouse rows. Keys open the sluice doors." },
  { name: "NO LAMPS ON THE CANAL",w: 17, h: 13, crates: 3, gates: 2, doors: 2, slack: 1.72, flood: 0.65,
    story: "The canal lamps drowned on Tuesday. The ledger map is the only light left." },
  { name: "THE DROWNING MARKET",  w: 17, h: 13, crates: 3, gates: 1, doors: 2, slack: 1.60, flood: 0.8,
    story: "Sari crosses the whole market while the water climbs the stall legs." },
  { name: "THE LAST WAREHOUSE",   w: 19, h: 13, crates: 3, gates: 1, doors: 2, slack: 1.52, flood: 0.95,
    story: "One warehouse still dry, one key still turning. The ferry bell sounds thin." },
  { name: "THE LAST FERRY",       w: 19, h: 15, crates: 3, gates: 1, doors: 2, slack: 1.45, flood: 1.1,
    story: "Third ring, Pak Darma casts off. Whatever is not on that boat stays with the tide." },
];
// Totals the title promises: 27 crates, 12 crank gates across 9 nights.

// Pick-1-of-3 refits between nights (18 offered over a full run:
// 8 nights cleared x 3 choices, the ledger keeps 8). Rarity drives
// how often each is offered; set bonuses reward taking a pair.
export const REFITS = [
  { id: "boots",   name: "Waxed Boots",     rare: "COMMON",   text: "Walk 18% faster through flooded cells.", set: "WATER" },
  { id: "oilskin", name: "Oilskin Coat",    rare: "COMMON",   text: "A flooded dead end costs 3s of tide, not 6s.", set: "WATER" },
  { id: "chalk",   name: "Chalk Pouch",     rare: "COMMON",   text: "+6 chalk marks every night. Marked cells never flood.", set: "LEDGER" },
  { id: "compass", name: "Brass Compass",   rare: "RARE",     text: "A gold needle always points to the ferry bell.", set: "LEDGER" },
  { id: "bell",    name: "Second Hand-Bell",rare: "RARE",     text: "Ringing for a bearing costs 3s, not 8s.", set: "LEDGER" },
  { id: "rope",    name: "Ferryman's Rope", rare: "RARE",     text: "Once a night, rope back to your last chalk mark.", set: "WATER" },
  { id: "ledger",  name: "Dry Ledger",      rare: "EPIC",     text: "The map starts 25% filled — old routes remembered.", set: "LEDGER" },
  { id: "keyring", name: "Keeper's Keyring",rare: "EPIC",     text: "Start every night with a brass sluice key.", set: "WATER" },
  { id: "lamp",    name: "Storm Lamp",      rare: "EPIC",     text: "Crates and keys glow through walls on the map.", set: "LEDGER" },
];
export const SET_BONUS = {
  WATER:  "WATER SET (2+): tide clock +12s every night",
  LEDGER: "LEDGER SET (2+): explored cells score +2 each",
};

export const RADIO = [
  ["PAK DARMA, FERRYMAN", "Bell's rung twice, Sari. Third ring, I cast off — with or without the crates."],
  ["MBOK RINI, SPICE SELLER", "The red crates are my whole dry season, child. The blue ones can swim."],
  ["PAK DARMA, FERRYMAN", "Water's at the second step of the pier. Whatever you're doing, do it walking."],
  ["SARI, TO HERSELF", "Ledger says left at the salt warehouse. Ledger has never once been wrong."],
  ["MBOK RINI, SPICE SELLER", "Chalk the corners, Sari. The tide eats footprints but it cannot eat chalk."],
  ["PAK DARMA, FERRYMAN", "I can see your lamp. Two more canals and you're on my boat."],
];

export const GRADES = [
  [9000, "S — KEEPER OF THE LEDGER"],
  [7000, "A — THE FERRY WAITS FOR YOU"],
  [5200, "B — DRY BOOTS, FULL BOAT"],
  [3600, "C — THE TIDE TOOK ITS SHARE"],
  [0,    "D — THE MARKET KEEPS THE REST"],
];

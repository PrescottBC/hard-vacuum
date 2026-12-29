// Hard Vacuum: all tunable game data lives here.
export const CELL = 2;          // metres per layout cell
export const DECK_H = 4;        // metres per deck
export const MAX_DECKS = 3;     // most floors any ship may have
export const CAPTURE_NEED = 4;  // main systems boarders must hold to force a surrender

export const FACTIONS = {
  fed: { name: 'Free Federation', short: 'Federation', prefix: 'FFS', color: '#4d9bff', hex: 0x3f8dff, enemy: 'dom' },
  dom: { name: 'United Dominion', short: 'Dominion', prefix: 'UDS', color: '#ff5348', hex: 0xff4238, enemy: 'fed' },
};

// hp: this room holds a system. key: counts as a main system for boarders (value = priority).
// domName: what the Dominion calls it. need: crew required to run it. boom: explodes when destroyed. fx: what the ship loses.
export const ROOMS = {
  bridge:   { name: 'Bridge', hp: 130, key: 5, need: 3, color: 0x8fb7e8, fx: 'Ship surrenders if this is lost' },
  engine:   { name: 'Main engines', hp: 150, key: 2, need: 2, color: 0xd98a4a, fx: 'No thrust' },
  reactor:  { name: 'Reactor', hp: 150, key: 3, need: 2, color: 0xe8d36a, fx: 'Power loss, may melt down' },
  rcs:      { name: 'Thruster control', hp: 80, need: 1, color: 0xc08a60, fx: 'Ship turns slowly' },
  coolant:  { name: 'Coolant plant', hp: 80, need: 1, color: 0x6ac7d0, fx: 'Weapons cycle slower' },
  power:    { name: 'Capacitor bank', hp: 90, need: 1, color: 0xd6c25a, fx: 'Lasers and railgun offline' },
  weapons:  { name: 'Weapons command', hp: 90, key: 2, need: 2, color: 0xd87060, fx: 'Poor accuracy, slow fire' },
  gun:      { name: 'Gunnery', hp: 90, need: 2, color: 0xc96a55, fx: 'Its cannons stop firing' },
  torp:     { name: 'Torpedo room', hp: 110, need: 2, color: 0xb86a4a, fx: 'No torpedo launches' },
  mag:      { name: 'Magazine', hp: 100, need: 1, color: 0xb05a3c, boom: 1.25, fx: 'No shells or torpedoes' },
  pd:       { name: 'Point defense control', hp: 80, need: 1, color: 0xd59a5a, fx: 'Point defense nearly blind' },
  sensors:  { name: 'Radar', hp: 70, key: 1, need: 1, color: 0x7fc6a8, fx: 'Short detection range' },
  comms:    { name: 'Communications', hp: 60, need: 1, color: 0x7fb0c6, fx: 'Cannot share radar contacts' },
  ecm:      { name: 'Electronic warfare', hp: 60, need: 1, color: 0x9f8fd0, fx: 'Torpedoes track this ship better' },
  dc:       { name: 'Damage control', hp: 90, key: 1, need: 1, color: 0xe0a04a, fx: 'Repairs at half speed' },
  life:     { name: 'Life support', hp: 90, key: 1, need: 1, color: 0x7fd08a, fx: 'Air stops circulating' },
  o2:       { name: 'Oxygen tanks', hp: 70, need: 0, color: 0x9adbe8, boom: 1, fx: 'Air reserve lost' },
  medbay:   { name: 'Medbay', hp: 70, need: 0, color: 0xe8eef0, fx: 'Wounded heal slowly' },
  boarding: { name: 'Boarding bay', domName: 'Trooper tube bay', hp: 100, need: 0, color: 0x8a93a0, fx: 'No long-range boarding' },
  hangar:   { name: 'Hangar', hp: 120, need: 0, color: 0x9aa58a, fx: 'Its fighters and bombers are stuck' },
  garden:   { name: 'Garden', domName: 'Machine hall', color: 0x6f9a5a },
  barracks: { name: 'Marine quarters', domName: 'Trooper quarters', color: 0x77806a },
  brig:     { name: 'Brig', color: 0x6f7480 },
  airlock:  { name: 'Airlock', color: 0xb8b06a },
  quarters: { name: 'Crew quarters', color: 0x8b8378 },
  mess:     { name: 'Mess hall', color: 0x9a8a70 },
  stores:   { name: 'Parts store', color: 0x7d7468 },
  corridor: { name: 'Corridor', color: 0x5a626c },
  // on the asteroid
  ops:      { name: 'Command post', hp: 100, key: 5, color: 0xc9a45a, fx: 'Whoever holds it has the base' },
  launch:   { name: 'Missile control', hp: 100, key: 5, color: 0xc07a4a, fx: 'Whoever holds it fires the missile array' },
  garage:   { name: 'Rover garage', color: 0x8a8272 },
  surface:  { name: 'Asteroid surface', color: 0x77706a },
  tunnel:   { name: 'Tunnel', color: 0x6a645e },
};

export const ROLES = {
  'Captain':            { color: 0xf2f2f2, armed: true, suit: true, officer: true, does: 'Commands the ship' },
  'Executive officer':  { color: 0xe4e4e4, armed: true, suit: true, officer: true, does: 'Second in command. Covers for a missing bridge officer' },
  'Helmsman':           { color: 0xcfe0ff, suit: true, officer: true, does: 'Flies the ship. Without them it turns slowly' },
  'Navigator':          { color: 0xb7d4f2, suit: true, officer: true, does: 'Plots courses and backs up the helm' },
  'Comms officer':      { color: 0x9fd0ea, suit: true, officer: true, does: 'Talks to the fleet. Without them it sees less' },
  'Comms tech':         { color: 0x8abfd6, does: 'Runs the radios and shares radar contacts' },
  'Weapons officer':    { color: 0xff8f7a, armed: true, suit: true, officer: true, does: 'Directs the guns and commands the marines' },
  'Engineering officer':{ color: 0xf0b45a, suit: true, officer: true, does: 'Runs power and repairs from the bridge' },
  'Fire control tech':  { color: 0xe08a74, does: 'Works out firing solutions' },
  'Radar operator':     { color: 0x8fe0c0, does: 'Finds and tracks contacts' },
  'EW operator':        { color: 0xb9a6f0, does: 'Jams incoming torpedoes' },
  'Gunner':             { color: 0xe07a5f, does: 'Aims and fires cannons' },
  'Loader':             { color: 0xb9674c, does: 'Moves shells from the magazine' },
  'Torpedo tech':       { color: 0xd0774a, does: 'Loads and launches torpedoes' },
  'PD operator':        { color: 0xe8ad6a, does: 'Runs point defense' },
  'Reactor tech':       { color: 0xf0dc6c, does: 'Keeps the reactor stable' },
  'Engineer':           { color: 0xd99a4a, does: 'Runs the main engines' },
  'Thruster tech':      { color: 0xb98a5a, does: 'Runs maneuvering thrusters' },
  'Power tech':         { color: 0xd8cc62, does: 'Charges the capacitors' },
  'Coolant tech':       { color: 0x72ccd6, does: 'Keeps weapons cool' },
  'Life support tech':  { color: 0x86d892, does: 'Keeps the air flowing' },
  'Damage control':     { color: 0xff9d2e, suit: true, does: 'Fights fires, patches holes, repairs systems, takes the dead to the furnace, and cleans up after a fight' },
  'Medic':              { color: 0xffffff, suit: true, does: 'Fetches the wounded by stretcher and treats them' },
  'Pilot':              { color: 0xc8b25a, armed: true, suit: true, pilot: true, does: 'Flies fighters and bombers. Carries a pistol' },
  'Tow pilot':          { color: 0xd8a24a, suit: true, does: 'Flies a tow-ship out to fetch wreckage and survivors' },
  'Hangar tech':        { color: 0x9fb06a, does: 'Repairs, fuels and rearms the fighters' },
  'Gardener':           { color: 0x7fb562, does: 'Grows food and keeps the garden alive' },
  'Machinist':          { color: 0xb0764a, does: 'Makes spare parts in the machine hall' },
  'Deckhand':           { color: 0xa39c90, does: 'Fills in for lost crew and relieves soldiers on the asteroid base' },
  'Cook':               { color: 0xd8c8a8, does: 'Feeds the crew, fills in when needed' },
  'Marine':             { color: 0x7f8f5a, armed: true, suit: true, marine: true, does: 'Defends the ship' },
  'Dominion Trooper':   { color: 0x7f8f5a, armed: true, suit: true, marine: true, does: 'Defends the ship' },
  'Jet Trooper':        { color: 0x3c424a, armed: true, suit: true, marine: true, assault: true, jet: true, does: 'Flies to enemy ships and cuts in through the hull' },
  'Assault marine':     { color: 0x3c424a, armed: true, suit: true, marine: true, assault: true, does: 'Boards enemy ships' },
};

export const WEAPONS = {
  cannon:  { name: 'Cannon', kind: 'kinetic', range: 680, speed: 300, dmg: 13, pen: 58, burst: 2, gap: .28, reload: 18, spread: .013, hp: 60, room: 'gun', hole: [.7, 1.2] },
  railgun: { name: 'Railgun', kind: 'kinetic', range: 1000, speed: 900, dmg: 42, pen: 165, burst: 1, gap: 0, reload: 30, spread: .005, hp: 120, room: 'power', hole: [1.3, 1.9], spinal: true },
  torpedo: { name: 'Torpedo launcher', kind: 'torpedo', range: 950, speed: 85, dmg: 85, pen: 80, burst: 2, gap: .7, reload: 50, hp: 70, room: 'torp', ammo: 12, hole: [2.4, 3.4] },
  laser:   { name: 'Laser', kind: 'laser', range: 640, dmg: 40, burn: 2.2, reload: 13, hp: 55, room: 'power' },
  // fires only straight out from the side, and every one on that side fires together
  broadside: { name: 'Broadside laser', kind: 'laser', range: 480, dmg: 54, burn: 2, reload: 14.5, hp: 70, room: 'power', arc: .5, volley: true },
  pd:      { name: 'Point defense', kind: 'pd', range: 190, reload: .16, hp: 35, room: 'pd' },
};

// Small craft. crew = pilots needed, load = attack runs before rearming.
export const CRAFT = {
  fighter: { name: 'Fighter', crew: 1, hp: 18, speed: 68, turn: 2.1, fuel: 80, rearm: 16, gun: { name: 'Fighter guns', kind: 'kinetic', range: 170, speed: 420, dmg: 4.6, pen: 52, spread: .02, hole: [.3, .5], small: true } },
  bomber:  { name: 'Bomber', crew: 2, hp: 35, speed: 46, turn: 1.2, fuel: 110, rearm: 30, load: 2, bomb: { name: 'Heavy torpedo', kind: 'torpedo', range: 300, speed: 92, dmg: 72, pen: 84, hole: [1.8, 2.8] } },
};

// The two little tow-ships every carrier keeps: hold wreckage on a line, seats for survivors, seconds to rebuild a lost one, to mend a wrecked craft, and before coming in
export const TUG = { count: 2, hp: 14, speed: 34, seats: 4, range: 620, rebuild: 60, shift: 90, fix: { fighter: 45, bomber: 65 } };

// Layouts run stern to bow. n = length and d = room depth in cells.
// F = one room across the full beam, P / S = port and starboard rooms along a central corridor.
const seg = (n, d, P, S) => ({ n, d, P, S }), full = (n, d, F) => ({ n, d, F });
// core = a room buried amidships: passages run all the way round it, so no wall of it touches the hull.
const core = (n, d, C) => ({ n, d, C });
export const CLASSES = {
  corvette: {
    name: 'Corvette', hull: 1600, armor: 38, speed: 21, accel: 5, turn: .34, standoff: 300, main: 1,
    decks: [
      { name: 'Lower deck', x0: 0, segs: [full(6, 3, 'engine'), seg(6, 3, [['reactor', 6]], [['mag', 3], ['life', 3]]),
        core(6, 3, 'bridge'), seg(4, 3, [['airlock', 4]], [['airlock', 4]]), full(4, 1.6, 'torp')] },
      { name: 'Upper deck', x0: 4, segs: [seg(6, 2.2, [['dc', 3], ['rcs', 3]], [['quarters', 2], ['brig', 2], ['o2', 2]]),
        seg(6, 2.2, [['power', 3], ['pd', 3]], [['medbay', 3], ['barracks', 3]]), seg(4, 2.2, [['sensors', 4]], [['weapons', 4]]), full(4, 1.6, 'gun')] },
    ],
    lifts: [[0, 7, 'ladder'], [0, 10, 'lift'], [0, 18.5, 'ladder']],
    mounts: [['cannon', 22, 'bottom'], ['cannon', 5, 'bottom'], ['torpedo', 23.5, 'top'], ['pd', 9, 'top'], ['pd', 14, 'bottom']],
    pods: 0,
    crew: [['Captain', 'bridge', 1], ['Helmsman', 'bridge', 1], ['Weapons officer', 'bridge', 1], ['Comms officer', 'bridge', 1], ['Engineering officer', 'bridge', 1], ['Fire control tech', 'weapons', 1], ['Radar operator', 'sensors', 1],
      ['Gunner', 'gun', 2], ['Loader', 'mag', 1], ['Torpedo tech', 'torp', 2], ['PD operator', 'pd', 1], ['Reactor tech', 'reactor', 2], ['Engineer', 'engine', 2],
      ['Thruster tech', 'rcs', 1], ['Power tech', 'power', 1], ['Life support tech', 'life', 1], ['Damage control', 'dc', 4], ['Medic', 'medbay', 2], ['Deckhand', 'quarters', 2], ['Marine', 'barracks', 4]],
  },
  destroyer: {
    name: 'Destroyer', hull: 3000, armor: 54, speed: 16, accel: 3.4, turn: .22, standoff: 380, main: 2,
    decks: [
      { name: 'Lower deck', x0: 0, segs: [full(8, 3.4, 'engine'), seg(8, 3.4, [['reactor', 8]], [['coolant', 4], ['o2', 4]]),
        seg(8, 3.4, [['mag', 5], ['stores', 3]], [['gun', 4], ['rcs', 4]]), seg(8, 3.4, [['boarding', 8]], [['dc', 4], ['life', 4]]), full(6, 2, 'torp')] },
      { name: 'Main deck', x0: 2, segs: [seg(8, 3.4, [['power', 4], ['quarters', 4]], [['pd', 4], ['mess', 4]]), seg(8, 3.4, [['airlock', 4], ['medbay', 4]], [['airlock', 4], ['barracks', 4]]),
        core(8, 3.4, 'bridge'), seg(6, 2.6, [['gun', 6]], [['quarters', 3], ['brig', 3]])] },
      { name: 'Command deck', x0: 11, segs: [seg(4, 2.2, [['comms', 4]], [['o2', 4]]), seg(6, 2.2, [['sensors', 6]], [['weapons', 6]]), full(5, 2, 'ecm')] },
    ],
    lifts: [[0, 9, 'ladder'], [0, 15, 'lift'], [0, 27, 'lift'], [0, 30, 'ladder'], [1, 12.5, 'lift'], [1, 16.5, 'ladder']],
    mounts: [['cannon', 34, 'top'], ['cannon', 30, 'top'], ['cannon', 24, 'bottom'], ['laser', 7, 'top'], ['torpedo', 32, 'bottom'], ['pd', 16, 'port'], ['pd', 16, 'star'], ['pd', 12, 'bottom']],
    swap: { dom: { 3: ['torpedo', 7, 'top'] } },
    pods: 1,
    crew: [['Captain', 'bridge', 1], ['Executive officer', 'bridge', 1], ['Helmsman', 'bridge', 1], ['Weapons officer', 'bridge', 1], ['Comms officer', 'bridge', 1], ['Engineering officer', 'bridge', 1], ['Comms tech', 'comms', 1], ['Fire control tech', 'weapons', 2], ['Radar operator', 'sensors', 2],
      ['EW operator', 'ecm', 1], ['Gunner', 'gun', 6], ['Loader', 'mag', 3], ['Torpedo tech', 'torp', 4], ['PD operator', 'pd', 2], ['Reactor tech', 'reactor', 3], ['Engineer', 'engine', 4],
      ['Thruster tech', 'rcs', 1], ['Coolant tech', 'coolant', 1], ['Power tech', 'power', 2], ['Life support tech', 'life', 2], ['Damage control', 'dc', 7], ['Medic', 'medbay', 4], ['Cook', 'mess', 1], ['Deckhand', 'quarters', 7],
      ['Marine', 'barracks', 8], ['Assault marine', 'boarding', 6]],
  },
  cruiser: {
    name: 'Cruiser', hull: 5500, armor: 71, speed: 12, accel: 2.2, turn: .14, standoff: 460, main: 2,
    decks: [
      { name: 'Lower deck', x0: 0, segs: [full(10, 4, 'engine'), seg(10, 4, [['reactor', 10]], [['reactor', 6], ['coolant', 4]]), seg(10, 4, [['mag', 6], ['o2', 4]], [['gun', 5], ['rcs', 5]]),
        seg(10, 4, [['boarding', 10]], [['stores', 4], ['dc', 6]]), seg(8, 3.4, [['power', 8]], [['life', 4], ['mag', 4]]), full(8, 2.4, 'torp')] },
      { name: 'Main deck', x0: 4, segs: [seg(10, 4, [['gun', 5], ['quarters', 5]], [['quarters', 6], ['mess', 4]]), seg(10, 4, [['airlock', 4], ['medbay', 6]], [['airlock', 4], ['barracks', 6]]),
        core(10, 4, 'bridge'), seg(10, 4, [['airlock', 4], ['dc', 6]], [['airlock', 4], ['o2', 6]]), seg(8, 2.8, [['power', 4], ['gun', 4]], [['pd', 4], ['brig', 4]])] },
      { name: 'Command deck', x0: 18, segs: [seg(8, 2.6, [['quarters', 4], ['comms', 4]], [['life', 4], ['quarters', 4]]), seg(8, 2.6, [['sensors', 8]], [['weapons', 8]]), full(7, 2.4, 'ecm')] },
    ],
    lifts: [[0, 11, 'ladder'], [0, 15, 'lift'], [0, 36, 'lift'], [0, 46, 'ladder'], [1, 18, 'ladder'], [1, 20.5, 'lift'], [1, 23, 'ladder']],
    mounts: [['railgun', 57, 'bow'], ['cannon', 50, 'top'], ['cannon', 45, 'top'], ['cannon', 12, 'top'], ['cannon', 40, 'bottom'], ['laser', 15, 'bottom'], ['laser', 28, 'bottom'],
      ['torpedo', 52, 'bottom'], ['torpedo', 7, 'top'], ['pd', 22, 'port'], ['pd', 22, 'star'], ['pd', 42, 'port'], ['pd', 42, 'star'], ['pd', 21, 'bottom']],
    swap: { fed: { 8: ['laser', 7, 'top'] }, dom: { 6: ['cannon', 28, 'bottom'] } },
    pods: 2,
    crew: [['Captain', 'bridge', 1], ['Executive officer', 'bridge', 1], ['Helmsman', 'bridge', 1], ['Navigator', 'bridge', 1], ['Weapons officer', 'bridge', 1], ['Comms officer', 'bridge', 1], ['Engineering officer', 'bridge', 1], ['Comms tech', 'comms', 2], ['Fire control tech', 'weapons', 4], ['Radar operator', 'sensors', 3],
      ['EW operator', 'ecm', 2], ['Gunner', 'gun', 12], ['Loader', 'mag', 6], ['Torpedo tech', 'torp', 5], ['PD operator', 'pd', 3], ['Reactor tech', 'reactor', 6], ['Engineer', 'engine', 6],
      ['Thruster tech', 'rcs', 2], ['Coolant tech', 'coolant', 2], ['Power tech', 'power', 4], ['Life support tech', 'life', 3], ['Damage control', 'dc', 12], ['Medic', 'medbay', 6], ['Cook', 'mess', 2], ['Deckhand', 'quarters', 12],
      ['Marine', 'barracks', 12], ['Assault marine', 'boarding', 12]],
  },
  // Federation only: a wall of lasers down each side and nothing that points forward
  line: {
    name: 'Line Cruiser', only: 'fed', hull: 7000, armor: 82, speed: 13, accel: 2.4, turn: .17, standoff: 330, main: 2, broadside: true,
    decks: [
      { name: 'Lower deck', x0: 0, segs: [full(9, 3.6, 'engine'), seg(10, 3.6, [['reactor', 10]], [['reactor', 6], ['coolant', 4]]), seg(10, 3.6, [['power', 10]], [['power', 10]]),
        seg(10, 3.6, [['power', 5], ['o2', 5]], [['rcs', 5], ['dc', 5]]), seg(8, 3, [['boarding', 8]], [['life', 4], ['stores', 4]]), full(5, 2, 'sensors')] },
      { name: 'Main deck', x0: 4, segs: [seg(10, 3.6, [['coolant', 5], ['quarters', 5]], [['quarters', 6], ['mess', 4]]), seg(10, 3.6, [['airlock', 4], ['medbay', 6]], [['airlock', 4], ['barracks', 6]]),
        core(10, 3.6, 'bridge'), seg(10, 3.6, [['airlock', 4], ['weapons', 6]], [['airlock', 4], ['pd', 6]]), seg(6, 2.6, [['brig', 6]], [['dc', 6]])] },
      { name: 'Command deck', x0: 17, segs: [seg(8, 2.4, [['comms', 4], ['quarters', 4]], [['life', 8]]), seg(7, 2.4, [['ecm', 7]], [['weapons', 7]])] },
    ],
    lifts: [[0, 11, 'ladder'], [0, 16, 'lift'], [0, 37, 'lift'], [0, 43, 'ladder'], [1, 18, 'ladder'], [1, 21, 'lift']],
    mounts: [...['port', 'star'].flatMap(sd => Array.from({ length: 10 }, (_, i) => ['broadside', 15 + i * 3.4, sd, -2.3])), ['pd', 12, 'top'], ['pd', 44, 'top'], ['pd', 34, 'top'], ['pd', 14, 'bottom'], ['pd', 22, 'bottom'], ['pd', 30, 'bottom'], ['pd', 40, 'bottom']],
    pods: 1,
    crew: [['Captain', 'bridge', 1], ['Executive officer', 'bridge', 1], ['Helmsman', 'bridge', 1], ['Navigator', 'bridge', 1], ['Weapons officer', 'bridge', 1], ['Comms officer', 'bridge', 1], ['Engineering officer', 'bridge', 1], ['Comms tech', 'comms', 2], ['Fire control tech', 'weapons', 6], ['Radar operator', 'sensors', 3],
      ['EW operator', 'ecm', 2], ['PD operator', 'pd', 2], ['Reactor tech', 'reactor', 7], ['Engineer', 'engine', 6], ['Thruster tech', 'rcs', 2], ['Coolant tech', 'coolant', 4], ['Power tech', 'power', 15], ['Life support tech', 'life', 3],
      ['Damage control', 'dc', 12], ['Medic', 'medbay', 6], ['Cook', 'mess', 2], ['Deckhand', 'quarters', 8], ['Marine', 'barracks', 12], ['Assault marine', 'boarding', 6]],
  },
  // Dominion only: tube bays from end to end
  trooper: {
    name: 'Trooper Carrier', only: 'dom', hull: 3400, armor: 58, speed: 15, accel: 3, turn: .19, standoff: 330, main: 1,
    decks: [
      { name: 'Tube deck', x0: 0, segs: [full(8, 3.6, 'engine'), seg(8, 3.6, [['reactor', 8]], [['coolant', 4], ['rcs', 4]]), seg(9, 3.6, [['boarding', 9]], [['boarding', 9]]), seg(9, 3.6, [['boarding', 9]], [['boarding', 9]]), seg(8, 3, [['airlock', 4], ['mag', 4]], [['airlock', 4], ['gun', 4]])] },
      { name: 'Upper deck', x0: 4, segs: [seg(8, 3, [['brig', 4], ['dc', 4]], [['mess', 4], ['life', 4]]), core(9, 3.4, 'bridge'), seg(9, 3, [['medbay', 5], ['barracks', 4]], [['o2', 4], ['barracks', 5]]), seg(8, 2.6, [['pd', 4], ['sensors', 4]], [['pd', 4], ['weapons', 4]])] },
    ],
    lifts: [[0, 9.5, 'lift'], [0, 22, 'lift'], [0, 25.5, 'ladder'], [0, 30, 'ladder'], [0, 35, 'lift']],
    mounts: [['cannon', 38, 'top'], ['cannon', 38, 'bottom'], ['pd', 6, 'top'], ['pd', 13, 'port'], ['pd', 13, 'star'], ['pd', 27, 'port'], ['pd', 27, 'star'], ['pd', 16, 'bottom'], ['pd', 27, 'bottom'], ['pd', 31, 'top']],
    pods: 8,
    crew: [['Captain', 'bridge', 1], ['Executive officer', 'bridge', 1], ['Helmsman', 'bridge', 1], ['Weapons officer', 'bridge', 1], ['Comms officer', 'bridge', 1], ['Engineering officer', 'bridge', 1], ['Fire control tech', 'weapons', 2], ['Radar operator', 'sensors', 2], ['Gunner', 'gun', 4], ['Loader', 'mag', 2],
      ['PD operator', 'pd', 4], ['Reactor tech', 'reactor', 3], ['Engineer', 'engine', 4], ['Thruster tech', 'rcs', 1], ['Coolant tech', 'coolant', 1], ['Life support tech', 'life', 2], ['Damage control', 'dc', 8], ['Medic', 'medbay', 6], ['Cook', 'mess', 2], ['Deckhand', 'mess', 9], ['Marine', 'barracks', 8], ['Assault marine', 'boarding', 48]],
  },
  carrier: {
    name: 'Carrier', hull: 5000, armor: 60, speed: 12, accel: 2.2, turn: .14, standoff: 700, main: 2,
    decks: [
      { name: 'Hangar deck', x0: 0, segs: [full(9, 4, 'engine'), seg(9, 4, [['reactor', 9]], [['coolant', 4], ['rcs', 5]]), full(11, 4, 'hangar'), full(11, 4, 'hangar'), seg(8, 3.4, [['mag', 4], ['stores', 4]], [['gun', 4], ['life', 4]])] },
      { name: 'Main deck', x0: 3, segs: [seg(9, 4, [['quarters', 5], ['power', 4]], [['mess', 4], ['o2', 5]]), seg(8, 4, [['airlock', 4], ['medbay', 4]], [['airlock', 4], ['barracks', 4]]), core(10, 4, 'bridge'),
        seg(10, 4, [['airlock', 4], ['dc', 6]], [['airlock', 4], ['quarters', 6]]), seg(8, 3, [['pd', 4], ['brig', 4]], [['pd', 4], ['weapons', 4]])] },
      { name: 'Command deck', x0: 14, segs: [seg(8, 2.6, [['comms', 4], ['life', 4]], [['quarters', 8]]), seg(8, 2.6, [['sensors', 8]], [['ecm', 8]])] },
    ],
    lifts: [[0, 10.5, 'ladder'], [0, 15, 'lift'], [0, 42, 'lift'], [0, 45.5, 'ladder'], [1, 15.5, 'lift'], [1, 18.5, 'ladder']],
    mounts: [['cannon', 45, 'top'], ['cannon', 45, 'bottom'], ['pd', 6, 'top'], ['pd', 12, 'port'], ['pd', 12, 'star'], ['pd', 41, 'port'], ['pd', 41, 'star'], ['pd', 20, 'bottom'], ['pd', 34, 'bottom'], ['pd', 36, 'top'], ['pd', 9, 'bottom'], ['pd', 12, 'top']],
    pods: 0, wing: { fighter: 4, bomber: 2 }, // in each hangar
    crew: [['Captain', 'bridge', 1], ['Executive officer', 'bridge', 1], ['Helmsman', 'bridge', 1], ['Navigator', 'bridge', 1], ['Weapons officer', 'bridge', 1], ['Comms officer', 'bridge', 1], ['Engineering officer', 'bridge', 1], ['Comms tech', 'comms', 2], ['Fire control tech', 'weapons', 2], ['Radar operator', 'sensors', 4],
      ['EW operator', 'ecm', 2], ['Gunner', 'gun', 3], ['Loader', 'mag', 3], ['PD operator', 'pd', 4], ['Reactor tech', 'reactor', 4], ['Engineer', 'engine', 5], ['Thruster tech', 'rcs', 2], ['Coolant tech', 'coolant', 1], ['Power tech', 'power', 2], ['Life support tech', 'life', 3],
      ['Damage control', 'dc', 10], ['Medic', 'medbay', 5], ['Cook', 'mess', 2], ['Deckhand', 'quarters', 6], ['Pilot', 'hangar', 20], ['Hangar tech', 'hangar', 8], ['Tow pilot', 'hangar', 2], ['Marine', 'barracks', 12]],
  },
  battleship: {
    name: 'Battleship', hull: 8800, armor: 82, speed: 9, accel: 1.6, turn: .1, standoff: 500, main: 2,
    decks: [
      { name: 'Lower deck', x0: 0, segs: [full(11, 5, 'engine'), seg(10, 5, [['reactor', 10]], [['reactor', 6], ['coolant', 4]]), seg(10, 5, [['mag', 5], ['o2', 5]], [['gun', 5], ['rcs', 5]]),
        seg(9, 5, [['boarding', 9]], [['boarding', 9]]), seg(10, 5, [['stores', 4], ['dc', 6]], [['dc', 6], ['life', 4]]), seg(10, 4, [['power', 10]], [['gun', 5], ['mag', 5]]), full(8, 3, 'torp')] },
      { name: 'Main deck', x0: 5, segs: [seg(10, 5, [['gun', 5], ['quarters', 5]], [['quarters', 6], ['mess', 4]]), seg(10, 5, [['airlock', 4], ['medbay', 6]], [['airlock', 4], ['barracks', 6]]),
        core(11, 5, 'bridge'), seg(10, 5, [['airlock', 4], ['barracks', 6]], [['airlock', 4], ['medbay', 6]]), seg(10, 4, [['dc', 5], ['gun', 5]], [['o2', 5], ['brig', 5]]), seg(8, 3, [['power', 4], ['pd', 4]], [['pd', 4], ['quarters', 4]])] },
      { name: 'Command deck', x0: 20, segs: [seg(9, 3, [['comms', 4], ['quarters', 5]], [['life', 4], ['quarters', 5]]), seg(10, 3, [['sensors', 10]], [['weapons', 10]]), full(8, 2.6, 'ecm')] },
    ],
    lifts: [[0, 12, 'ladder'], [0, 17, 'lift'], [0, 23, 'ladder'], [0, 39, 'lift'], [0, 45, 'ladder'], [0, 54, 'lift'], [1, 21, 'ladder'], [1, 24, 'lift'], [1, 37.5, 'ladder']],
    mounts: [['railgun', 69, 'bow'], ['cannon', 61, 'top'], ['cannon', 55, 'top'], ['cannon', 50, 'top'], ['cannon', 14, 'top'], ['cannon', 48, 'bottom'], ['cannon', 28, 'bottom'], ['laser', 17, 'bottom'], ['laser', 36, 'bottom'], ['laser', 9, 'top'],
      ['torpedo', 62, 'bottom'], ['torpedo', 57, 'bottom'], ['torpedo', 11, 'bottom'], ['pd', 24, 'port'], ['pd', 24, 'star'], ['pd', 40, 'port'], ['pd', 40, 'star'], ['pd', 54, 'port'], ['pd', 54, 'star'], ['pd', 32, 'bottom']],
    swap: { fed: { 12: ['laser', 11, 'bottom'] }, dom: { 9: ['cannon', 9, 'top'] } },
    pods: 3,
    crew: [['Captain', 'bridge', 1], ['Executive officer', 'bridge', 1], ['Helmsman', 'bridge', 1], ['Navigator', 'bridge', 1], ['Weapons officer', 'bridge', 1], ['Comms officer', 'bridge', 1], ['Engineering officer', 'bridge', 1], ['Comms tech', 'comms', 3], ['Fire control tech', 'weapons', 5], ['Radar operator', 'sensors', 4],
      ['EW operator', 'ecm', 3], ['Gunner', 'gun', 16], ['Loader', 'mag', 8], ['Torpedo tech', 'torp', 7], ['PD operator', 'pd', 4], ['Reactor tech', 'reactor', 7], ['Engineer', 'engine', 8],
      ['Thruster tech', 'rcs', 2], ['Coolant tech', 'coolant', 2], ['Power tech', 'power', 5], ['Life support tech', 'life', 4], ['Damage control', 'dc', 18], ['Medic', 'medbay', 8], ['Cook', 'mess', 3], ['Deckhand', 'quarters', 18],
      ['Marine', 'barracks', 20], ['Assault marine', 'boarding', 18]],
  },
};

// The battleship's great hall: a garden for the Federation, a machine hall for the Dominion. Set HALL to false to take it out again.
export const HALL = true;
if (HALL) {
  const c = CLASSES.battleship, n = 9, [low, mid] = c.decks, put = (dk, at, s) => { let x = dk.x0, i = 0; while (x < at) x += dk.segs[i++].n; dk.segs.splice(i, 0, s); };
  put(low, 50, seg(n, 5, [['quarters', 5], ['stores', 4]], [['o2', 4], ['mess', 5]])); put(mid, 46, full(n, 5, 'garden'));
  c.lifts = c.lifts.map(([k, x, t]) => [k, x >= 46 ? x + n : x, t]); c.mounts = c.mounts.map(([t, x, ...r]) => [t, x >= 50 ? x + n : x, ...r]); c.hull += 600; c.crew.push(['Gardener', 'garden', 4]);
}

// What the start menu and simulator say about each ship. board: how it gets marines across, by faction.
export const ABOUT = {
  corvette:   { is: 'Small, quick escort.', arms: '2 cannons, 1 torpedo launcher, 2 point defense', good: 'Good for flanking and finishing off damaged ships. It breaks quickly under fire.', board: 'Cannot board others.' },
  destroyer:  { is: 'All-round warship.', arms: { fed: '3 cannons, 1 laser, 1 torpedo launcher, 3 point defense', dom: '3 cannons, 2 torpedo launchers, 3 point defense' }, good: 'Good for supporting bigger ships and hunting corvettes.', board: { fed: 'Can board: 1 pod, 6 assault marines.', dom: 'Can board: 1 section of 6 Jet Troopers.' } },
  cruiser:    { is: 'Heavy warship.', arms: { fed: 'Railgun, 4 cannons, 3 lasers, 1 torpedo launcher, 5 point defense', dom: 'Railgun, 5 cannons, 1 laser, 2 torpedo launchers, 5 point defense' }, good: 'Good at everything, best with its bow on the enemy so the railgun can fire.', board: { fed: 'Can board: 2 pods, 12 assault marines.', dom: 'Can board: 2 sections, 12 Jet Troopers.' } },
  line:       { is: 'Federation only. Fights side-on.', arms: '20 broadside lasers, 10 on each side, 7 point defense', good: 'Turns by itself to bring a full side to bear, then fires it all at once. Cannot shoot forward or back.', board: 'Can board: 1 pod, 6 assault marines.' },
  trooper:    { is: 'Dominion only. A boarding ship.', arms: '2 cannons, 8 point defense', good: 'Good for flooding a ship with troopers. Needs others to do the shooting.', board: 'Can board: 4 tube bays, 8 sections, 48 Jet Troopers.' },
  carrier:    { is: 'Fights with small craft from far away.', arms: '2 cannons, 10 point defense, 8 fighters, 4 bombers, 2 tow-ships', good: 'Fighters hit turrets, bombers, pods and troopers. Bombers carry heavy torpedoes. Half fly while half wait. Tow-ships bring wrecks back to be repaired. Keep it out of gun range.', board: 'Cannot board others.' },
  battleship: { is: 'The biggest and toughest ship.', arms: { fed: 'Railgun, 6 cannons, 4 lasers, 2 torpedo launchers, 7 point defense', dom: 'Railgun, 7 cannons, 2 lasers, 3 torpedo launchers, 7 point defense' }, good: 'Good for holding the center of a battle. Slow to turn and easy to hit.', board: { fed: 'Can board: 3 pods, 18 assault marines.', dom: 'Can board: 3 sections, 18 Jet Troopers.' } },
};
export const classesFor = fac => Object.entries(CLASSES).filter(([, c]) => !c.only || c.only === fac).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
const ORDER = ['corvette', 'destroyer', 'cruiser', 'line', 'trooper', 'carrier', 'battleship'];

export const FLEETS = {
  2: { name: '2 on 2', note: 'Cruiser and corvette each', ships: ['cruiser', 'corvette'] },
  3: { name: '3 on 3', note: 'Cruiser, destroyer and corvette each', ships: ['cruiser', 'destroyer', 'corvette'] },
  5: { name: 'Battle line', note: 'Battleship, cruiser and destroyer each', ships: ['battleship', 'cruiser', 'destroyer'] },
  6: { name: 'Carrier group', note: 'Carrier, cruiser, and a Line Cruiser or Trooper Carrier', ships: { fed: ['carrier', 'cruiser', 'line'], dom: ['carrier', 'cruiser', 'trooper'] } },
  4: { name: '4 on 4', note: 'Cruiser, two destroyers and corvette each', ships: ['cruiser', 'destroyer', 'destroyer', 'corvette'] },
};
export const SHIP_NAMES = {
  fed: ['Common Cause', 'Open Hand', 'Morning Assembly', 'Lantern Bay', 'Fair Passage', 'Second Chance'],
  dom: ['Iron Mandate', 'Obedience', 'Unbroken Line', 'Stern Counsel', 'Final Word', 'Hammerfall'],
};

export const PARTS = {
  head: 'Head', chest: 'Chest', belly: 'Abdomen', lArm: 'Left arm', rArm: 'Right arm', lHand: 'Left hand', rHand: 'Right hand',
  lLeg: 'Left leg', rLeg: 'Right leg', lFoot: 'Left foot', rFoot: 'Right foot',
};
export const PART_WEIGHT = { head: 7, chest: 24, belly: 16, lArm: 10, rArm: 10, lHand: 3, rHand: 3, lLeg: 11, rLeg: 11, lFoot: 3, rFoot: 3 };

export const FIRST = 'Ada Amir Anya Bo Bruno Callum Carmen Chidi Dara Dev Elif Emeka Esme Farah Felix Grace Hana Hugo Ines Ivan Jae Jonah Jun Kaia Kemal Lena Leo Lucia Mads Mara Mateo Mei Milo Nadia Niko Noor Olga Omar Otis Petra Priya Quinn Rafa Rhea Rosa Sami Sanne Silas Soren Tariq Tess Theo Uma Vera Viktor Wren Yara Yusuf Zane Zoya'.split(' ');
export const LAST = 'Abara Aldana Anders Baptiste Barros Becker Bhatt Calder Castel Chen Cole Cruz Dahl Diallo Doyle Eklund Farrow Fischer Fuentes Garza Haddad Hale Hartmann Holt Ibarra Ito Jansen Kaur Keller Kim Kovac Laine Larsen Lindqvist Lowe Maddox Malik Marsh Mbeki Mendes Moreau Mori Nair Novak Nygaard Obi Okafor Okoye Ortega Park Petrov Quist Rahal Reyes Rourke Sato Sharma Singh Sokolov Stroud Suzuki Tanaka Teller Tran Vance Varga Vega Volkov Walsh Weiss Wolfe Yilmaz Zhou Zielinski'.split(' ');

// Boarding: how far a Jet Trooper can fly alone, where launch tubes burst, and the longest launch.
export const BOARD = { jet: 210, burst: 95, max: 560, jetSpeed: 27, tubeSpeed: 78, hullCut: 10 };
// Ladders take one person at a time. Service elevators are slower but carry a group.
export const LIFT = { ride: 4.6, weak: 9, holds: 6, wait: 1, longest: 2.6, ladder: 2.2, gap: 1 };
export const CALLSIGNS = { fed: ['Anvil', 'Bishop', 'Copper', 'Drummer', 'Easel', 'Finch', 'Gannet', 'Harbor'], dom: ['Talon', 'Vigil', 'Ember', 'Saber', 'Mantle', 'Onyx', 'Pike', 'Rampart'] };

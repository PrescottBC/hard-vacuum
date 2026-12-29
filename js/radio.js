// Radio traffic. Captains and squad leaders on both sides talk about what is happening around them.
import { ROLES } from './data.js';

const any = a => a[Math.random() * a.length | 0];
// Lines for both sides, plus extra ones in each faction's own voice (f = Federation, d = Dominion).
const L = {
  // captains
  steady: { a: ['Steady as she goes. Watch your boards.', 'Keep the reloads coming, gunnery.', 'Stay sharp, people. This isn\'t over.'], f: ['You\'re all doing fine work. Keep it up.'], d: ['Hold formation. The Dominion does not drift.'] },
  target: { a: ['Guns, shift to the {foe}. Fire when you have her.', 'New target, the {foe}. Make it count.', 'Put everything you have into the {foe}.'], f: ['The {foe} is in our sights. Let\'s end this quickly.'], d: ['Bring the {foe} to heel.', 'The {foe} has lived long enough. Open fire.'] },
  vent: { a: ['Losing pressure in {room}. Seal those doors!', 'We\'ve got a hole in {room}. Patch crew, move.', 'Pressure\'s gone in {room}. Keep clear of it.'] },
  ventLoss: { a: ['We just lost {n} people out of {room}. Seal it off!', 'Hull breach, {room}! {n} gone, they\'re just gone.', '{room} vented. {n} dead. Get a patch on that hole.'], f: ['{n} of ours went out with {room}. Somebody write down their names.'], d: ['{n} lost in {room}. They will be honored later. Seal it.'] },
  down: { a: ['We\'ve lost {sys}! Damage control, get down there.', '{sys} just went dark. How long to fix it?', 'That hit took out {sys}. Work around it.'], d: ['I want {sys} back, not excuses.'] },
  up: { a: ['{sys} back online. Nice work.', 'We have {sys} again. Keep it that way.', 'Good, we\'ve got {sys} running. Next problem.'] },
  mount: { a: ['{sys} is knocked out!', 'We just lost {sys}. Shift the load to the other guns.'] },
  meltdown: { a: ['Reactor containment is failing! Everyone who can hold a wrench, go!', 'We have under a minute before that reactor goes. Fix it or we\'re all dead.'] },
  hull75: { a: ['She\'s taking a beating, but she\'ll hold.', 'Armor\'s wearing thin on this side. Roll us if you can.'] },
  hull50: { a: ['Half our hull is gone. We can\'t trade like this forever.', 'Frames are buckling down here. We need to end this soon.'], d: ['The hull groans. Let it. We press on.'] },
  hull25: { a: ['She\'s coming apart around us!', 'One more good hit and we\'re finished.'], f: ['I won\'t lie to you, it\'s bad. Stay with me.'], d: ['If this ship dies, it dies facing the enemy.'] },
  wounded: { a: ['Medbay reports {n} wounded. They\'re running out of beds.', '{n} hurt and counting. Get the medics moving.', 'I\'ve got {n} wounded aboard. Anyone with two good hands, help carry.'] },
  losses: { a: ['We\'re down to {n} crew. Cover the empty stations.', 'Only {n} of us left. Double up on the critical posts.'] },
  air: { a: ['Air reserve is nearly gone. Slow your breathing.', 'We\'re running out of oxygen. Get life support running!'] },
  boarded: { a: ['Boarders aboard! All hands, lock your doors!', 'They\'re inside the ship. Marines, go, go!'], f: ['We have Jet Troopers in the hull! Lock everything down!'], d: ['Federation boarders. Troopers, throw them back into the dark.'] },
  inbound: { a: ['Boarders inbound! Point defense, stop them!', 'I see boarders on approach. Marines, stand to.'], f: ['Jet Troopers on scope! Swat them before they land!'], d: ['Boarding pod inbound. Kill it.'] },
  closing: { a: ['Bring us in close to the {foe}. We\'re going to board her.', 'Close the distance. I want the {foe} taken in one piece.'] },
  launch: { a: ['Boarding party away. Good hunting over there.'], f: ['Pod\'s away to the {foe}. Come home safe, marines.', 'Assault section launched. The {foe} is all yours.'], d: ['Jet Troopers away. Take the {foe}.', 'Troopers, the {foe} is yours. Cut her open.'] },
  podLost: { a: ['We lost the boarding party. God help them.', 'They never made it across.'] },
  prize: { a: ['The {foe} is ours! Outstanding.', 'The {foe} has struck. Get a prize crew organized.'] },
  taken: { a: ['They have the ship. Lay down your weapons.', 'It\'s over. All hands, stand down.'], d: ['The bridge is lost. Forgive me.'] },
  strike: { a: ['We can\'t fight her any more. Cease fire, we surrender.', 'That\'s it. Strike the colors and save who you can.'] },
  dying: { a: ['All hands, abandon-', 'We\'re breaking up! Brace, br-'] },
  // squads
  gear: { a: ['Boarders! Grab your rifle and move!', 'On your feet, they\'re on the hull. Out the door, go!', 'Helmets on. We\'re heading for {room}.'], d: ['Troopers, up! Intruders at {room}. Move!'] },
  dock: { a: ['We\'re on the hull. Cutting the airlock now.', 'Hard seal. Weapons up, here we go.'] },
  clamber: { a: ['Out the airlock. Jets on my mark.', 'Boots off the hull. See you on the other side.'] },
  burst: { a: ['Tubes open! Jets, jets, jets!', 'We\'re out of the tubes. Closing on the hull.'] },
  land: { a: ['Boots on the hull. Cutting into {room}.', 'Mag-locked. Plasma cutter\'s hot, going in at {room}.', 'We\'re down. Opening up {room}.'] },
  inside: { a: ['We\'re in. {room}, no welcome party yet.', 'Through the hull, we\'re inside {room}.'] },
  goal: { a: ['Pushing for {room}. Stay off the walls.', 'Moving on {room}. Check your corners.', 'Next stop, {room}. Leapfrog it.'] },
  cut: { a: ['Door\'s locked. Cutting.', 'Give me a few seconds on this lock. Cover me.', 'Cutter\'s on the door. Eyes on that hall.'] },
  blast: { a: ['Blast door. This one\'s going to take a while.', 'That\'s the bridge door. Keep them off us while we cut.'] },
  flash: { a: ['Flash out!', 'Banging {room}, look away!', 'Flashbang, go on the pop!'] },
  contact: { a: ['Contact, {room}! Get to cover!', 'Taking fire in {room}!', 'Shooters behind the crates! Spread out!', 'Multiple hostiles, {room}. Return fire!'], d: ['Enemy in {room}. Suppress them!'] },
  flank: { a: ['{mate} has them pinned. We\'re going around.', 'Keep their heads down, {mate}. We\'ll hit them from behind.', 'Swinging wide to flank {room}.'] },
  pin: { a: ['We\'ll hold them here. {mate}, go around.', 'Laying down fire. {mate}, take the side.'] },
  go: { a: ['We\'re in position. Now, now, now!', 'On their flank. Push!'] },
  push: { a: ['They\'re wavering. Push up!', 'Move up, don\'t let them reload!', 'Can\'t stay here. On me, go!'] },
  man: { a: ['{who} is down!', 'I need a medic, {who} is hit bad!', 'We lost {who}. Keep shooting!'], d: ['{who} has fallen. Close the gap.'] },
  knife: { a: ['Too close! Knives!', 'They\'re right on top of me!'] },
  kill: { a: ['Got one.', 'That\'s one down.', 'Hostile dropped.'] },
  back: { a: ['Too many of them. Fall back to the last crates!', 'Pull back, pull back!'] },
  broken: { a: ['We can\'t hold! Get out of there!', 'That\'s it, we\'re done. Run!'] },
  hold: { a: ['Bridge is secure. Nobody gets past us.', 'Set up behind cover and watch both doors.'] },
  took: { a: ['{room} secured. Moving on.', 'We hold {room}. Tell the captain.'], d: ['We hold {room} in the Dominion\'s name.'] },
  retook: { a: ['{room} back in our hands.', 'We\'ve retaken {room}.'] },
  doorfire: { a: ['Open the door, light up the passage. {room}!', 'Door\'s ours. Fire down {room}!'] },
  doorshut: { a: ['Shut it, shut it!', 'Passage is quiet. Closing the door.'] },
  armed: { a: ['{who} here. I\'ve got a weapon. I\'m at {room}.', '{who}. Picked up a gun, I can help at {room}.'] },
  mags: { a: ['Reloading!', 'Changing magazine, cover me!', 'Empty! Loading!'] },
  packs: { a: ['Swapping power pack!', 'Pack\'s flat. Changing it!', 'Reloading, cover me!'] },
  dry: { a: ['Rifle\'s dry! Going to my pistol.', 'That was my last one. Anybody got a spare?'] },
  clear: { a: ['Clear.', 'Room clear. Next one.', 'Nobody here. Keep moving.'] },
  litter: { a: ['Stretcher to {room}, coming through!', 'I\'ve got {who}. Hold the elevator for us!', 'Medic moving to {room}. Keep that hallway clear.'] },
  inbed: { a: ['{who} is in the medbay. Next one.', 'Got {who} on a bed. They\'ll make it if I\'m quick.'] },
  jail: { a: ['{who} is in the brig. Door\'s locked.', 'Prisoner secured.'] },
  freed: { a: ['{who} is alive! Cell\'s open, come on, we\'re going home.', 'Got you, {who}. Can you walk?', '{who} is with us. Moving to the way out.'] },
  seize: { a: ['{rank} {who}, hands where I can see them. You\'re coming with us.', 'We have their {rank}. Bringing {who} out.'], d: ['{rank} {who}, you are a prisoner of the Dominion. Walk.'] },
  pullout: { a: ['{foe} is done. Everybody back on the pod.', 'Prize secured. Loading up, we\'re going home.'] },
  steal: { a: ['Their pod still flies. Strap the prisoners in, we\'re taking it.', 'Taking a Federation pod home. Do not shoot us down.'] },
  jetout: { a: ['Out the hole. Hold on to your prisoner.', 'Jets on. Heading home.'] },
  breakout: { a: ['They\'ve given up. The cells are open, let\'s go.', 'The {foe} has surrendered. On your feet, we\'re going home.'] },
  pickup: { a: ['We\'re loose aboard the {foe}. Somebody come and get us.'], f: ['This is Federation crew aboard the {foe}. We need a pod at the airlock.'], d: ['Dominion officers aboard the {foe}. Send Jet Troopers to the airlock.'] },
  salvage: { a: ['Suit beacons out there. Go and bring them in.', 'Survivors adrift. Sending somebody out.', 'Pick up everyone you can reach.'] },
  saved: { a: ['Tow-ship has {who} aboard. Alive.', 'Picked up {who}. Cold, but breathing.', 'Got {who}. Coming home.'] },
  fetch: { a: ['Our people are on the {foe}. Go and bring them home.'], d: ['Jet Troopers, collect our officers from the {foe}.'] },
  podout: { a: ['Borrowing a pod from the {foe}. Hold your fire, we\'re friendly.', 'We have a pod. Coming home.'] },
  sortie: { a: ['Fighters away. Hit the {foe}.', 'Launch the wing. Target is the {foe}.', 'Pilots, you are clear to launch.'] },
  eject: { a: ['Pilot ejected. Seat beacon is live.', 'Good ejection. Bring them home.', 'Pilot is out! Tracking the seat.'] },
  patch: { a: ['Hold still, I\'m wrapping it.', 'Pressure on it. You\'ll be fine.', 'Bandage on. Can you still shoot?'] },
  frag: { a: ['Frag out!', 'Grenade! {room}!'] },
  fallback: { a: ['Too many. Break off and link up with {mate}!', 'We\'re outgunned. Moving to {mate}, cover us!'] },
  pullback: { a: ['We can\'t hold this alone. Get back to the way out!'], d: ['There is no shame in this. Withdraw to the hull!'] },
  yield: { a: ['We\'re surrounded. Weapons down.', 'Don\'t shoot! We\'re done!'] },
  reclaim: { a: ['I have the bridge again. {foe} is back in the fight!', 'This is {foe}. We\'re back. All hands to your stations!'] },
  abandon: { a: ['Abandon ship! Suits on, get to the pods and airlocks!', 'All hands, abandon ship. Don\'t stop for anything.'], f: ['Get off the ship, all of you. That\'s my last order.'], d: ['Leave her. The Dominion needs you alive.'] },
  afoot: { a: ['No rover to be had. We walk.', 'Garage is empty. It is a long way round, start walking.', 'Nothing left with four wheels. On foot, spread out.'] },
  ride: { a: ['All aboard {rover}. Heading round to the control center.', '{rover} is rolling. Gunner, keep your eyes open.', 'Everyone in? Go, go. Follow the track.'] },
  wreck: { a: ['Rover is finished. Everybody out, use it for cover.', 'She is not going any further. Out, out!', 'We lost the rover. Carry on without it.'] },
  claim: { a: ['Tunnel entrance ahead. Gunner stays, the rest with me.', 'We are at the tunnel. Keep that gun on the track behind us.'] },
  shift: { a: ['Somebody left a rover in the tunnel mouth. Moving it.', 'Entrance is blocked. I will shift the rover.'] },
  missile: { a: ['Missile away, tracking {foe}.', 'Launch control has {foe}. Firing.', 'Silo doors open. Firing on {foe}.'] },
  relieve: { a: ['Bring our soldiers home from the asteroid. {n} deckhands are going over to hold it.', 'Deckhands, suits and pistols. You are minding the base for a while.'], d: ['The troopers are wanted aboard. {n} deckhands will stand their posts.'] },
  recall: { a: ['Everyone on the asteroid, come home. We need you aboard.', 'Leave the base. Back to the ship, all of you.'] },
  relief: { a: ['Deckhands are here. Show us which end to hold and go home.', 'We have your posts. Go on, they want you back aboard.', 'Never held a base before. Where do we stand?'] },
  loadup: { a: ['Relief is here. Back in the pod.', 'Everybody aboard, we are going home.'] },
  fixcar: { a: ['Getting a {part} from the store for {rover}.', 'There are spares here. I can fix {rover}.'] },
  carok: { a: ['{rover} is running again.', 'That will hold. {rover} is ready to go.'] },
  taxi: { a: ['Sending a pod over to pick you up.'] },
  rideback: { a: ['{rover} is heading back to the base.', 'Everyone in. We are driving back.'] },
  based: { a: ['Base is ours. Its radar is feeding all our guns.', 'We hold the asteroid base. Radar data coming your way.'] },
  allclear: { a: ['That\'s the last of them. Ship is secure.', 'All boarders accounted for. Stand down.'] },
};
const GAP = { captain: 3.2, squad: 2.6 };
const BARE = /^(damage control|weapons command|life support|point defense control|thruster control|electronic warfare|communications|gunnery)$/i;
const low = s => BARE.test(s) ? s.toLowerCase() : s.replace(/^(The )?(.)/, (m, t, c) => (t || '') + c.toLowerCase()).replace(/^/, 'the ').replace(/^the (.* \d+)$/, '$1');

// weight: 0 idle talk, 9 must be heard
export function line(ship, who, tag, fac, key, vars, weight) {
  const b = ship.b, set = L[key]; if (!set) return; const now = b.t, q = b.quiet ||= new Map();
  const wait = (q.get(who) ?? -9) + GAP[tag === 'Captain' ? 'captain' : 'squad'] - weight * .4, all = (b.lastTalk ?? -9) + (weight >= 5 ? .1 : weight >= 2 ? .7 : 1.6);
  if (weight < 9 && (now < wait || now < all)) return;
  const kt = b.keyT ||= {}; if (weight < 4 && now - (kt[key] ?? -99) < ({ knife: 22, clear: 9, kill: 9, goal: 5, cut: 7 }[key] || 4)) return; kt[key] = now;
  q.set(who, now); b.lastTalk = now;
  let t = any([...set.a, ...(set[fac === 'fed' ? 'f' : 'd'] || [])]); if (t === b.lastLine) t = any(set.a); b.lastLine = t;
  t = t.replace(/\{(\w+)\}/g, (m, k) => k === 'room' || k === 'sys' ? low(String(vars[k] ?? '')) : vars[k] ?? '').replace(/(^|[.!?] )([a-z])/g, (m, a, c) => a + c.toUpperCase());
  b.talk.push({ t: now, ship, who, tag, fac, text: ship.b.site ? t.replace(/(?<=[a-z,] )Asteroid base/g, 'asteroid base') : t, weight }); if (b.talk.length > 160) b.talk.shift(); b.talkV = (b.talkV || 0) + 1;
}
// who on the bridge calls out what
const DESK = { inbound: 'Comms officer', closing: 'Helmsman', target: 'Weapons officer', mount: 'Weapons officer', boarded: 'Weapons officer', launch: 'Weapons officer', podLost: 'Weapons officer', down: 'Engineering officer', up: 'Engineering officer', vent: 'Engineering officer', air: 'Engineering officer', meltdown: 'Engineering officer', hull50: 'Engineering officer' };
export function say(ship, key, vars = {}, weight = 1) {
  if (ship.site || !ship.b.talk || (!ship.alive && weight < 9)) return;
  const on = r => ship.roster?.find(c => c.role === r && c.status === 'ok' && !c.captive && !c.led), cap = (weight < 9 && on(DESK[key])) || on('Captain') || on('Executive officer') || ship.roster?.find(c => c.status === 'ok' && !c.marine);
  if (cap) line(ship, cap.name, cap.role === 'Captain' ? 'Captain' : cap.role, ship.fac, key, vars, weight);
}
export function squad(t, key, vars = {}, weight = 1) { const l = t.members.find(m => m.status === 'ok'); if (l) line(t.ship, l.name, t.call, t.fac, key, vars, weight); }
export { ROLES };

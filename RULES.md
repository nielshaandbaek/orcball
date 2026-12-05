# OrcBall — Rules

OrcBall is a fantasy football board game, based on the Blood Bowl core game but cut down and reworked: a hex pitch, 7 players a side, alternating activations, and a D10 for every test. League play, inducements, special play cards, star players, building your own team and the full skill list are left out on purpose; the teams are fixed (§12).

These are the current rules (rules v40 in the prototype). How they got here, and the rules they replaced, are in `HISTORY.md`.

---

## 1. The Basics

- **Pitch:** hex grid, **9 rows wide**. Rows 1, 3, 5, 7 and 9 are **18 hexes** long; rows 2, 4, 6 and 8 are **17 hexes** long and sit half a hex in from each end. That makes both ends of the pitch the same shape. Rows run end zone to end zone, so a player can run in a straight line toward the end zone. The pitch has 158 hexes.
  - **End Zones:** the first and last hex of every row.
  - **Halfway line:** between hexes 9 and 10 of the 18-hex rows. In the 17-hex rows it runs through hex 9.
  - **Halfway hexes:** hex 9 of rows 2, 4, 6 and 8. They belong to neither half. No player may be set up on one, and a kick-off that lands on one is a touchback. In play they are normal hexes.
  - **Wide zones:** the 2 outer rows on each side.
- **Adjacency:** every hex has **6 neighbours**. There are no diagonals; all directions are equal.
- **Goal:** carry the ball into the opponent's End Zone = 1 touchdown (TD). Most TDs at the end wins.
- **Length:** 2 **drives** of up to **6 rounds** each, one with each team receiving (§11). In a round, every player on both teams may activate once.
- **Players:** up to **7** on the pitch. Each has four stats:
  - **MA** – Movement Allowance (hexes per Action)
  - **ST** – Strength (blocking)
  - **AG** – Agility, written as a target number (e.g. **6+**). Used for dodge, pick up, pass, catch. Lower is better.
  - **TO** – Toughness, the number an opponent must roll to break through (e.g. **8**). Higher is better.

### Dice

- **Every test is a D10:** roll, add modifiers, succeed if the total is **≥ the target**.
- **Natural 1 always fails, natural 10 always succeeds,** whatever the modifiers. So every test sits between 10% and 90%.
- Each point of modifier is worth exactly **10%**.
- **Modifiers:** each source (a tackle zone, an accurate pass, a range band, an assist) is worth **±1**. They stack. Range bands and interception just count several steps.
- **Still on a D6:** scatter, bounce and throw-in direction (one face per hex side), plus throw-in distance (1D6) and kick-off distance (the lower of 2D6).

## 2. Setup & Kick-Off

- **Who receives:** the home team receives the first drive, the away team the second.
- **Ends:** the home team defends the left half and scores in the right end zone; the away team the other way round. Teams don't swap ends.

1. The kicking team sets up first, then the receiving team. Each sets up in its own half, never on a halfway hex.
2. Max 1 player per wide zone. No players are required on the Line of Scrimmage. A team sets up 7 players, or every player it has available if fewer (not Out, a Casualty or ejected; players in the reserves count).
3. The kicker places the ball anywhere in the receiver's half; it scatters **D6 direction** (one per hex face) × **the lower of 2D6** hexes.
4. Ball lands on a player → that player may try to catch it (§7). Empty hex → it bounces once.
5. Ball lands off the pitch or on a halfway hex → **touchback**: the receiver gives it to any of their players. A ball that lands in the kicker's half isn't a touchback yet: it lands and bounces as usual, and is a touchback if it goes out of bounds or comes to rest in the kicker's half or on a halfway hex.

## 3. Rounds & Activations

- The game is played in **rounds**. In a round, coaches **alternate activations**: one of my players, one of yours, and so on.
- **Who goes first:** the receiving team starts round 1 of each drive. After that, first activation alternates each round.
- Each player activates **once per round**.
- **Doing something:** an activation can't end before the active player has done something: a step, standing up, turning face up, or a block, pass, hand-off or foul. Choosing an action is not enough, so activating a player only to keep the round from ending on two Waits doesn't work. Until he has done something his coach may **Cancel** the activation instead: he hasn't activated after all, a Blitz, Pass, Hand-off or Foul he chose is free again for the team, and the coach still has the go (to choose another action, activate another player, or Wait). A double activation is left as it was.
- **Wait:** on your go, instead of activating a player you may Wait. It doesn't use up a player, and you can Wait again on later goes.
- **The round ends when:**
  - both coaches Wait back to back, or
  - every player on the pitch has activated.
  Players who haven't activated simply don't act this round.
- A coach with no unactivated players left counts as Waiting on every go. So the other coach keeps activating until they choose to Wait, which ends the round.
- **Action types:**
  - **Move** – up to MA hexes.
  - **Block** – block one adjacent standing opponent. No moving. Only a standing player can Block; a player who is down can Blitz instead, standing up first. A prone player with Jump Up may Block: he stands up with an unmodified Agility roll (Momentum re-roll allowed); on a miss he stays down and his activation ends, not a failure.
  - **Blitz** – move + one block (the block costs 1 hex). After any block result that isn't a failure he may keep moving with his remaining MA, whether or not he follows up (stepping out of a TZ is a Dodge as usual), except after a Shove that moved nobody, which ends the Blitz. **Once per round per team.**
  - **Pass** – move, then throw. **Once per round per team.**
  - **Hand-off** – move, then hand the ball to an adjacent teammate. **Once per round per team.**
  - **Foul** – move, then kick a prone/stunned opponent. **Once per round per team.**
- Blitz and Pass must be different players. (This follows from each player activating once per round.)
- A player who catches a pass or hand-off and hasn't activated yet can still activate later in the round as normal.

### Activation ends immediately if the active player:

1. Is Knocked Down (fails a Dodge or a Leap, goes down in his own block, or both go down).
2. Throws or hands off a ball that isn't caught by his team before it stops.
3. Fails a pick-up.
4. Fumbles a pass or has it intercepted.
5. Scores a touchdown.
6. Is ejected for fouling.

The rest of your team can still activate this round.

### Double activation

If your activation ends because of a **failed roll, a fumble or an interception**, the opponent gets a **double activation** on their next go: they activate up to two players, one after the other.

- **Waiting** at the start of the go forfeits the double and counts as a Wait. Waiting after the first of the two ends the go and counts as a Wait too.
- **A failure during your own double** ends the go, forfeiting the second activation, and the opponent gets a double.
- **When the round ends**, an unused double is lost. It doesn't carry over to the next round.
- **Not failures:** an ejection for fouling, a player letting a loose ball bounce instead of catching it (a Blitz carries on), an accurate pass to an empty hex, and a block where nothing happens. They end the activation without giving the opponent a double.

### Touchdowns

A touchdown ends the drive and the round immediately. After the first drive, both teams set up for the second; after the second, the match is over (§11).

## 4. Movement

- Move 1 hex per point of MA, in any of the 6 directions. Can't enter occupied hexes.
- **Tackle zones:** a standing player exerts a TZ on all 6 adjacent hexes. Prone/stunned players have none. A player in an enemy TZ is **marked**.
- **Entering** an enemy TZ is free: no roll, and the player may keep moving.
- **Dodge:** every step out of a hex in an enemy TZ is a Dodge. Roll AG **+1** (so AG 6+ dodges on 5+), **−1 per enemy TZ on the hex he steps into** (not for a Stunty player).
  - Success: he keeps moving.
  - Fail: Knocked Down in the hex he stepped into, activation ends.
- A marked player gets away with a Dodge or a Leap, or by knocking his marker away with a block.
- **Tackle (skill):** a player marked by a standing, un-Winded opponent with Tackle gets **−1 on a Dodge out of that hex for each Tackle player marking it**, on top of the other Dodge modifiers. A Leap is untouched (no Dodge, an unmodified roll).
- **Sprint:** a player may move up to **+1 MA**, no roll. He becomes **Winded** (place a marker): until his next activation he has **no tackle zone and can't assist**. A blitzer can Sprint to reach the block, and the block's hex counts too: a block paid for with Sprint MA leaves him Winded, a Frenzy second block as well. A player with the **Sprint** skill may move up to **+2 MA** instead, still no roll and still Winded.
- **Standing up:** costs half his MA (rounded up); nothing with Jump Up. No roll.
- **Leap (skill):** once in a Move or Blitz, instead of a step, the player jumps to **any empty hex on the pitch 1 or 2 hexes away**, in any direction, over whatever is in between, players of either team or nothing. It costs **2 MA** (Sprint MA counts, leaving him Winded as usual). Leaving his hex needs no Dodge, and any hex he jumps over isn't entered; to a hex next to him, it's a way out of a tackle zone with an unmodified roll instead of a Dodge. He rolls **AG, unmodified**, on landing.
  - Success: he keeps moving (a step out of a tackle zone from the landing hex is a Dodge as usual).
  - Fail (after any Momentum re-roll): Knocked Down in the landing hex, activation ends; a ball he carries bounces.

## 5. Blocking

- **Strength totals:** each side adds ST + assists.
- **Assists:** each teammate adjacent to the enemy in the block, standing, and *not* in any other enemy TZ adds +1. A player with **Guard** assists even when he is in other enemy TZs, on either side of a block (not for fouls). The attacker declares assists first, then the defender. Assisting is free and unlimited.
- **Brace (skill):** when a player with Brace is blocked and hasn't activated yet this round, his coach may Brace before the roll: **+1 on his die**, and he then counts as activated this round. It doesn't count towards his total.

### The block roll

Every block is one opposed roll.

- **Dice:** each side rolls **1 D10**, **2** if its total is higher than the other side's, **3** if it is more than twice as high (ST 7 against 3), and keeps the highest.
- **The result, in order:**
  1. The attacker's **natural 1**: the attacker is Knocked Down, a failure. If the defender also rolled a **natural 1**, **both down** instead.
  2. The defender's **natural 10**, a critical success: the defender stays standing. If the attacker is beaten by 2 or more (Block and Brace counted), the **attacker** is Knocked Down, a failure; otherwise **nothing happens**, not a failure.
  3. Otherwise the attacker's die minus the defender's, with **Block** +1 to the attacker's die and **Brace** +1 to the defender's:
     - **+2 or more:** the defender is pushed and Knocked Down. The attacker may follow up.
     - **−1 to +1:** a **Shove**: the defender is pushed 1 hex, and the attacker may follow up. It may push into the crowd.
     - **−2 or less:** **both down**.
- **Block and Brace only add 1:** Block doesn't save the attacker from his natural 1 or beat the defender's natural 10 (it only counts towards the margin against it), and Brace doesn't save the defender from both down on two natural 1s.
- **Both down:** both players are Knocked Down where they stand (armour & injury rolls; whoever has the ball drops it). The attacker's activation ends, and the opponent gets a double activation.
- **Nothing happens:** the defender stays put. Not a failure: a Blitzer may keep moving with his remaining MA, and a Block action is over.
- **Momentum re-roll:** only the attacking team may re-roll, any result but the defender knocked down, and both sides roll again.

| Attacker is… | Attacker down | Both down | Nothing happens | Shove | Defender down |
|---|---|---|---|---|---|
| Much weaker (1 die v 3) | 29% | 31% | 5% | 22% | 13% |
| Weaker (1 v 2) | 23% | 29% | 4% | 24% | 20% |
| Equal (1 v 1) | 16% | 22% | 2% | 24% | 36% |
| Stronger (2 v 1) | 7% | 13% | 4% | 24% | 52% |
| Much stronger (3 v 1) | 5% | 8% | 5% | 22% | 60% |

### Pushes

- **Push-back:** of the defender's 6 neighbours, the 3 not touching the attacker are the push hexes; the attacker picks one. Order of choice: an empty push hex if there is one; otherwise off the pitch into the crowd (white die only, see §6) if a push hex is off the pitch; otherwise chain-push a player in a push hex. If the push can go nowhere, nobody moves.
- **Loose ball:** a player pushed onto the ball makes it bounce.
- **Follow up:** the attacker may step into the vacated hex for free, ignoring TZs. He decides straight after the push, before the knock-down, the armour roll and any loose ball are dealt with.

### Blocking skills

- **Frenzy:** when he blocks (a Block or a Blitz) he **must follow up** after every push, so he isn't asked. If the defender is **still standing next to him** after the block (a Shove, nothing happens, or a push that moved nobody), he **blocks him again**, once, the totals worked out afresh for where they stand. No Brace on the second block. In a Blitz it costs 1 more MA (Sprint allowed); without it the Blitz carries on as after one block. The defender down, the attacker down or both down means no second block.
- **Strip Ball:** when a **Shove** result moves the **ball carrier he blocked**, the carrier **drops the ball in the hex he's pushed to**: after the follow-up, it bounces from there. A carrier with **Sure Hands** keeps it. A Shove that moves nobody and a player chain-pushed along strip nothing; a carrier pushed into the crowd loses the ball to a throw-in as always. It isn't a failure for either side, so a Blitz carries on. Log: "Strip Ball: Elves Catcher 1 drops the ball".
- **Juggernaut:** only in a Blitz: beaten by 2 or more, he **Shoves** the defender instead of both going down. Not a failure, and the follow-up is offered; Strip Ball counts it. The natural 1s (both down on two natural 1s included) and the defender's natural 10 stand: beaten by 2 or more against a natural 10, he still goes down.
- **Dump-Off:** when a player with Dump-Off **holds the ball and is blocked** (a Block, a Blitz's block, or a Frenzy's second block), his coach may first make a **quick pass** to a team-mate within the **Quick band** (1–3 hexes), before Brace and the roll. It's an ordinary pass roll (−1 per enemy tackle zone on him), it can be intercepted, and a fumble or an inaccurate pass bounces or scatters as usual. His team may re-roll it with Momentum as usual. It isn't his activation and doesn't use the team's Pass for the round; a fumble or interception is **no failure** for either side. Then the block goes on against him, now without the ball. A catch in the end zone scores once the block is over.

## 6. Knock Downs & Injuries

- Knocked Down = placed prone. Drops the ball (bounces).
- **Armour & injury roll:** the opponent rolls two D10s together: a **red armour die** and a **white injury die**.
  - Red **≥ TO** → armour broken, read the white die. Otherwise the white die is ignored and the player is just prone.
  - Natural 1 / 10 on the red die always fails / breaks.
- **Injury (white die):**
  - 1–7 **Stunned** – face down. His next activation is spent turning face up (prone). He can stand up on the one after that. If a round ends before he activates, he stays face down.
  - 8–9 **Out** – off the pitch for the rest of the drive. Comes back for the next drive.
  - 10 **Casualty** – out for the match.
- Modifiers from skills say which die they apply to. A natural 1 on the white die is always Stunned, a natural 10 always a Casualty.
- **Thick Skull:** an injury that would put him Out on the lowest Out value (one above the Stunned band, after any modifier) leaves him Stunned instead: in today's bands an 8 is Stunned, a 9 still Out, a 10 still a Casualty. On every injury roll, fouls and crowd pushes too (Stunned in the crowd: to the reserves). Against Crushing Blow it looks at the final value: a natural 7 made 8 is Stunned again.
- **Stunty:** +1 on the white die against him, after the armour breaks and in the crowd, on top of Crushing Blow. A natural 1 is still Stunned. At TO 7: Stunned 1–6, Out 7–8, Casualty 9–10.
- **Regeneration:** an injury that would make him a **Casualty** (after any modifier, Crushing Blow included) makes him roll a **D10**: on **6+** he's **Out** instead, back for the next drive. On every injury roll, fouls and crowd pushes too. It's part of the injury, so it can't be re-rolled with Momentum.
- **Crushing Blow:** when the attacker who knocked him down has it, +1 goes where it helps: on the red die if the armour held by exactly 1 (a natural 1 still holds), otherwise on the white die if the armour is broken (Stunned 7 becomes Out, Out 9 a Casualty). Only for his own Block or Blitz: the defender knocked down, or the defender's fall in both down.
- **Pushed into the crowd:** roll only the white die (armour counts as broken). A Stunned result sends him to the reserves; he comes back for the next drive.
- **Stunned player's activation:** it can only be a Move (to turn face up), so it never uses the team's Blitz or Foul.

| Toughness | Just prone | Stunned | Out | Casualty |
|---|---|---|---|---|
| TO 7 | 60% | 28% | 8% | 4% |
| TO 8 | 70% | 21% | 6% | 3% |
| TO 9 | 80% | 14% | 4% | 2% |

- No substitutions mid-drive; reserves come on only for the next drive.

## 7. Ball Handling

- **Pick up:** happens as the player enters the ball's hex and costs **1 extra MA**. It still works if entering that hex ends his move. A player without the MA for the extra hex can't enter the ball's hex.
  - **Unmarked:** automatic.
  - **Marked:** roll AG, **−1 per enemy TZ**. Fail = bounce, activation ends.
- **Pass:** range is counted in hexes from thrower to target (no ruler needed):
  - Quick (1–3) **0**, Short (4–6) **−1**, Long (7–9) **−2**, Long Bomb (10–12) **−3**; **−1 per enemy TZ on thrower**.
  - Success = lands on target. Fail = scatters 3 times.
  - Natural 1 (or modified ≤1) = **fumble**: the ball bounces from the thrower, activation ends. A natural 10 always succeeds and is never a fumble.
- **Interception:** comes **before the throw roll**. One opponent standing in a hex crossed by a straight line between thrower and target centres may try; with several, the defending coach picks one. Where the line runs exactly along the edge between two hexes, both count as crossed. Agility roll at **−3**, −1 per enemy TZ. Success = he has the ball, the pass is never thrown, the thrower's activation ends. Failure = the throw goes ahead.
- **Catch:**
  - **Accurate pass or hand-off to an unmarked player:** automatic.
  - **Marked receiver:** roll AG, **−1 per enemy TZ**.
  - **Scatter, bounce, kick or throw-in:** the coach of the player it lands on chooses: try to catch (roll AG, **−1 per enemy TZ**), or let it bounce on from there. Letting it bounce is never a failure.
  - Fail = bounce. A dropped catch by the active team ends the activation and is a failure (the opponent gets a double activation), unless a player of the active team (the same one or a team-mate) ends the ball's bounces holding it; a Blitz then carries on. It's still a failure if the opponent ends up with it or it comes to rest on the ground. An opponent who drops it just lets it bounce. A failed pick-up or a fumbled pass is a failure whoever catches the ball afterwards.
- **Hand-off:** no throw roll; catch as above.
- **Bounce:** ball moves 1 hex in a random D6 direction. Lands on a standing player → catch or let it bounce, as above; lands on a prone or stunned player → bounces on; repeats until caught or settled.
- **Scatter and throw-in:** a ball that ends on an empty hex bounces once, as on a kick-off.
- **Throw-in:** ball off the pitch → from the last hex it was in, roll D6 for direction (re-roll any direction pointing off the pitch), then it travels 1D6 hexes.

## 8. Fouls

- Move adjacent to a prone/stunned opponent and kick: red armour die **+1 per assist** (same assist rules as blocks, defensive assists subtract).
- With no doubles on a D10: a **natural 1 or 10** on the red die → fouler ejected (20%). A natural 10 still breaks armour first.

## 9. Momentum & Re-rolls

- **Momentum tokens:** each team gets **2 per drive**; unused ones don't carry over. There is no limit per round: spend as many as you have, in any order. Spend one to either:
  - **re-roll** one of your player's rolls (not armour/injury/scatter), or
  - take a **double activation** on your go (not while you already have one coming or under way).
- **Player re-rolls:** none. Skills give +1 on a roll or a new ability instead (see §10).
- Hard limit: no dice roll can be re-rolled more than once.

## 10. Skills

OrcBall skills never give re-rolls: each gives +1 on one kind of roll or a new ability. The draft list of skills still to come is in `PRD.md` ("Skills (draft)").

| Skill | Effect | Who has it |
|---|---|---|
| Block | +1 on his die when he blocks (§5), assisted or not. Only as the attacker. | Orc Blitzers, Human Blitzers, Undead Wights, Dwarf Blockers, Guards and Troll Slayer |
| Brace | When blocked before he has activated this round: +1 on his die, then he counts as activated (§5). | Orc, Elf, Human, Drow and Amazon Linemen; Undead Skeletons |
| Dodge | +1 on every Dodge roll, on top of the +1 every Dodge gets. | Undead Ghouls, Lizard Geckoes; the Amazons' team trait |
| Catch | +1 on every catch roll (passes, hand-offs, and a loose ball he chooses to catch) and on interceptions. An accurate pass or hand-off to him unmarked still needs no roll. | Elf Catchers, Human Catchers |
| Pass | +1 on every pass roll, so a fumble is less likely too. Not on hand-offs. | Elf, Human and Amazon Throwers |
| Sure Hands | +1 on pick-ups. An unmarked pick-up needs no roll, so it only counts in an enemy tackle zone. Also keeps the ball against Strip Ball. | Orc Runner, Dwarf Runner, Lizard Shaman |
| Guard | Assists on a block, attacking or defending, even when he is in other enemy tackle zones. Still not while Winded, prone or stunned. Not for fouls. | Dwarf Guards, Amazon Guards |
| Leap | Once in a Move or Blitz, jump to any hex 1 or 2 away, over whatever is in between, for 2 MA and an unmodified AG roll (§4). | Elf Dancers |
| Frenzy | He must follow up after every push his block makes, and if the defender is still standing next to him he blocks him again, once (§5). In a Blitz the second block costs 1 MA. | Dwarf Troll Slayer, Drow Witches |
| Strip Ball | When a Shove result moves the ball carrier he blocked, the carrier drops the ball in the hex he's pushed to and it bounces from there, after the follow-up. Not a failure for either side. Sure Hands keeps the ball (§5). | Drow Blitzers |
| Dump-Off | Blocked while holding the ball, he may first make a quick pass (1–3 hexes) to a team-mate: a normal pass roll that can be intercepted, but no failure for either side. Asked before Brace (§5). | Drow Runner |
| Tackle | An opponent he marks gets −1 on a Dodge out of his zone; −1 for each Tackle player marking the hex. Not while he's Winded, prone or stunned. A Leap is untouched (§4). | Dwarf Blockers |
| Thick Skull | An injury that would be Out on the lowest Out value (8 in today's bands) is Stunned instead, after modifiers; a natural 10 is still a Casualty. Every injury roll, fouls and crowd pushes too (§6). | The Dwarves' team trait |
| Regeneration | A Casualty is Out instead on a D10 6+, so he's back for the next drive. Every injury roll; no Momentum re-roll (§6). | The Undead's team trait, all but the Ghouls |
| Juggernaut | Only in a Blitz: beaten by 2 or more, he Shoves the defender instead of both going down (§5). | Lizard Warriors |
| Jump Up | Standing up costs no MA. A prone player with it may take a Block action: an unmodified Agility roll (no tackle zone penalty, Momentum re-roll allowed) stands him up and the block goes ahead; on a miss he stays down and his activation ends, not a failure. A stunned player still turns face up first (§3). | Amazon Blitzers |
| Sprint | When he Sprints he may move 1 hex further: up to +2 MA in place of +1, still no roll, and still Winded (§4). | Dwarf Runner |
| Stunty | Enemy tackle zones on the hex he steps into don't count against his Dodge; he still rolls, and the Tackle skill still gives −1 (§4). +1 on the white die against him on every injury roll, fouls and crowd pushes too (§6). | The Lizards' team trait, all but the Warriors |
| Crushing Blow | When his Block or Blitz knocks the defender down (the defender down, or both down): +1 on the red die if that breaks the armour, otherwise +1 on the white die once the armour is broken. Natural 1s and 10s stand. Not for fouls, crowd pushes, or when he is the one blocked (§6). | Orc Brutes, Undead Mummy |

## 11. Ending the Match

- The match is **two drives**. Each lasts up to **6 rounds** and ends at once on any touchdown, by either team. The home team receives the first drive, the away team the second, so each team has one drive on offence.
- Between the drives, both teams set up again; Out players and players in the reserves come back, and each team's Momentum is back to 2.
- Most TDs at full time wins. A draw stays a draw.

---

## 12. Teams

Each team fields 7 players: the Count of each position. A team trait goes to every player of the team, unless it says otherwise.

### Orcs

Strong and slow, built to hit: Brutes with Crushing Blow up front.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Brute | 2 | 3 | 4 | 7+ | 9 | Crushing Blow |
| Blitzer | 2 | 5 | 3 | 6+ | 9 | Block |
| Runner | 1 | 5 | 3 | 6+ | 8 | Sure Hands |
| Lineman | 2 | 4 | 3 | 6+ | 9 | Brace |

### Humans

The all-rounders, every position AG 5+. The balance baseline: every other team is measured against them.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Blitzer | 2 | 6 | 3 | 5+ | 8 | Block |
| Catcher | 2 | 7 | 2 | 5+ | 7 | Catch |
| Thrower | 1 | 5 | 3 | 5+ | 8 | Pass |
| Lineman | 2 | 5 | 3 | 5+ | 8 | Brace |

### Elves

Fast and agile, built to run and pass round the defence.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Dancer | 2 | 7 | 3 | 4+ | 7 | Leap |
| Catcher | 2 | 7 | 2 | 4+ | 7 | Catch |
| Thrower | 1 | 6 | 3 | 4+ | 7 | Pass |
| Lineman | 2 | 6 | 3 | 4+ | 7 | Brace |

### Dwarves

Slow and tough, hard to get past and hard to hurt (Thick Skull for all).

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Blocker | 3 | 3 | 3 | 7+ | 9 | Tackle, Block |
| Guard | 2 | 4 | 3 | 7+ | 9 | Guard, Block |
| Runner | 1 | 5 | 3 | 6+ | 8 | Sure Hands, Sprint |
| Troll Slayer | 1 | 4 | 3 | 7+ | 8 | Frenzy, Block |

**Team trait:** Thick Skull, for every player.

### Drow

Agile (AG 4+) and a little slower and tougher than the Elves, with specialists who knock the ball loose.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Lineman | 2 | 5 | 3 | 4+ | 8 | Brace |
| Blitzer | 2 | 6 | 3 | 4+ | 8 | Strip Ball |
| Runner | 1 | 6 | 3 | 4+ | 7 | Dump-Off |
| Witch | 2 | 6 | 3 | 4+ | 7 | Frenzy |

### Undead

Slow, hard to keep down (Regeneration for all but the Ghouls), with fast Ghouls to carry the ball and a Mummy at ST 5.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Skeleton | 2 | 4 | 3 | 8+ | 7 | Brace |
| Ghoul | 2 | 6 | 3 | 5+ | 7 | Dodge |
| Wight | 2 | 5 | 3 | 6+ | 8 | Block |
| Mummy | 1 | 2 | 5 | 10+ | 9 | Crushing Blow |

**Team trait:** Regeneration, for every player but the Ghouls.

### Lizards

Two very different halves: big, slow-witted Warriors (ST 4, AG 10+) to flatten what's in front of them, and small, fast Geckoes and a Shaman to carry the ball.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Warrior | 3 | 5 | 4 | 10+ | 9 | Juggernaut |
| Shaman | 1 | 6 | 2 | 5+ | 7 | Sure Hands |
| Gecko | 3 | 7 | 2 | 5+ | 7 | Dodge |

**Team trait:** Stunty, for every player but the Warriors.

### Amazons

All as quick and agile as Human Linemen, and all hard to pin down (Dodge for all). No catcher: a running and blocking team.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Blitzer | 2 | 5 | 3 | 5+ | 8 | Jump Up |
| Guard | 2 | 5 | 3 | 5+ | 8 | Guard |
| Thrower | 1 | 5 | 3 | 5+ | 8 | Pass |
| Lineman | 2 | 5 | 3 | 5+ | 8 | Brace |

**Team trait:** Dodge, for every player.

### Ratmen

Fast and fragile: every Ratman has MA 6 or more, and the Runner is the fastest player in the game. They win by running around the opposition, not through it.

| Position | Count | MA | ST | AG | TO | Skill |
|---|---|---|---|---|---|---|
| Lineman | 3 | 6 | 3 | 6+ | 7 | Brace |
| Thrower | 1 | 6 | 3 | 6+ | 7 | Pass |
| Runner | 1 | 8 | 2 | 4+ | 7 | Dodge |
| Blitzer | 2 | 7 | 3 | 6+ | 8 | Block |

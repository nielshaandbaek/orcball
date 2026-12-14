# OrcBall — Rules History

`RULES.md` has the rules as they stand today: rules v40, the default. This file has how they got there: every rules version, the rules they replaced, and the design notes from along the way.

The prototype keeps rules v31 and newer as configs in `packages/engine/rules/` (#309); v10–v30 are in git history. A saved match from a removed version can't be loaded. Balance results for each change are in the GitHub issues the versions name.

---

## Versions

OrcBall started from the Blood Bowl Competition Rules core game, cut down and reworked. League play, inducements, special play cards, star players, building your own team and the full skill list were left out on purpose; the teams are fixed.

- **v1:** hex grid, smaller pitch, 7 players a side.
- **v2:** rounds with alternating activations, 4 rounds per half; a failure ends the activation instead of the turn.
- **v3:** all tests on a D10; AV becomes Toughness, AG becomes a target number.
- **v4:** every modifier source is worth ±1, so they stack in clean 10% steps, and base odds are tougher.
- **v5:** coaches can Wait; two Waits in a row end the round.
- **v6:** block dice replaced by Shove (a guaranteed push) or Tackle (a D10 knockdown).
- **v7:** armour and injury rolled together on two coloured dice; injury table cut to Stunned / Out / Casualty.
- **v8:** roll only under pressure: zone of control, Sprint, free unmarked pick-ups and catches, double activation on failure, Momentum tokens.
- **v9:** no minimum on the Line of Scrimmage.
- **v10:** rows alternate 18 and 17 hexes, so both ends of the pitch match; the 4 hexes on the halfway line are out of bounds for setup and kick-offs; a pass line that runs along a hex edge crosses the hexes on both sides; a coin toss decides who kicks off first. The details the prototype needed (push order, interception before the throw, unused double activations lapsing at the end of the round, and others) were written into their sections.
- **v11:** tackle zones no longer stop a player; every step out of one is a Dodge instead. A marked player as strong as each marker may Strength Disengage 1 hex with no roll. A Shove needs at least equal strength. A missed Tackle is no longer a failure; only the attacker being knocked down on a natural 1 is. A kick-off scatters the lower of 2D6 hexes (before: 1D6), for fewer touchbacks. The attacker follows up before the ball comes loose (before: the follow-up came last). A player a loose ball lands on may let it bounce instead of catching (before: he always tried).
- **v12:** on a missed Tackle the defending coach chooses both down or nothing happens. The first skills: Block (+1 on an unassisted Tackle) and Brace (+1 to a defender's total, for his activation). Every Dodge gets +1. Only a standing player can take a Block action.
- **v13:** the Block skill counts on every Tackle, assisted or not.
- **v14:** the Elves field one Wardancer and three Linemen, instead of two of each.
- **v15:** Sprint gives +1 MA instead of +2; every Elf position has 1 MA less; a natural 10 on a pass always succeeds, never a fumble (before, a natural 10 modified to 1 or less was a fumble).
- **v16:** three new skills: Dodge (+1 on Dodges), Catch (+1 on catches and interceptions) and Guard (assists on a block even when marked), with Dodge and Catch for the Elf Catchers. An activation can't end before the player has done something, but until then his coach may Cancel it (before, an activation could end with nothing done, and there was no Cancel). Waiting instead of the second activation of a double counts as a Wait (before, it didn't, since the team did activate someone).
- **v17:** the Pass skill (+1 on pass rolls) for both Throwers.
- **v18:** own names for two positions, the same players otherwise: the Black Orc is the Brute and the Wardancer the Dancer.
- **v19:** one skill per position: Guard for the Brute; the new Leap skill for the Dancer, in place of Block; the Catchers keep Catch and drop Dodge.
- **v20:** one run of 8 rounds instead of two halves of 4, with 3 Momentum for the match; a dropped catch isn't a failure if the active team ends up holding the ball.
- **v21:** a player Out (or Stunned in the crowd) comes back after two rounds, placed by his coach in his own end zone; a Strength Disengage only in a Move action.
- **v22:** the Orc Brute swaps Guard for Crushing Blow, +1 on the armour or injury die of a player his block knocks down (the Blitzer keeps Block).
- **v23 (#194):** two fixed drives of up to 6 rounds, one on offence for each team: the home team receives first with no coin toss, any touchdown ends the drive, 2 Momentum per drive, and Out players come back only for the next drive. The Block skill only helps the attacker (#191). The Elves field two Dancers and two Linemen (#193).
- **v24 (#192):** a third team, the Humans: Blitzers (Block), Catchers (Catch), a Thrower (Pass) and Linemen (Brace). The start screen picks the home and away teams.
- **v25 (#196):** slower Orcs: 1 MA less for the Brute (MA 3, and AG 7+), Blitzer (MA 5) and Lineman (MA 4); the Thrower becomes a Runner with the new Sure Hands skill (+1 on pick-ups) in place of Pass. Every Human position has AG 5+ (#192).
- **v26 (#211):** a fourth team, the Dwarves: Blockers (the new Tackle skill: no Strength Disengage away from him, −1 on a Dodge out of his zone), Guards (Guard), a Runner (Sure Hands) and Troll Slayers (the new Frenzy skill: a forced follow-up and a second block), with the new Thick Skull as a team trait (an injury that would be Out on its lowest value is Stunned). A team must field 7 players at setup, or every player it has available (#200).
- **v27 (#224):** a fifth team, the Drow, agile (AG 4+) and a little slower and tougher than the Elves: Linemen (Brace), Blitzers (the new Strip Ball skill: a Shove that moves the ball carrier knocks the ball loose), a Runner (the new Dump-Off skill: a quick pass before he's blocked) and Witches (Frenzy); one skill per position and no team trait.
- **v28 (#229):** a sixth team, the Undead: Skeletons (Brace), Ghouls (Dodge), Wights (Block) and a Mummy (Crushing Blow, ST 5 at MA 2), with the new Regeneration skill as a team trait for all but the Ghouls (a Casualty is Out instead on a D10 6+).
- **v29:** Dwarf Blockers have AG 7+ instead of 8+.
- **v30 (#237, #238):** two more teams. The Lizards: two ST 4 Warriors (the new Juggernaut skill), two Shamans (Sure Hands) and three fast Geckoes (Dodge), no team trait. The Amazons: Blitzers (the new Jump Up skill), Blockers (Guard), a Thrower (Pass) and Linemen (Brace), with Dodge as a team trait.
- **v31 (#265):** no limit on Momentum per round (before: at most one token a round); a team may spend as many tokens in a round as it has, on re-rolls or double activations. The Amazon Blockers are renamed Guards, after their skill.
- **v32 (#269, #270):** the Undead Mummy at AG 10+. The Lizards field 3 Warriors and 1 Shaman, and Stunty (tackle zones don't count against their Dodge, +1 on the injury die against them) is their team trait, all but the Warriors.
- **v33 (#297):** the Tackle is an opposed roll: each side rolls a D10 (more if stronger) and keeps the highest.
- **v34 (#313):** no Strength Disengage: a marked player gets away with a Dodge or a Leap, or by knocking his marker away.
- **v35 (#322):** stronger Dwarves: Block for the Blockers, Guards and Troll Slayer; 3 Blockers and 1 Troll Slayer (before: 2 Blockers with Tackle, 2 Guards with Guard, the Runner with Sure Hands and 2 Troll Slayers with Frenzy, none with Block); the new Sprint skill for the Runner.
- **v36 (#324):** a Blitz block paid for with Sprint MA leaves the player Winded, and a Frenzy second block as well.
- **v37 (#325, #326):** no Shove or Tackle choice: every block is one opposed roll, and its result decides (see `RULES.md` §5). Shove and Tackle as separate choices, the crowd-push margin and the Block skill's protection against both down are gone.
- **v38 (#328):** a throw-in travels 1D6 hexes instead of 2D6, so the ball stays nearer where it went out. A block beaten by 2 or more is always both down: the defending coach no longer chooses between both down and nothing.
- **v39:** the defender's natural 10 is a critical success. If the attacker is beaten by 2 or more, he goes down alone (Juggernaut doesn't help); otherwise nothing happens, as before.
- **v40 (#276):** a ninth team, the Ratmen, fast and fragile: Linemen (Brace), a Thrower (Pass), a Runner at MA 8 (Dodge) and Blitzers at MA 7 (Block); no team trait.

---

## Rules that have been replaced

The rules below were in the game at some point and aren't any more. Each says which versions had it.

### The defender's natural 10 (v37, v38)

The defender's natural 10 was always **nothing happens**, whatever the attacker rolled. From v39 an attacker beaten by 2 or more goes down instead.

| v38: attacker is… | Attacker down | Both down | Nothing happens | Shove | Defender down |
|---|---|---|---|---|---|
| Much weaker (1 die v 3) | 10% | 31% | 24% | 22% | 13% |
| Weaker (1 v 2) | 10% | 29% | 17% | 24% | 20% |
| Equal (1 v 1) | 9% | 22% | 9% | 24% | 36% |
| Stronger (2 v 1) | 1% | 13% | 10% | 24% | 52% |
| Much stronger (3 v 1) | 0% | 8% | 10% | 22% | 60% |

### Throw-in distance (up to v37)

A throw-in travelled **2D6** hexes (2 to 12, 7 on average) from the last hex the ball was in. From v38 (#328) it's 1D6.

### Halves and the coin toss (up to v22)

- **Length:** 2 halves × 4 rounds; in v20–v22 one run of 8 rounds with no half time.
- **Coin toss (v10–v22):** the winner chose to kick off or receive in the first half; the other team kicked off the second half.
- **After a touchdown:** both teams set up again and the scoring team kicked off. The next round was a new round of the same half (the count kept going).
- **Half time (up to v19):** after round 4. Teams reset, Out players returned, and the other team kicked off.
- **Reserves:** no substitutions mid-drive; reserves came on only after a touchdown or at half time.
- **Momentum:** 2 tokens per half (unused ones didn't carry over); 3 for the match in v20–v22; at most one a round up to v30.
- Most touchdowns at full time won; draws could go to overtime in tournaments. From v23 a match ends after two drives, and a draw stays a draw.

### Setup before v26

No players were required on the Line of Scrimmage, and a team set up 1 to 7 players. From v26 (#200) a team must field 7, or every player it has available.

### Back after two rounds (v21, v22)

A player Out, or Stunned in the crowd, came back at the start of the second round after the one he went off in (Out in round 3: back at the start of round 5), unless a kick-off brought him back first. Before the first go his coach placed him standing on an empty hex of his own end zone (the team with the first go placed first); with none empty he waited another round. He could be activated that round. From v23 Out players come back only for the next drive.

### Movement in v10

Entering an enemy tackle zone ended the move unless the player Dodged into it (−1 per enemy TZ beyond the first), and leaving a TZ cost +1 MA with no roll. Sprint was up to +2 MA up to v14.

### Strength Disengage (v11–v33)

A marked player who hadn't moved yet this activation could instead step **1 hex** to a hex in no enemy TZ, with no roll. His ST + assists had to be **at least** the ST + assists of **each** player marking him (assists as for blocks). That step was his whole move; the rest of his action (pass, hand-off, foul) still followed.

- **v21:** only in a Move action; in a Blitz, Pass, Hand-off or Foul a marked player had to Dodge away.
- **Tackle skill (v26–v33):** a player marked by a Tackle player couldn't Strength Disengage, Stunty or not.
- **Guard** didn't help in the Strength Disengage check.
- **v34 (#313):** gone.

### Shove and Tackle (v6–v36)

After the assists, the attacker chose **Shove** or **Tackle**. Strength totals were ST + assists, +1 for a defender who Braced (v12).

**Shove (no roll):**

- Only allowed when the attacker's total was **≥** the defender's (v11; in v10 a weaker Shove could be chosen and did nothing).
- The defender was pushed 1 hex, and the attacker could follow up.
- **Into the crowd:** only if the attacker's total was **at least 2 higher**. If the only way to push was into the crowd without that margin, and there was nobody to chain-push, nobody moved.
- A Shove that moved nobody, too weak or with nowhere to push, ended a Blitz.

**Tackle (D10, v6–v32):**

- Roll **6+**, **+1 per point** the attacker's total beat the defender's, **−1 per point** it fell short.
- **Success:** the defender was pushed 1 hex and Knocked Down. The attacker could follow up.
- **Miss:** in v10 a failure that ended the activation; in v11 always "nothing happens", and a Blitzer could keep moving; from v12 the defending coach chose:
  - **Both down:** both players Knocked Down where they stood (whoever had the ball dropped it). A failure for the attacker.
  - **Nothing happens:** the defender stayed put. Not a failure; a Blitzer could keep moving, and a Block action was over.
- **Natural 1:** the attacker was Knocked Down instead. Block didn't prevent this.
- **Block (v12):** +1 to its side's Tackle roll (for the attacker) or −1 (for a defender with Block), only when that side had no assists, and nothing for a Shove. From v13 it counted whatever the assists. From v23 it only helped the attacker (#191).

| Strength difference | −2 | −1 | 0 | +1 | +2 | +3 |
|---|---|---|---|---|---|---|
| Tackle succeeds | 30% | 40% | 50% | 60% | 70% | 80% |

**The opposed Tackle (v33–v36, #297)** replaced the D10 Tackle; the Shove, the assists and the push stayed the same.

- **Dice:** each side rolled **1 D10**, **2** if its total was higher than the other side's, **3** if it was more than twice as high, and kept the highest. Brace didn't count towards the totals for this.
- **Modifiers:** Block +1 on the attacker's die; Brace +1 on the defender's.
- **In order:**
  1. The attacker's **natural 1**: the attacker was Knocked Down.
  2. The defender's **natural 10** against an attacker's natural roll **under 10**: the attacker was Knocked Down.
  3. Attacker's total **at least** the defender's (ties to the attacker): the defender was pushed and Knocked Down.
  4. Otherwise the defender won, and his coach chose both down or nothing happens. Against an attacker with Block, nothing happened: no both down.
- **Momentum re-roll:** only the attacking team, and both sides rolled again.

**The defender's choice (v37):** beaten by 2 or more, the defending coach chose **both down** (a failure for the attacker) or **nothing happens**; Juggernaut in a Blitz turned that choice into a Shove. Only two natural 1s were both down with no choice. From v38 it's always both down.

| v37: attacker is… | Attacker down | Both down (two 1s) | Defender's choice | Nothing happens | Shove | Defender down |
|---|---|---|---|---|---|---|
| Much weaker (1 die v 3) | 10% | 0% | 31% | 24% | 22% | 13% |
| Weaker (1 v 2) | 10% | 0% | 29% | 17% | 24% | 20% |
| Equal (1 v 1) | 9% | 1% | 21% | 9% | 24% | 36% |
| Stronger (2 v 1) | 1% | 0% | 13% | 10% | 24% | 52% |
| Much stronger (3 v 1) | 0% | 0% | 8% | 10% | 22% | 60% |

**v37 before it was merged (#325):** the first version on the branch had the margin decide without the defender's choice: −2 or less was always both down (against Block, exactly −2 was nothing happens), the defender's natural 10 counted only against an attacker's natural under 10, and Juggernaut turned that natural 10 into a Shove. The merged v37 replaced it.

### Skills as they used to work

- **Block:** see Shove and Tackle above. Up to v18 the Elf Dancers (Wardancers) had it.
- **Brace:** +1 to his strength total, before the attacker chose Shove or Tackle (v12–v36). Before v24 the Linemen of the Orcs and Elves only.
- **Dodge:** the Elf Catchers had it in v16 to v18. An early draft also gave it −1 on Tackles against him; that was never built.
- **Guard:** the Orc Brutes had it in v19 to v21 (nobody before).
- **Pass:** the Orc Throwers up to v24.
- **Frenzy (v26–v36):** after a Shove, a missed Tackle the defending coach let go, or a push that moved nobody, he blocked again with the **same choice** (Shove or Tackle); a Shove he was now too weak for became a Tackle. A successful Tackle, a natural 1 or both down meant no second block.
- **Strip Ball (v27–v36):** only on a **Shove**; a Tackle stripped nothing.
- **Dump-Off (v27–v36):** asked before Brace and the Shove or Tackle.
- **Juggernaut (v30–v36):** only in a Blitz: his Shove could push into the crowd without the 2-point margin, and his missed Tackle (not a natural 1) pushed the defender back as a Shove would, even when he was weaker: no both down choice, not a failure, and the follow-up was offered. Brace still counted against him.

### Teams as they used to be

- **Orcs:** the Black Orc was renamed the Brute in v18; Guard (v19–v21), then Crushing Blow (v22). Before v25 the Brute had MA 4 and AG 8+, the Blitzer MA 6 and the Lineman MA 5, and the Runner was a Thrower with Pass.
- **Elves:** two Wardancers and two Linemen up to v13; one Wardancer and three Linemen in v14–v22; two Dancers and two Linemen from v23. Every position had 1 MA more before v15. The Catchers had Dodge and Catch in v16–v18.
- **Humans:** AG 5+ for every position from v25.
- **Dwarves:** Blockers at AG 8+ in v26–v28. Before v35: 2 Blockers (Tackle), 2 Guards (Guard), the Runner (Sure Hands) and 2 Troll Slayers (Frenzy), none with Block.
- **Undead:** the Mummy at AG 9+ before v32.
- **Lizards:** in v30 and v31, 2 Warriors and 2 Shamans, no team trait.
- **Amazons:** the Guards were called Blockers in v30.

### Converting Blood Bowl stats

How the first versions turned Blood Bowl stats into OrcBall ones:

| Blood Bowl | OrcBall | Odds (BB → OrcBall) |
|---|---|---|
| AG 1 / 2 / 3 / 4 / 5 | AG 9+ / 8+ / 6+ / 4+ / 3+ | 17/33/50/67/83% → 20/30/50/70/80% |
| AV 7 / 8 / 9 / 10 | TO 7 / 8 / 9 / 10 | 42/28/17/8% → 40/30/20/10% |

---

## Design notes: where the randomness and time go

These notes were written as the early versions came in, to steer the tuning work.

**Biggest sources of randomness**

1. ~~**Turnovers:** one failed roll ends your whole turn.~~ Fixed in v2: a failure only ends that player's activation.
2. ~~**Block dice:** 5 faces, 1–3 dice.~~ Fixed in v6: pushes are guaranteed, only knockdowns are rolled.
3. **Ball scatter:** kick-off (D6 × D6), missed passes (3 scatters), bounces, throw-ins (2D6).
4. ~~**Armour + injury:** two separate rolls per knockdown.~~ Fixed in v7: one throw of two coloured D10s.
5. **Kick-off table & weather:** pure luck events.
6. ~~**Agility checks everywhere.**~~ Fixed in v8: unmarked moves, pick-ups and catches need no roll. Dice remain for Dodge, marked actions, passes, interceptions and Tackles.

**Biggest time sinks**

1. ~~32 total turns, each with up to 11 player activations.~~ Now 8 rounds × up to 14 activations.
2. ~~Long sequences of dice per player.~~ Fixed in v8: most activations now have zero rolls.
3. Momentum decisions and skill lookups.
4. Bookkeeping: reserves. KO return rolls are gone in v7, and stunned flips are part of the player's activation.
5. ~~The full 26 × 15 pitch with 22 models.~~ Fixed in v1: 18 × 9 hexes, 14 models.

**What the hex switch changes**

- **Cages get cheaper.** 3 guards on alternating hexes around the carrier mean every open neighbour is in 2 friendly TZs. A full ring takes 6. So 7 players can cage *and* defend.
- **No diagonal shortcut.** Every direction costs the same, so MA and pass range read straight off the board.
- **D6 fits naturally:** scatter, bounce and throw-in all use a plain D6, so the D8 is gone.
- **Fewer TZs per player (6 vs 8).** Screens are leakier, which favours agile teams a bit. (v8's zone of control makes screens much harder to get through.)
- **Pitch math:** an MA 6 runner covers a full 18-hex row in 3 activations, so 8 turns per half was too many. Then 4 rounds per half.

**What alternating activations change**

- **Risk got cheaper.** Without turnovers, a failed dodge costs one player, not your whole turn. (Addressed in v8: fewer rolls, and failures give the opponent a double activation.)
- **Order is now the main tactic.** Who you activate *when* matters as much as what they do. Saving a blitzer to react late in the round is strong.
- **Pass-then-run is harder.** The opponent gets a move between the catch and the catcher's activation, so they can block or mark him first.
- **Waiting adds tempo.** You can hold back a key player to see what the opponent commits, but if both coaches stall, the round closes and unused activations are lost. Rounds may also run shorter, which helps the time budget.
- **Initiative matters.** First activation each round is valuable. Alternating it is the simple fix; giving it to the team without the ball is an option if defence feels too weak.
- **Time check:** 8 rounds × 14 activations = 112 activations, about 10 seconds each for 20 minutes. Tight. If playtests run long, drop to 3 rounds per half.

**What the D10 changes**

- **Finer tuning.** Every modifier step is 10%, so skills, positions and tactics can nudge odds without big swings.
- **Nothing is certain.** The 1/10 rule caps every test at 10–90%. (v8 removes the roll from unpressured actions, so those are now certain.)
- **Flatter armour.** A single D10 has no bell curve, so each Toughness point is a steady 10%. 2D6 made the middle values swingy and the extremes rare.
- **Fumbles drop** from 17% to 10% of all passes, which already cuts randomness a bit.

**What ±1 modifiers change** (AG 6+ player)

| Roll | v3 | v4 |
|---|---|---|
| Clean dodge / pick-up | 70% | 60% |
| Dodge into 1 TZ | 50% | 50% |
| Dodge into 2 TZs | 30% | 40% |
| Accurate catch | 70% | 60% |
| Quick / Short / Long / Bomb pass | 70 / 50 / 30 / 10% | 50 / 40 / 30 / 20% |
| Interception | 10% | 20% |

- **Easy actions got riskier,** which was the goal.
- **Marking matters less.** One TZ now costs 10%, not 20%, so a heavily marked player is better off than before. (Addressed in v8: tackle zones are now hard effects through zone of control.)
- **Passing flattened out.** The gap between a quick pass and a bomb shrank from 60% to 30%. Long throws are now more attractive.

**What Shove/Tackle changes (v6)**

- **Position is reliable, damage is the gamble.** You can plan pushes like chess moves, and only roll when you go for the knockdown.
- **Every block is a choice:** take the guaranteed hex, or gamble for the knockdown and risk leaving the defender where he is.
- **Assists matter more.** One assist can turn a Shove from impossible to automatic.
- **Strength scales gently** (+10% per point vs BB's big jump to 2 dice). If strong teams feel weak, ST could count double for Tackles.
- **Crowd pushes** need +2 for a Shove so a sideline isn't a free injury. A successful Tackle can still push into the crowd as normal.

v37 (#325) took the choice away again: the Shove "reduces the risk inherent in the game a bit too much", so every block is now a roll.

**What the v7 injury roll changes**

- **One throw per knockdown** instead of two, and no KO return rolls at kick-offs.
- **Fewer casualties:** 10% of broken armour (was 20%). With only 7 players a side, losing someone for the match should be rare and dramatic.
- **Stunned vs Out:** Stunned costs a player a round or two; Out costs him the drive. Both are clear, no rolling to come back.

**What v8 changes: roll only under pressure**

- **Most activations have zero rolls.** Moving, picking up and catching in the open are automatic. Dice come in for Tackles, passes, Dodges and anything done while marked.
- **Tackle zones are hard effects.** Entering one stops you, leaving one costs MA. Marking is now the main defensive tool. (v11 changed this: entering is free, leaving is a Dodge.)
- **Safe vs gamble everywhere:** Shove or Tackle, stop or Dodge, walk or Sprint. The safe version costs tempo, the gamble costs dice.
- **Failure hurts again:** a failed roll hands the opponent a double activation.
- **Momentum is a resource,** not insurance: fix a roll, or set up a two-player combo.
- **Setup is free (v9).** With no Line of Scrimmage minimum, the kicking team can sit back in a deep zone defence, or press high to smother the receiver. Combined with zone of control, a deep defence could be very hard to crack, so watch this alongside the point below.
- **Symmetric pitch (v10).** With 18 hexes in every row, the shifted rows stuck out at one end only, so the two end zones had different shapes (corner hexes with 2 neighbours at one end, 3 at the other). Alternating 18 and 17 hexes fixes that, at the cost of 4 halfway hexes the rules have to place. The pitch now has 158 hexes.
- **Risk to watch:** defence may now be too strong. If walls are hard to break, scoring could stall. First thing to playtest.

---

## Ideas not in the game

- **Kick-Off table:** roll 2D6 after the kick for a random event (blitz, weather change, extra Momentum, pitch invasion, etc.). Written into the early rules as an extra rule; never built.
- **Levers that looked promising for a 20-minute "chess-like" game:**
  - Fixed ball deviation instead of random scatter.
  - Remove the kick-off table and weather, or make them chosen rather than rolled.
  - Add tactical options instead of dice: a limited pool of action/tactic cards, positional bonuses, zone control, etc.
- **Momentum per team (#278):** the engine can give a team its own number of Momentum tokens per drive. No team uses it.

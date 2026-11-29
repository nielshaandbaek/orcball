import {
  createMatch,
  fromColRow,
  type GameEvent,
  rulesV16,
} from "@orcball/engine";
import { describe, expect, it } from "vitest";
import { diceOf, diceStarts, DIE_STEP_MS } from "./dice";

const ORC = "home-blitzer-1";
const ELF = "away-lineman-1";

function state() {
  const s = createMatch(
    rulesV16,
    [rulesV16.rosters.orcs!, rulesV16.rosters.elves!],
    1,
  );
  s.players[ORC]!.hex = fromColRow({ col: 9, row: 5 });
  s.players[ELF]!.hex = fromColRow({ col: 10, row: 5 });
  return s;
}

const faces = (events: GameEvent[]) =>
  diceOf(state(), events, state()).map(
    ({ playerId, team, face }) => `${playerId}:${team}:${face}`,
  );

describe("diceOf (#307)", () => {
  it("a test is the rolling player’s, in his team’s colour", () => {
    expect(
      faces([
        {
          type: "rolled",
          test: "Tackle",
          target: 6,
          modifiers: [],
          natural: 4,
          success: false,
          playerId: ORC,
        },
      ]),
    ).toEqual([`${ORC}:home:4`]);
  });

  it("the armour die, then the injury die if the armour broke, are the player hit’s", () => {
    expect(
      faces([
        {
          type: "armourRolled",
          playerId: ELF,
          red: 9,
          white: 3,
          modifiers: [],
          broken: true,
        },
      ]),
    ).toEqual([`${ELF}:away:9`, `${ELF}:away:3`]);
    expect(
      faces([
        {
          type: "armourRolled",
          playerId: ELF,
          red: 2,
          white: 8,
          modifiers: [],
          broken: false,
        },
      ]),
    ).toEqual([`${ELF}:away:2`]);
    expect(faces([{ type: "injuryRolled", playerId: ELF, white: 6 }])).toEqual([
      `${ELF}:away:6`,
    ]);
  });

  it("several rolls in order; a roll from an older log, with no player, shows no die", () => {
    expect(
      faces([
        {
          type: "rolled",
          test: "Dodge",
          target: 4,
          modifiers: [],
          natural: 7,
          success: true,
          playerId: ORC,
        },
        {
          type: "rolled",
          test: "Catch",
          target: 4,
          modifiers: [],
          natural: 1,
          success: false,
        },
        {
          type: "rolled",
          test: "Catch",
          target: 4,
          modifiers: [],
          natural: 5,
          success: true,
          playerId: ELF,
        },
      ]),
    ).toEqual([`${ORC}:home:7`, `${ELF}:away:5`]);
  });

  it("an opposed Tackle (v33): the kept faces, the attacker’s and the defender’s, rolled together", () => {
    const events: GameEvent[] = [
      {
        type: "rolled",
        test: "Tackle",
        target: 9,
        modifiers: [],
        natural: 6,
        success: false,
        playerId: ORC,
        opposed: {
          attacker: [6, 2],
          defender: [9],
          outcome: "defenderWins",
          defenderId: ELF,
        },
      },
      {
        type: "armourRolled",
        playerId: ORC,
        red: 4,
        white: 2,
        modifiers: [],
        broken: false,
      },
    ];
    expect(faces(events)).toEqual([
      `${ORC}:home:6`,
      `${ELF}:away:9`,
      `${ORC}:home:4`,
    ]);
    expect(diceStarts(diceOf(state(), events, state()))).toEqual([
      0,
      0,
      DIE_STEP_MS,
    ]);
  });
});

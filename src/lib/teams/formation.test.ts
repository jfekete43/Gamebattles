import { describe, expect, it } from "vitest";
import { planTeams, teamFinderProgress, type TeamCandidate } from "./formation";

function candidate(userId: string, flags: Partial<Omit<TeamCandidate, "userId">> = {}): TeamCandidate {
  return { userId, willingToLead: false, autoJoin: false, ...flags };
}

describe("planTeams", () => {
  it("forms a team from a willing leader and enough auto-join players", () => {
    const list = [
      candidate("a", { autoJoin: true }),
      candidate("b", { willingToLead: true }),
      candidate("c", { autoJoin: true }),
      candidate("d", { autoJoin: true }),
    ];
    expect(planTeams(list, 4)).toEqual([{ leaderId: "b", memberIds: ["a", "c", "d"] }]);
  });

  it("waits until there are enough players", () => {
    const list = [candidate("a", { willingToLead: true }), candidate("b", { autoJoin: true })];
    expect(planTeams(list, 4)).toEqual([]);
  });

  it("needs a leader", () => {
    const list = ["a", "b", "c", "d"].map((id) => candidate(id, { autoJoin: true }));
    expect(planTeams(list, 4)).toEqual([]);
  });

  it("leaves out players who only want to browse", () => {
    const list = [candidate("lead", { willingToLead: true }), candidate("browser"), candidate("joiner", { autoJoin: true })];
    expect(planTeams(list, 2)).toEqual([{ leaderId: "lead", memberIds: ["joiner"] }]);
  });

  it("serves players first come, first served and can form several teams", () => {
    const list = [
      candidate("l1", { willingToLead: true }),
      candidate("j1", { autoJoin: true }),
      candidate("l2", { willingToLead: true }),
      candidate("j2", { autoJoin: true }),
      candidate("j3", { autoJoin: true }),
    ];
    expect(planTeams(list, 2)).toEqual([
      { leaderId: "l1", memberIds: ["j1"] },
      { leaderId: "l2", memberIds: ["j2"] },
    ]);
  });

  it("uses a player who ticked both boxes as a leader or a member, never both", () => {
    const flexible = candidate("flex", { willingToLead: true, autoJoin: true });
    // Flex leads the first team; the next leader can't also claim flex.
    expect(planTeams([flexible, candidate("j1", { autoJoin: true }), candidate("l2", { willingToLead: true })], 2)).toEqual([
      { leaderId: "flex", memberIds: ["j1"] },
    ]);
    // A leader ahead of flex takes flex as a member.
    expect(planTeams([candidate("l1", { willingToLead: true }), flexible], 2)).toEqual([
      { leaderId: "l1", memberIds: ["flex"] },
    ]);
  });

  it("moves on to the next leader if the first can't be used", () => {
    // Only one auto-joiner; l1 also auto-joins, so l2 can lead with l1 and j1.
    const list = [
      candidate("l1", { willingToLead: true, autoJoin: true }),
      candidate("l2", { willingToLead: true }),
      candidate("j1", { autoJoin: true }),
    ];
    expect(planTeams(list, 3)).toEqual([{ leaderId: "l2", memberIds: ["l1", "j1"] }]);
  });
});

describe("teamFinderProgress", () => {
  it("says what the list is missing", () => {
    expect(teamFinderProgress([candidate("a", { autoJoin: true })], 4)).toEqual({ needsLeader: true, playersNeeded: 2 });
    expect(
      teamFinderProgress([candidate("l", { willingToLead: true, autoJoin: true }), candidate("a", { autoJoin: true })], 3),
    ).toEqual({ needsLeader: false, playersNeeded: 1 });
  });
});

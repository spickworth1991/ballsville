import { buildPlayerRecords } from "../lib/leaderboards/player-records.js";

const owner = (overrides = {}) => ({ ownerId: "1", ownerName: "StickyPicky", username: "stickypicky", total: 100, record: { wins: 2, losses: 1, ties: 0, h2hWins: 1, h2hLosses: 1, medianWins: 1, medianLosses: 0 }, ...overrides });
const result = buildPlayerRecords({
  year: 2026,
  updatedAt: "2026-12-05T12:00:00.000Z",
  yearBlock: {
    redraft: { name: "Redraft", owners: [owner()] },
    dynasty: { name: "Dynasty", owners: [owner({ total: 150, record: { wins: 3, losses: 1, ties: 0, h2hWins: 3, h2hLosses: 1 } }), owner({ ownerId: "2", ownerName: "Another Player", username: "another", total: 90, record: { wins: 1, losses: 3, ties: 0 } })] },
    __summary: { ignored: true },
  },
});

const sticky = result.records.find((row) => row.ownerId === "1");
if (result.playerCount !== 2 || result.teamCount !== 3) throw new Error("Player/team totals were not aggregated correctly.");
if (!sticky || sticky.teams !== 2 || sticky.wins !== 5 || sticky.losses !== 2 || sticky.pointsFor !== 250 || sticky.modes.length !== 2) throw new Error("A player's cross-league record was not combined correctly.");
if (result.records[0]?.ownerId !== "1") throw new Error("Records were not sorted by wins.");
console.log("Saved player-record aggregation passed.");

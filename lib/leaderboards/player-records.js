const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const clean = (value) => String(value || "").trim();

function ownerKey(owner) {
  const id = clean(owner?.ownerId);
  if (id) return `id:${id}`;
  const username = clean(owner?.username).toLowerCase();
  if (username) return `username:${username}`;
  return `name:${clean(owner?.ownerName).toLowerCase()}`;
}

function emptyRecord(owner) {
  return {
    ownerId: clean(owner?.ownerId),
    ownerName: clean(owner?.ownerName || owner?.username) || "Unknown player",
    username: clean(owner?.username),
    avatar: clean(owner?.avatar),
    teams: 0,
    leagues: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    h2hWins: 0,
    h2hLosses: 0,
    h2hTies: 0,
    medianWins: 0,
    medianLosses: 0,
    medianTies: 0,
    pointsFor: 0,
    modes: {},
  };
}

function addRecord(target, owner, modeKey, modeName) {
  const record = owner?.record || {};
  const wins = number(record.wins);
  const losses = number(record.losses);
  const ties = number(record.ties);
  const mode = target.modes[modeKey] || {
    key: modeKey,
    name: clean(modeName || modeKey),
    teams: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    h2hWins: 0,
    h2hLosses: 0,
    h2hTies: 0,
    medianWins: 0,
    medianLosses: 0,
    medianTies: 0,
    pointsFor: 0,
    eliminationAdjustedTeams: 0,
  };

  target.teams += 1;
  target.leagues += 1;
  target.wins += wins;
  target.losses += losses;
  target.ties += ties;
  target.h2hWins += number(record.h2hWins);
  target.h2hLosses += number(record.h2hLosses);
  target.h2hTies += number(record.h2hTies);
  target.medianWins += number(record.medianWins);
  target.medianLosses += number(record.medianLosses);
  target.medianTies += number(record.medianTies);
  target.pointsFor += number(owner?.total);
  mode.teams += 1;
  mode.wins += wins;
  mode.losses += losses;
  mode.ties += ties;
  mode.h2hWins += number(record.h2hWins);
  mode.h2hLosses += number(record.h2hLosses);
  mode.h2hTies += number(record.h2hTies);
  mode.medianWins += number(record.medianWins);
  mode.medianLosses += number(record.medianLosses);
  mode.medianTies += number(record.medianTies);
  mode.pointsFor += number(owner?.total);
  if (record.adjustedForElimination) mode.eliminationAdjustedTeams += 1;
  target.modes[modeKey] = mode;

  if (!target.avatar && owner?.avatar) target.avatar = clean(owner.avatar);
  if (!target.username && owner?.username) target.username = clean(owner.username);
  if ((!target.ownerName || target.ownerName === "Unknown player") && owner?.ownerName) target.ownerName = clean(owner.ownerName);
}

function finish(record) {
  const games = record.wins + record.losses + record.ties;
  const modes = Object.values(record.modes)
    .map((mode) => ({ ...mode, pointsFor: Number(mode.pointsFor.toFixed(2)) }))
    .sort((a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor || a.name.localeCompare(b.name));
  return {
    ...record,
    games,
    winPercentage: games ? Number(((record.wins + record.ties * 0.5) / games).toFixed(4)) : null,
    pointsFor: Number(record.pointsFor.toFixed(2)),
    modes,
  };
}

export function buildPlayerRecords({ year, yearBlock, updatedAt = new Date().toISOString() }) {
  const records = new Map();
  for (const [modeKey, mode] of Object.entries(yearBlock || {})) {
    if (modeKey.startsWith("__") || !Array.isArray(mode?.owners)) continue;
    for (const owner of mode.owners) {
      const key = ownerKey(owner);
      if (key === "name:") continue;
      const aggregate = records.get(key) || emptyRecord(owner);
      addRecord(aggregate, owner, modeKey, mode?.name);
      records.set(key, aggregate);
    }
  }

  const rows = [...records.values()]
    .map(finish)
    .sort((a, b) => b.wins - a.wins || (b.winPercentage ?? -1) - (a.winPercentage ?? -1) || b.pointsFor - a.pointsFor || a.ownerName.localeCompare(b.ownerName));

  return {
    schemaVersion: 1,
    season: String(year),
    updatedAt,
    recordDefinition: "Sleeper standings combined across every Ballsville team; median-game results are included when enabled, while elimination formats stop after each team's final active scoring week.",
    playerCount: rows.length,
    teamCount: rows.reduce((sum, row) => sum + row.teams, 0),
    modes: [...new Map(rows.flatMap((row) => row.modes.map((mode) => [mode.key, { key: mode.key, name: mode.name }]))).values()].sort((a, b) => a.name.localeCompare(b.name)),
    records: rows,
  };
}

import Link from "next/link";

export const metadata = {
  title: "The Gauntlet Game | BALLSVILLE",
  description: "The official 2027 BALLSVILLE Gauntlet format and trial rules.",
};

function Card({ children, id }) {
  return <section id={id} className="scroll-mt-28 rounded-2xl border border-subtle bg-card-surface p-6 shadow-md md:p-8">{children}</section>;
}

function SubCard({ children }) {
  return <div className="rounded-2xl border border-subtle bg-subtle-surface p-5 md:p-6">{children}</div>;
}

function Trial({ number, title, weeks, children, accent = false }) {
  return (
    <article className={`rounded-2xl border p-5 md:p-6 ${accent ? "border-red-400/40 bg-red-400/10" : "border-subtle bg-subtle-surface"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted">Trial {number}</p>
          <h3 className="mt-1 text-xl font-extrabold uppercase tracking-wide text-primary">{title}</h3>
        </div>
        <span className="rounded-full border border-subtle bg-card-surface px-3 py-1 text-[11px] font-semibold text-fg">{weeks}</span>
      </div>
      <div className="mt-4 text-sm leading-relaxed text-muted">{children}</div>
    </article>
  );
}

const listClass = "space-y-2 list-disc pl-5";

export default function GauntletPage() {
  const format = [["1", "Redraft", "Weeks 1–5"], ["2", "Sniper", "Weeks 6–10"], ["3", "Guillotine", "Weeks 11–14"], ["4", "Best Ball Playoffs", "Weeks 15–17"]];

  return (
    <main className="relative min-h-screen text-fg">
      <div className="pointer-events-none absolute inset-0 -z-10"><div className="hero-glow" /></div>
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
        <aside className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 shadow-md sm:flex sm:items-center sm:justify-between sm:gap-5 sm:p-5" aria-label="2027 rules notice">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.25em] text-amber-300">Coming in 2027</p>
            <p className="mt-2 text-sm leading-relaxed text-fg"><strong>These are the new Gauntlet rules for the 2027 season.</strong> To see the current rules, visit the 2026 Gauntlet page.</p>
          </div>
          <Link prefetch={false} href="/gauntlet/2026" className="mt-4 inline-flex shrink-0 rounded-full border border-amber-400/40 bg-card-surface px-4 py-2 text-xs font-semibold text-fg transition-colors hover:border-amber-300 hover:text-amber-300 sm:mt-0">View the 2026 Gauntlet rules →</Link>
        </aside>

        <header className="relative overflow-hidden rounded-3xl border border-border/70 bg-card-surface p-6 shadow-2xl shadow-black/40 md:p-10">
          <div className="pointer-events-none absolute inset-0 mix-blend-screen">
            <div className="absolute -left-10 -top-24 h-64 w-64 rounded-full bg-blue-500/40 blur-3xl" />
            <div className="absolute -right-10 -top-24 h-64 w-64 rounded-full bg-red-500/40 blur-3xl" />
            <div className="absolute bottom-[-7rem] left-1/3 h-64 w-80 rounded-full bg-orange-400/30 blur-3xl" />
          </div>
          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)] lg:items-center">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-accent">BALLSVILLE GAME #5 · 2027 RULES PREVIEW</p>
              <h1 className="mt-4 text-4xl font-black uppercase leading-none sm:text-5xl lg:text-6xl">The <span className="text-primary">2027 Gauntlet</span></h1>
              <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">Four trials. One changing battlefield. Survive Redraft, take your shot in Sniper, outlast the Guillotine, and finish in the Best Ball playoffs.</p>
              <div className="mt-6 flex flex-wrap gap-2">
                {["14 teams", "Four trials", "Weeks 1–17", "One champion"].map((label) => <span key={label} className="rounded-full border border-subtle bg-card-trans px-3 py-1 text-xs font-semibold">{label}</span>)}
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="#opening-phase" className="btn btn-primary">Opening rules</a>
                <a href="#trials" className="btn btn-outline">See all trials</a>
                <Link prefetch={false} href="/gauntlet/leaderboard" className="btn btn-outline">Gauntlet Scoreboard</Link>
              </div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-card-trans p-5 backdrop-blur-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">2027 game format</p>
              <ol className="mt-4 space-y-3 text-sm">
                {format.map(([number, title, weeks]) => (
                  <li key={number} className="flex items-center gap-3 border-b border-border/50 pb-3 last:border-0 last:pb-0">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/15 font-black text-primary">{number}</span>
                    <span className="min-w-0 flex-1 font-semibold text-fg">{title}</span><span className="text-xs text-muted">{weeks}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </header>

        <Card id="opening-phase">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.35em] text-muted">Opening phase · Pre-draft</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">Build the team you’ll carry through the Crucible</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">The 2027 Gauntlet is a 14-team trial of endurance. It is a no-trade league, so roster construction and waiver decisions matter from the opening draft through the final trials.</p>
          </div>

          <div className="mt-7 grid gap-4 md:grid-cols-3">
            <SubCard>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Starting lineup</p>
              <ul className="mt-4 space-y-2 text-sm text-muted">
                <li><strong className="text-fg">1</strong> QB</li><li><strong className="text-fg">2</strong> RB</li><li><strong className="text-fg">3</strong> WR</li><li><strong className="text-fg">1</strong> TE</li><li><strong className="text-fg">3</strong> FLEX</li><li><strong className="text-fg">1</strong> Superflex</li>
              </ul>
            </SubCard>
            <SubCard>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Roster depth</p>
              <ul className="mt-4 space-y-2 text-sm text-muted"><li><strong className="text-fg">6</strong> bench spots</li><li><strong className="text-fg">2</strong> IR spots</li></ul>
              <p className="mt-5 rounded-xl border border-subtle bg-card-surface p-3 text-xs leading-relaxed text-muted">Best Ball begins with the playoff phase in Week 15.</p>
            </SubCard>
            <SubCard>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">League rules</p>
              <ul className={`${listClass} mt-4 text-sm text-muted`}><li>No trades.</li><li>$1 minimum waiver bid.</li><li>League-median scoring during Redraft and Sniper.</li><li>Eliminated rosters are released to waivers through Week 15.</li></ul>
            </SubCard>
          </div>
        </Card>

        <Card id="trials">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.35em] text-muted">The four trials</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">The field shrinks. The rules change.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">The 2027 Gauntlet begins with 14 teams and eliminates eight before the six-team playoff field is set.</p>
          </div>
          <div className="mt-7 grid gap-4 lg:grid-cols-2">
            <Trial number="1" title="Redraft" weeks="Weeks 1–5">
              <ul className={listClass}><li>Standard Redraft play with league-median scoring.</li><li>At the end of Week 5, the bottom two teams in the standings are eliminated.</li><li>Both eliminated rosters are released to waivers.</li></ul>
              <p className="mt-4 font-bold uppercase text-primary">12 teams remain.</p>
            </Trial>
            <Trial number="2" title="Sniper" weeks="Weeks 6–10">
              <ul className={listClass}><li>The scheduled opponents of the two eliminated teams face each other during Weeks 6–10. This may create repeat matchups.</li><li>Win your matchup and force your opponent to drop any player from their roster.</li><li>The dropped player goes to waivers, where every team may bid.</li><li>At the end of Week 10, the bottom two teams in the standings are eliminated and their rosters hit waivers.</li></ul>
              <p className="mt-4 font-bold uppercase text-primary">10 teams remain after Week 10.</p>
            </Trial>
            <Trial number="3" title="Guillotine" weeks="Weeks 11–14" accent>
              <ul className={listClass}><li>After Week 10, the game changes to a Guillotine format.</li><li>The lowest-scoring roster is eliminated each week.</li><li>Every eliminated roster is released to waivers.</li></ul>
              <p className="mt-4 font-bold uppercase text-primary">6 teams remain after Week 14.</p>
            </Trial>
            <Trial number="4" title="Best Ball Playoffs" weeks="Weeks 15–17">
              <ul className={listClass}><li>A six-team Best Ball playoff begins in Week 15.</li><li>The three lowest Week 15 scores are eliminated, and those rosters are released to waivers.</li><li>Normal waivers run Wednesday and Thursday before the first game of Week 16.</li><li>After waivers run—but before the first Week 16 game—rosters lock. No further changes may be made.</li><li>The final three teams face off in Week 16. The highest score becomes that league’s Gauntlet champion.</li><li>In Week 17, every Gauntlet league champion faces off for the overall Gauntlet Championship.</li></ul>
              <div className="mt-4 rounded-xl border border-orange-400/40 bg-orange-400/10 p-4 text-sm"><strong className="text-fg">Roster lock:</strong> Your team is set after the final Week 16 waiver period.</div>
            </Trial>
          </div>
        </Card>

        <Card id="championship">
          <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-muted">Week 17 · Current championship plan</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">“The BALLSVILLE Game” Custom Championship</h2>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">Up to 12 Gauntlet league champions may enter. Each champion chooses how much of their league winnings to bank and how much to wager across the three Championship pots.</p>
            </div>
            <span className="rounded-full border border-subtle bg-card-surface px-3 py-1 text-[11px] font-semibold text-fg">$600 Main Pot Bonus</span>
          </header>

          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <SubCard>
              <h3 className="text-lg font-semibold text-primary">Choose Your Wager</h3>
              <ul className={`${listClass} mt-3 text-sm text-muted`}>
                <li>Wager $50, $100, or $150 from your league winnings.</li>
                <li>Bank everything you do not wager.</li>
                <li>A $50 wager places one $50 coin in the Main Pot.</li>
                <li>A $100 wager places one $50 coin in the Main Pot and one in Side Pot 1.</li>
                <li>A $150 wager places one $50 coin in each of the three pots.</li>
                <li>You must be entered in a pot to win it.</li>
              </ul>
              <p className="mt-4 text-xs leading-relaxed text-muted">Example: A $50 wager can win the Main Pot but cannot win either Side Pot.</p>
            </SubCard>

            <SubCard>
              <h3 className="text-lg font-semibold text-primary">Championship Pots</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead><tr className="border-b border-subtle text-[11px] uppercase tracking-[0.2em] text-muted"><th className="py-3 pr-4 text-left font-semibold">Pot</th><th className="px-4 py-3 text-left font-semibold">Funded By</th><th className="py-3 pl-4 text-left font-semibold">Awarded To</th></tr></thead>
                  <tbody>
                    <tr className="border-b border-subtle"><td className="py-3 pr-4 font-medium">Main Pot 🏆</td><td className="px-4 py-3 text-muted">$50 × all entrants + $600 bonus</td><td className="py-3 pl-4">Main Pot winner</td></tr>
                    <tr className="border-b border-subtle"><td className="py-3 pr-4 font-medium">Side Pot 1</td><td className="px-4 py-3 text-muted">$50 × all $100/$150 entrants</td><td className="py-3 pl-4">Side Pot 1 winner</td></tr>
                    <tr><td className="py-3 pr-4 font-medium">Side Pot 2</td><td className="px-4 py-3 text-muted">$50 × all $150 entrants</td><td className="py-3 pl-4">Side Pot 2 winner</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-xs text-muted">The number of coins in each pot depends on how many league champions choose that wager level.</p>
            </SubCard>
          </div>
        </Card>

        <Card id="season-tracking">
          <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div><p className="text-xs uppercase tracking-[0.35em] text-muted">Season tracking</p><h2 className="mt-2 text-2xl font-extrabold text-primary">The Gauntlet Scoreboard</h2><p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">Follow Gauntlet standings, results, and stacked winnings on the shared scoreboard as the game moves from season to season.</p></div>
            <Link prefetch={false} href="/gauntlet/leaderboard" className="btn btn-primary">View Gauntlet Scoreboard →</Link>
          </div>
        </Card>

        <Card id="closing-phase">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.35em] text-muted">Closing phase</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">Tracking, verification &amp; the championship</h2>
          </div>

          <div className="mt-7 grid gap-4 md:grid-cols-3">
            <SubCard>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Scoreboard</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">Follow the live Gauntlet scoreboard for standings, results, and stacked winnings throughout the season.</p>
              <Link prefetch={false} href="/gauntlet/leaderboard" className="mt-4 inline-flex text-sm font-semibold text-accent hover:underline underline-offset-4">View the Gauntlet Scoreboard →</Link>
            </SubCard>
            <SubCard>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">League championship</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">The three Week 15 survivors play for their league title in Week 16. The highest Best Ball score is crowned league champion.</p>
            </SubCard>
            <SubCard>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Gauntlet championship</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">All Gauntlet league champions advance to a Week 17 Best Ball showdown. The highest score wins the overall Gauntlet Championship.</p>
            </SubCard>
          </div>

          <div className="mt-6 rounded-2xl border border-border/60 bg-card-trans p-5 md:p-6">
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div><h3 className="text-lg font-semibold text-fg">The BALLSVILLE Game #5</h3><p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">Four formats test four different skills: building a Redraft roster, surviving Sniper matchups, staying above the Guillotine, and assembling a locked Best Ball roster capable of winning two championships.</p></div>
              <div className="flex flex-wrap gap-3 md:justify-end"><Link prefetch={false} href="/constitution" className="btn btn-outline">Bylaws &amp; Code of Conduct</Link><a href="#opening-phase" className="btn btn-primary">Back to rules</a></div>
            </div>
          </div>
          <p className="mt-5 text-center text-xs text-muted">Players are responsible for reading all BALLSVILLE bylaws and the Code of Conduct.</p>
          <p className="mt-5 text-center text-sm font-semibold text-fg">Good luck, and may the best team win.</p>
        </Card>
      </div>
    </main>
  );
}

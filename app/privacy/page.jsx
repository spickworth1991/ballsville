import Link from "next/link";

export const metadata = {
  title: "Privacy & Cookies | Ballsville",
  description: "How Ballsville uses necessary cookies, browser storage, account information, and third-party services.",
};

const sections = [
  {
    title: "Information we collect",
    body: [
      "Most of Ballsville can be browsed without creating an account or providing personal information.",
      "When you vote in a community poll, we store the Sleeper username you enter, the permanent Sleeper user ID returned by Sleeper, display name, avatar reference, selected answer, and voting time. We use this information to validate the account, display poll results, and limit each Sleeper account to one vote per poll.",
      "To identify unusually high voting activity from one network, Ballsville stores a salted one-way hash derived from the connecting IP address. The raw IP address is not stored in the poll database. Several votes from one network may be flagged for review, and continued activity may be temporarily limited. A flag does not by itself mean that a vote is fraudulent because households, workplaces, schools, and mobile networks may share an IP address.",
    ],
  },
  {
    title: "Necessary cookies",
    body: [
      "ballsville_poll_device is created only when you submit a poll vote. It contains a random device identifier, lasts for up to one year, and is used only to prevent duplicate votes from the same browser. The database stores a one-way salted hash of this identifier rather than the cookie value itself.",
      "This cookie is not used for advertising, behavioral profiling, or tracking you across unrelated websites.",
    ],
  },
  {
    title: "Browser storage",
    body: [
      "The site uses session storage for temporary content caching and to remember whether certain welcome screens have been shown during the current browser session.",
      "Local storage may remember interface preferences, such as a selected leaderboard identity or whether a panel is collapsed. This information stays in your browser and is not used for advertising.",
    ],
  },
  {
    title: "Services we use",
    body: [
      "Cloudflare hosts the website, protects it, stores poll data in D1, and may process technical request information such as IP address and browser headers for security and delivery.",
      "Sleeper is queried to confirm that a submitted username exists and to retrieve its user ID, display name, and avatar.",
      "Some pages include content from YouTube, Google Docs, or Google Sheets. Those providers may receive technical request information and may use their own cookies or browser storage when their content loads. The Fantasy Arsenal is also embedded as a site tool.",
      "Some legacy site content uses Supabase for data or media storage. Ballsville does not currently use advertising pixels or behavioral analytics trackers.",
    ],
  },
  {
    title: "Retention and choices",
    body: [
      "Poll votes are retained with the related poll unless authorized site staff remove them. If someone used your Sleeper username without permission, contact us and identify the poll; authorized site staff can find and remove that specific vote so you may vote again.",
      "Hashed poll-network security events are retained with the related poll for abuse review. They are used only for poll integrity and are not used for advertising or cross-site tracking.",
      "You can delete or block cookies and browser storage through your browser settings. Blocking necessary cookies may prevent login sessions or the one-vote-per-device protection from working correctly.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="section">
      <div className="container-site max-w-4xl space-y-6">
        <header className="rounded-3xl border border-subtle bg-card-surface p-6 shadow-xl sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[.22em] text-primary">Ballsville</p>
          <h1 className="mt-2 text-4xl font-black text-foreground">Privacy & Cookies</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            This page explains what information Ballsville stores, why it is needed, and which outside services may receive technical information when you use the site.
          </p>
          <p className="mt-3 text-xs text-muted">Last updated December 5, 2026</p>
        </header>

        {sections.map((section) => (
          <section key={section.title} className="rounded-2xl border border-subtle bg-card-surface p-5 shadow-md sm:p-7">
            <h2 className="text-xl font-bold text-foreground">{section.title}</h2>
            <div className="mt-3 space-y-3 text-sm leading-7 text-muted">
              {section.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </section>
        ))}

        <section className="rounded-2xl border border-primary/30 bg-primary/10 p-5 sm:p-7">
          <h2 className="text-xl font-bold text-foreground">Contact us</h2>
          <p className="mt-3 text-sm leading-7 text-muted">
            For privacy questions, data requests, or a disputed poll vote, email{" "}
            <a className="font-semibold text-primary underline" href="mailto:theballsvillegame@gmail.com">theballsvillegame@gmail.com</a>.
          </p>
          <Link href="/polls" className="btn btn-outline mt-4">View community polls</Link>
        </section>
      </div>
    </main>
  );
}

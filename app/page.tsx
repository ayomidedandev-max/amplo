import { redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  CalendarHeart,
  Captions,
  Check,
  FileClock,
  Images,
  KeyRound,
  Send,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { EarlyAccessForm } from "@/components/early-access-form";
import { Logo } from "@/components/logo";
import { PlatformBadge } from "@/components/account-avatar";
import { Shape } from "@/components/shapes";
import { APP_NAME } from "@/lib/brand";
import { missingEnv } from "@/lib/config";
import { getUser } from "@/lib/workspace";

export const metadata = {
  title: { absolute: `${APP_NAME}: Write once. Post everywhere.` },
  description:
    "Plan, schedule and publish your social media from one place, as a team. Built for organizations and their events.",
};

const FEATURES = [
  {
    icon: Send,
    title: "Schedule once, post everywhere",
    body: "Write one post, pick your accounts and a time. Amplo publishes it right on time, even when your phone is off.",
  },
  {
    icon: Captions,
    title: "The right caption for each platform",
    body: "Use one caption everywhere, or change it per platform. Turn hashtags on or off, and preview each post before it goes out.",
  },
  {
    icon: CalendarHeart,
    title: "Event pages",
    body: "Give every event its own page and plan its posts in one place. If the date moves, its scheduled posts move too.",
  },
  {
    icon: CalendarDays,
    title: "Your month at a glance",
    body: "A calendar of everything planned, posted and coming up, so nothing clashes and nothing is forgotten.",
  },
  {
    icon: KeyRound,
    title: "Your team, no shared passwords",
    body: "Connect accounts once. Teammates post without ever seeing a password, and handovers stay painless when roles change.",
  },
  {
    icon: Images,
    title: "One library for your media",
    body: "Upload photos and videos once, then reuse them in any post. Tidy up in a tap when you're done.",
  },
  {
    icon: FileClock,
    title: "Drafts and saved hashtags",
    body: "Start a post now and finish it later. Save the hashtags you use most and add them in a tap.",
  },
  {
    icon: WandSparkles,
    title: "Campaign Studio+",
    soon: true,
    body: "Tell it about your event and get a full content plan: Reels, graphics, polls and reminders, with what to make and a caption for each.",
  },
  {
    icon: Sparkles,
    title: "AI captions",
    soon: true,
    body: "Stuck on words? Describe the vibe in a line and get a caption that fits your photo and your platforms.",
  },
];

const STEPS = [
  { title: "Create your workspace", body: "Add your organization's name and logo. It takes a minute." },
  {
    title: "Connect your accounts",
    body: "Link LinkedIn with its official sign-in today. Instagram and TikTok are opening to early access users first.",
  },
  { title: "Plan, schedule, relax", body: "Write once, pick a time, and let Amplo post it for you." },
];

const PLANS = [
  {
    name: "Free",
    price: "₦0",
    note: "For trying Amplo and small groups",
    items: [
      "Post to every platform that's open to you",
      "2 workspaces, 3 accounts in each",
      "You plus 2 teammates",
      "10 posts scheduled ahead at a time",
      "1 active event campaign",
      "3 saved hashtag sets",
      "1 GB media library",
    ],
  },
  {
    name: "Pro",
    price: "₦5,000",
    per: "/month",
    note: "For one organization's social team",
    featured: true,
    items: [
      "Everything in Free, plus:",
      "3 workspaces, 10 accounts in each",
      "Up to 10 teammates",
      "Unlimited scheduling and event campaigns",
      "100 AI captions a month (coming soon)",
      "5 Campaign Studio+ plans a month (coming soon)",
      "Posting to X, up to a monthly limit (coming soon)",
      "10 GB media library",
      "Priority support",
    ],
  },
  {
    name: "Team",
    price: "₦15,000",
    per: "/month",
    note: "For agencies and busy organizations",
    items: [
      "Everything in Pro, plus:",
      "5 workspaces, 25 accounts in each",
      "Unlimited teammates",
      "500 AI captions a month (coming soon)",
      "20 Campaign Studio+ plans a month (coming soon)",
      "A higher monthly limit for X (coming soon)",
      "50 GB media library",
    ],
  },
];

const FAQS = [
  {
    q: "Do my teammates need our social media passwords?",
    a: "No. An admin connects each account once using the platform's official sign-in. Teammates can then write and schedule posts without ever seeing a password.",
  },
  {
    q: "Which platforms can I post to?",
    a: "LinkedIn profiles are open to everyone. Instagram and TikTok are in early access while those platforms review Amplo, so ask for a spot and we'll let you know when yours opens. Facebook Pages, Threads and YouTube Shorts are planned next, and X is planned for the Pro and Team plans.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes. Amplo works in any phone or computer browser, and you can add it to your home screen so it opens just like an app.",
  },
  {
    q: "What if a post doesn't go out?",
    a: "Amplo tells you straight away and explains what happened. You can try again in one tap.",
  },
  {
    q: "How will I pay?",
    a: "In naira, through Paystack, by card, bank transfer or USSD. Payments open soon; until then everyone can use Amplo for free.",
  },
  {
    q: "Is my information safe?",
    a: "Each workspace's posts, media and team are walled off from every other workspace, and account connections are stored encrypted. Amplo never asks for or stores your social media passwords.",
  },
];

/** The hero picture: a phone showing the week's posts, with two floating cards. */
function HeroVisual() {
  const rows = [
    { day: "Mon", time: "6:00 PM", title: "Save the date: Freshers' Night", p: ["instagram", "linkedin"], s: "Posted" },
    { day: "Wed", time: "12:00 PM", title: "Meet the speakers", p: ["linkedin"], s: "Scheduled" },
    { day: "Fri", time: "9:00 AM", title: "One week to go", p: ["instagram", "tiktok"], s: "Scheduled" },
  ];
  return (
    <div className="site-visual" aria-hidden="true">
      <div className="site-phone">
        <div className="site-phone-top">
          <span className="brand-name">
            <Logo height={18} />
          </span>
          <span className="site-dot" />
        </div>
        <p className="site-phone-hello">Good evening, Tolu</p>
        <p className="site-phone-sub">3 posts this week</p>
        <div className="site-phone-list">
          {rows.map((r) => (
            <div key={r.title} className="site-post">
              <div className="site-post-day">
                <b>{r.day}</b>
                <span>{r.time}</span>
              </div>
              <div className="site-post-body">
                <b>{r.title}</b>
                <span className="site-post-meta">
                  {r.p.map((p) => (
                    <PlatformBadge key={p} platform={p} size={16} />
                  ))}
                  <span className={`site-chip ${r.s === "Posted" ? "ok" : ""}`}>{r.s}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="site-float site-float-1">
        <BellRing aria-hidden="true" />
        <span>
          <b>It&apos;s live on Instagram</b>
          <span>Save the date: Freshers&apos; Night</span>
        </span>
      </div>
      <div className="site-float site-float-2">
        <span className="site-float-tag">Campaign Studio+ (coming soon)</span>
        <b>Committee hype Reel</b>
        <span>3 members, 3 seconds each, end on the flyer.</span>
      </div>
    </div>
  );
}

export default async function Landing() {
  await connection(); // per request: signed-in people go straight to their Home
  if (missingEnv().length === 0 && (await getUser())) redirect("/home");

  return (
    <div className="site">
      <header className="site-nav">
        <Link href="/" className="brand-name site-logo" aria-label={APP_NAME}>
          <Logo height={26} />
        </Link>
        <nav className="site-links" aria-label="Sections">
          <a href="#features">Features</a>
          <a href="#studio">Campaign Studio+</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="site-nav-cta">
          <Link href="/login" className="button ghost small">
            Sign in
          </Link>
          <Link href="/login" className="button small">
            Get started
          </Link>
        </div>
      </header>

      <main>
        <section className="site-hero">
          <Shape name="waves" className="site-hero-waves" />
          <Shape name="sparkle" className="site-hero-sparkle" />
          <div className="site-hero-text">
            <span className="site-eyebrow">Social media made simple for teams</span>
            <h1>Write once. Post everywhere.</h1>
            <p>
              Plan, schedule and publish your social media from one place. Bring your whole team, and give every event
              its own plan.
            </p>
            <div className="site-hero-cta">
              <Link href="/login" className="button site-btn-light">
                Get started free <ArrowRight aria-hidden="true" />
              </Link>
              <a href="#early-access" className="button site-btn-outline">
                Get early access
              </a>
            </div>
            <p className="site-hero-small">
              Free for now. LinkedIn is open to everyone; Instagram and TikTok are in early access.
            </p>
          </div>
          <HeroVisual />
        </section>

        <section className="site-platforms" aria-label="Supported platforms">
          <span className="site-platforms-label">Posts to</span>
          {["linkedin", "instagram", "tiktok"].map((p) => (
            <span key={p} className="site-platform">
              <PlatformBadge platform={p} size={26} />
              {p === "linkedin" ? "LinkedIn" : p === "tiktok" ? "TikTok" : "Instagram"}
              {p !== "linkedin" && <span className="site-soon">Early access</span>}
            </span>
          ))}
          <span className="site-platform soon">Facebook Pages, Threads and YouTube Shorts coming soon</span>
        </section>

        <section className="site-section" id="features">
          <div className="site-head">
            <h2>Everything your social team needs</h2>
            <p>From one post to a whole campaign, Amplo keeps your team organized and your accounts busy.</p>
          </div>
          <div className="site-features">
            {FEATURES.map((f) => (
              <article key={f.title} className="site-feature">
                <span className="site-feature-icon">
                  <f.icon aria-hidden="true" />
                </span>
                <h3>
                  {f.title} {f.soon && <span className="site-soon">Coming soon</span>}
                </h3>
                <p>{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="site-section site-studio" id="studio">
          <div className="site-studio-text">
            <span className="site-eyebrow dark">Coming soon</span>
            <h2>Campaign Studio+</h2>
            <p>
              Have an event coming up and no idea what to post? Tell Campaign Studio+ who it&apos;s for, what you want
              and what you have to work with. It checks what&apos;s trending and plans your content from today until
              after the event.
            </p>
            <ul className="site-ticks">
              <li>
                <Check aria-hidden="true" /> Reels, carousels, graphics, polls and live coverage
              </li>
              <li>
                <Check aria-hidden="true" /> What to film or design, step by step
              </li>
              <li>
                <Check aria-hidden="true" /> A ready-to-post caption for every idea
              </li>
              <li>
                <Check aria-hidden="true" /> One tap to put ideas on your calendar
              </li>
            </ul>
          </div>
          <div className="site-ideas" aria-label="Example ideas">
            <span className="site-ideas-label">Example plan</span>
            {[
              {
                when: "2 weeks before",
                f: "Reel",
                t: "Committee hype Reel",
                d: "Three organizers, one line each: what they can't wait for.",
              },
              {
                when: "1 week before",
                f: "Poll",
                t: "Pick the opening song",
                d: "A story poll with two tracks. The winner opens the night.",
              },
              {
                when: "Day after",
                f: "Carousel",
                t: "Photo dump and thank you",
                d: "Ten favourite moments, with a thank-you to every guest.",
              },
            ].map((i) => (
              <div key={i.t} className="site-idea">
                <span className="site-idea-when">{i.when}</span>
                <span className="site-idea-tag">{i.f}</span>
                <b>{i.t}</b>
                <span>{i.d}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="site-section">
          <div className="site-head">
            <h2>Up and running in minutes</h2>
          </div>
          <ol className="site-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="site-step-num">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="site-section site-local">
          <Shape name="blob-2" className="site-local-blob" />
          <div className="site-head">
            <h2>Built for teams like yours</h2>
            <p>
              Student associations, churches, NGOs, small businesses and agencies: Amplo is made for groups that share
              the work and change hands.
            </p>
          </div>
          <div className="site-local-grid">
            <div>
              <b>Priced in naira</b>
              <span>No dollar cards needed. When payments open, pay by card, bank transfer or USSD.</span>
            </div>
            <div>
              <b>Invite on WhatsApp</b>
              <span>Send teammates their invite link where they already are.</span>
            </div>
            <div>
              <b>Smooth handovers</b>
              <span>See who connected each account, and hand over cleanly when roles change.</span>
            </div>
            <div>
              <b>Works on any phone</b>
              <span>Add it to your home screen and it opens like an app.</span>
            </div>
          </div>
        </section>

        <section className="site-section" id="pricing">
          <div className="site-head">
            <h2>Simple pricing</h2>
            <p>Start free. Upgrade when you want AI help and more room.</p>
          </div>
          <p className="site-early">Payments open soon. Until then, everyone can use Amplo for free.</p>
          <div className="site-plans">
            {PLANS.map((p) => (
              <article key={p.name} className={`site-plan${p.featured ? " featured" : ""}`}>
                {p.featured && <span className="site-plan-badge">Most popular</span>}
                <h3>{p.name}</h3>
                <p className="site-plan-price">
                  <b>{p.price}</b>
                  {p.per && <span>{p.per}</span>}
                </p>
                <p className="site-plan-note">{p.note}</p>
                <ul>
                  {p.items.map((it) => (
                    <li key={it}>
                      <Check aria-hidden="true" /> {it}
                    </li>
                  ))}
                </ul>
                {p.name === "Free" ? (
                  <Link href="/login" className="button block">
                    Start free
                  </Link>
                ) : (
                  <span className="site-plan-soon">Coming soon</span>
                )}
              </article>
            ))}
          </div>
        </section>

        <section className="site-section site-access" id="early-access">
          <div className="site-head">
            <h2>Get early access</h2>
            <p>
              Instagram and TikTok are opening a few people at a time. Tell us what you use and we&apos;ll email you
              when there&apos;s a spot.
            </p>
          </div>
          <EarlyAccessForm />
        </section>

        <section className="site-section site-faq" id="faq">
          <div className="site-head">
            <h2>Questions, answered</h2>
          </div>
          <div className="site-faq-list">
            {FAQS.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="site-final">
          <Shape name="wave-rings" className="site-final-rings" />
          <h2>Ready to give your socials a lift?</h2>
          <p>Set up your workspace in a minute. It&apos;s free to start.</p>
          <Link href="/login" className="button site-btn-light">
            Get started free <ArrowRight aria-hidden="true" />
          </Link>
        </section>
      </main>

      <footer className="site-footer">
        <span className="brand-name">
          <Logo height={22} />
        </span>
        <nav aria-label="Legal">
          <Link href="/login">Sign in</Link>
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/data-deletion">Data deletion</Link>
        </nav>
        <span className="small muted">© {new Date().getFullYear()} Amplo</span>
      </footer>
    </div>
  );
}

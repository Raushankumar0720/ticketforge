import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  Calendar,
  ChevronDown,
  FileSpreadsheet,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
  WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import { api, getStoredUser } from '../services/api';

const BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'Zero Overselling',
    desc: 'Database row locks stop double-bookings even when 500 students buy at once.',
  },
  {
    icon: WifiOff,
    title: 'Works Without Wi-Fi',
    desc: 'Scan and verify QR passes offline at the gate; syncs automatically later.',
  },
  {
    icon: FileSpreadsheet,
    title: '1-Click Audit Export',
    desc: 'Track live revenue, gate volunteer counts, and export clean Excel sheets.',
  },
];

const FAQS = [
  {
    q: 'What if venue Wi-Fi drops at the gate?',
    a: 'Volunteers cache the ticket list in IndexedDB once before doors open. QR scanning keeps working completely offline and syncs automatically later.',
  },
  {
    q: 'Can someone reuse a screenshot of a QR code?',
    a: 'No. Every pass uses an HMAC-SHA256 signed token. The first scan admits the guest; every repeat scan flashes a red DUPLICATE alert.',
  },
  {
    q: 'Does it cost anything to set up?',
    a: '₹0 setup and ₹0 for free events. Paid tickets only carry standard Razorpay gateway fees (typically ~2% + GST).',
  },
  {
    q: 'What happens if two buyers click checkout on the last ticket?',
    a: 'PostgreSQL row-level locks reserve inventory atomically and hold the ticket for 10 minutes while payment completes—preventing overselling.',
  },
  {
    q: 'How do attendees receive their QR tickets?',
    a: 'Passes appear immediately after payment with 1-click Save PNG and Save PDF buttons, arrive via email with an inline QR image, and can be recovered anytime on /lookup.',
  },
  {
    q: 'Do buyers need to create an account or password?',
    a: 'No. Guests book in seconds using only their Name and Email or Phone Number.',
  },
  {
    q: 'Can tickets be transferred or refunded?',
    a: 'Yes. On /lookup, attendees can transfer a pass to a friend (which invalidates the old QR immediately) or submit a refund request for organizer approval.',
  },
  {
    q: 'How do organizer payouts & RBI KYC compliance work?',
    a: 'Ticket collections route through verified College Activity Funds, Registered Societies, or Official Vendor Accounts—never personal savings or UPI accounts.',
  },
];

export function LandingPage() {
  const user = getStoredUser();
  const { hash } = useLocation();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [liveEvents, setLiveEvents] = useState<
    Array<{
      id: string;
      slug: string;
      title: string;
      venue: string;
      bannerUrl: string | null;
      eventDate: string;
      orgName: string;
      lowestPrice: number;
      totalRemaining: number;
    }>
  >([]);

  useEffect(() => {
    api
      .listPublicEvents()
      .then((res) =>
        setLiveEvents(
          (res.events || []).filter((ev) => new Date(ev.eventDate).getTime() >= Date.now()),
        ),
      )
      .catch(() => {})
      .finally(() => setEventsLoading(false));
  }, []);

  useEffect(() => {
    if (hash === '#events') {
      setTimeout(() => {
        document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    }
  }, [hash, liveEvents.length]);

  const primaryHref = user ? (user.role === 'volunteer' ? '/gate' : '/dashboard') : '/auth';
  const primaryLabel = user
    ? user.role === 'volunteer'
      ? 'Open Gate Scanner'
      : 'Go to Dashboard'
    : 'Launch an event free';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="mx-auto max-w-6xl px-4 py-8 sm:py-10 space-y-10"
    >
      {/* Split Hero — Understood in 3 Seconds */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-7 sm:p-12 shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-violet-500/10 blur-3xl"
        />

        <div className="relative grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
              <Sparkles size={13} /> For College Fests, Workshops &amp; Live Events
            </span>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08]">
              Sell out faster.{' '}
              <span className="text-violet-600">Scan offline.</span>
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-md">
              Launch your event page in 60 seconds with zero-oversell checkout, instant QR tickets, and live gate
              stats.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={primaryHref}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-violet-600/20 transition hover:bg-violet-500"
              >
                {primaryLabel} <ArrowRight size={16} />
              </Link>
              {liveEvents[0] ? (
                <Link
                  to={`/e/${liveEvents[0].slug}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-5 py-3.5 text-sm font-semibold text-violet-700 transition hover:bg-violet-100"
                >
                  Try Live Event <ArrowRight size={15} />
                </Link>
              ) : (
                <Link
                  to="/lookup"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Find My Ticket
                </Link>
              )}
            </div>

            <p className="text-xs font-medium text-slate-500">
              ₹0 setup fee · Works on any phone · UPI &amp; card checkout via Razorpay
            </p>

            <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-5 max-w-md">
              <div>
                <div className="text-lg font-extrabold text-slate-900">0%</div>
                <div className="text-xs text-slate-500">Oversell risk</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-slate-900">Offline</div>
                <div className="text-xs text-slate-500">Gate scanner</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-slate-900">₹0</div>
                <div className="text-xs text-slate-500">Setup fee</div>
              </div>
            </div>
          </div>

          {/* Right: Visual 3-Step Flow */}
          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 shadow-xl shadow-slate-200/50">
              <div className="flex items-center justify-between mb-3 px-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Live Fest Workflow
                </span>
                <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Sample Preview
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-violet-600">
                    1. Publish Event
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">Synapse Fest 2026</div>
                </div>
                <span className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white">
                  ₹299 · Buy
                </span>
              </div>

              <div className="flex justify-center py-1.5 text-slate-300">
                <ArrowDown size={16} />
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <QrCode size={24} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    2. Instant QR Pass
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate">Rohan Verma · VIP Pass</div>
                </div>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Paid
                </span>
              </div>

              <div className="flex justify-center py-1.5 text-slate-300">
                <ArrowDown size={16} />
              </div>

              <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50 p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-emerald-950">3. ADMITTED AT GATE</div>
                    <div className="text-[11px] text-emerald-800">Verified offline · No duplicates</div>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-emerald-700 tabular-nums">342 / 400</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Upcoming Events Directory */}
      {(eventsLoading || liveEvents.length > 0) && (
        <section id="events" className="space-y-4 scroll-mt-20">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Upcoming Live Events</h2>
              <p className="text-xs text-slate-500 mt-0.5">Browse published events and test instant QR checkout</p>
            </div>
            <Link to="/lookup" className="text-xs font-semibold text-violet-600 hover:underline">
              Find existing pass →
            </Link>
          </div>
          {eventsLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 animate-pulse">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-24 rounded bg-slate-200" />
                      <div className="h-5 w-16 rounded-full bg-slate-100" />
                    </div>
                    <div className="h-5 w-3/4 rounded bg-slate-200" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 rounded bg-slate-100" />
                      <div className="h-3.5 w-44 rounded bg-slate-100" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                    <div className="h-3.5 w-20 rounded bg-slate-100" />
                    <div className="h-3.5 w-12 rounded bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {liveEvents.slice(0, 6).map((ev) => (
              <Link
                key={ev.id}
                to={`/e/${ev.slug}`}
                className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-600 truncate">
                      {ev.orgName}
                    </span>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 shrink-0">
                      {ev.lowestPrice === 0 ? 'Free' : `From ₹${ev.lowestPrice}`}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-violet-700 transition line-clamp-1">
                    {ev.title}
                  </h3>
                  <div className="space-y-1 text-xs text-slate-500">
                    <div className="flex items-center gap-1.5 truncate">
                      <Calendar size={12} className="shrink-0 text-slate-400" />
                      {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin size={12} className="shrink-0 text-slate-400" />
                      {ev.venue}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-500 tabular-nums">{ev.totalRemaining} passes left</span>
                  <span className="font-semibold text-violet-600 inline-flex items-center gap-1">
                    Book <ArrowRight size={13} />
                  </span>
                </div>
              </Link>
            ))}
            </div>
          )}
        </section>
      )}

      {/* 3 Punchy Benefits */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {BENEFITS.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 border border-violet-100">
              <Icon size={20} />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">{title}</h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{desc}</p>
          </div>
        ))}
      </section>

      {/* Compact FAQ */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-sm space-y-3">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold text-slate-900">Quick Answers</h2>
          <Link to="/pricing" className="text-xs font-semibold text-violet-600 hover:underline">
            See pricing &amp; calculator →
          </Link>
        </div>
        {FAQS.map((item, idx) => {
          const isOpen = openFaq === idx;
          return (
            <div key={item.q} className="rounded-xl border border-slate-200/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-3 bg-slate-50/60 px-4 py-3 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                <span>{item.q}</span>
                <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && <div className="px-4 py-3 text-xs sm:text-sm text-slate-600 bg-white">{item.a}</div>}
            </div>
          );
        })}
      </section>

      {/* Final Action Band */}
      <section className="rounded-3xl bg-gradient-to-r from-violet-600 to-indigo-600 p-7 sm:p-9 text-white shadow-sm flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-100">
            <Users size={14} /> Built for fast campus &amp; community launches
          </div>
          <h2 className="mt-1 text-xl sm:text-2xl font-extrabold">Ready to host your next event?</h2>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <Link
            to={primaryHref}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-violet-700 hover:bg-violet-50"
          >
            {primaryLabel} <ArrowRight size={15} />
          </Link>
          <Link
            to="/pricing"
            className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
          >
            Pricing
          </Link>
        </div>
      </section>
    </motion.div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Ticket, LogOut, ShieldCheck, LayoutDashboard, PlusCircle, Search, X, Menu, Calendar } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { clearAuth, getStoredUser } from '../services/api';
import { ThemeToggle } from '../utils/theme';

const prefetched = new Set<string>();
function prefetchRoute(path: string) {
  if (prefetched.has(path)) return;
  prefetched.add(path);
  if (path === '/dashboard') import('../routes/DashboardPage');
  else if (path === '/gate') import('../routes/CheckInPage');
  else if (path === '/events/new') import('../routes/EventCreatePage');
  else if (path === '/lookup') import('../routes/LookupPage');
  else if (path === '/auth') import('../routes/AuthPage');
}

export function Navbar() {
  const user = getStoredUser();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen]);

  const handleConfirmLogout = () => {
    clearAuth();
    setConfirmOpen(false);
    toast.success('Logged out');
    navigate('/auth');
  };

  const navLinkClass = (path: string, fullWidth = false) =>
    `inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
      fullWidth ? 'w-full' : ''
    } ${
      pathname === path
        ? 'bg-violet-50 text-violet-700 font-semibold border border-violet-200'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <>
      <nav className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
              <Ticket size={16} />
            </div>
            <span>TicketForge</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-2">
            <Link
              to="/#events"
              className={navLinkClass('/#events')}
              onClick={(e) => {
                if (pathname === '/') {
                  e.preventDefault();
                  document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            >
              <Calendar size={15} /> Browse Events
            </Link>
            <Link
              to="/lookup"
              className={navLinkClass('/lookup')}
              onMouseEnter={() => prefetchRoute('/lookup')}
              onFocus={() => prefetchRoute('/lookup')}
            >
              <Search size={15} /> Find Ticket
            </Link>
            {user ? (
              <>
                {user.role === 'owner' && (
                  <>
                    <Link
                      to="/dashboard"
                      className={navLinkClass('/dashboard')}
                      onMouseEnter={() => prefetchRoute('/dashboard')}
                      onFocus={() => prefetchRoute('/dashboard')}
                    >
                      <LayoutDashboard size={15} /> Dashboard
                    </Link>
                    <Link
                      to="/events/new"
                      className={navLinkClass('/events/new')}
                      onMouseEnter={() => prefetchRoute('/events/new')}
                      onFocus={() => prefetchRoute('/events/new')}
                    >
                      <PlusCircle size={15} /> New Event
                    </Link>
                  </>
                )}
                <Link
                  to="/gate"
                  className={navLinkClass('/gate')}
                  onMouseEnter={() => prefetchRoute('/gate')}
                  onFocus={() => prefetchRoute('/gate')}
                >
                  <ShieldCheck size={15} /> Gate Scanner
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                >
                  <LogOut size={15} /> Logout
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                onMouseEnter={() => prefetchRoute('/auth')}
                onFocus={() => prefetchRoute('/auth')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 transition hover:bg-violet-500"
              >
                Organizer Login
              </Link>
            )}
            <ThemeToggle />
          </div>

          {/* Mobile Hamburger Button */}
          <div className="flex md:hidden items-center gap-2">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden border-t border-slate-200/80 bg-white md:hidden"
            >
              <div className="space-y-1.5 px-4 py-3">
                <Link to="/lookup" className={navLinkClass('/lookup', true)}>
                  <Search size={16} /> Find Ticket
                </Link>
                {user ? (
                  <>
                    {user.role === 'owner' && (
                      <>
                        <Link to="/dashboard" className={navLinkClass('/dashboard', true)}>
                          <LayoutDashboard size={16} /> Dashboard
                        </Link>
                        <Link to="/events/new" className={navLinkClass('/events/new', true)}>
                          <PlusCircle size={16} /> New Event
                        </Link>
                      </>
                    )}
                    <Link to="/gate" className={navLinkClass('/gate', true)}>
                      <ShieldCheck size={16} /> Gate Scanner
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        setConfirmOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-100"
                    >
                      <LogOut size={16} /> Logout
                    </button>
                  </>
                ) : (
                  <Link
                    to="/auth"
                    className="flex w-full items-center justify-center rounded-xl bg-violet-600 px-3.5 py-2.5 text-sm font-semibold text-white"
                  >
                    Organizer Login
                  </Link>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      <AnimatePresence>
        {confirmOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => setConfirmOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-dialog-title"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 border border-rose-200">
                    <LogOut size={18} className="text-rose-600" />
                  </div>
                  <h3 id="logout-dialog-title" className="text-base font-bold text-slate-900">
                    Confirm Logout
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="mt-3 text-sm text-slate-600">
                Are you sure you want to sign out of <span className="text-slate-900 font-semibold break-all">{user?.email}</span>?
              </p>

              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLogout}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500"
                >
                  Yes, Logout
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

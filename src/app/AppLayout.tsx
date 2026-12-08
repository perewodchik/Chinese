import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useUser } from '../features/auth/session';
import { useSignOut } from '../features/auth/useSignOut';
import { useCardsToday } from '../features/shared/cardsToday';
import { CharViewer } from '../features/library/CharViewer';
import { ItemDrawer } from '../features/library/ItemDrawer';
import { ProgressDrawer } from '../features/library/ProgressDrawer';
import { LegacyWorkNotice } from '../features/settings/LegacyWorkNotice';
import { WordDrawer } from '../features/words/WordDrawer';
import { WordSide } from './WordSide';
import { dockablePath, useWordDock } from '../navigation/wordDock';
import { isWordId } from '../domain/ids';
import { useItemDrawer } from '../navigation/itemDrawer';
import { useProgressDrawer } from '../navigation/progressDrawer';
import { isSpeakSectionEnabled } from '../navigation/features';
import { paths } from '../navigation/paths';
import { useScrollRestoration } from '../navigation/useScrollRestoration';
import { useStore, useSyncStatus } from '../store/store';
import { useActivityReport } from './activityReport';
import { useCatalogReport } from './catalogReport';
import { useErrorReport } from './errorReport';
import { useColorScheme } from '../ui/colorScheme';
import { useSheetDrag } from '../ui/useSheetDrag';
import { useFocusTrap } from '../ui/useFocusTrap';
import { Icon } from '../ui/Icon';
import { feedbackUrl } from '../platform/feedback';

/** A review sitting's address: one drill, the words, the daily session, the cards, or the day's lesson. */
const SITTING = /^\/(review\/(recognise|sound|tone|confuse|word|write|words|session)|learn|cards\/session)\/?$/;

/** Where each section of Me lives, so its tab stays lit while you are in one of them. */
const MORE_PATHS = ['/videos', '/play', '/progress', '/account', '/settings', '/admin', '/feedback'];

/**
 * The frame every signed-in page sits in: the sections, the page, and the
 * drawer for a character or a word.
 *
 * Four places and Me for everything else (V1): Read, where the app opens;
 * Cards, the one thing to do every day, with a quiet dot while some wait;
 * Speak (when isSpeakSectionEnabled); Library. On a phone they
 * sit along the bottom edge, where a thumb already is, and never scroll, and
 * Me opens a sheet. On an iPad or a computer, where the rail on the left has
 * the room, Me's places stand in the rail too, under the four, with your
 * name's letter at its foot for the account: one tap to any of them. Each is
 * named in English with its character above it — 读 卡 说 字 我 — which is
 * one more thing read every day. Today is gone (V2): the day's cards are
 * also a line at the top of Read.
 */
export function AppLayout() {
  const theme = useStore((s) => s.settings.theme);
  const user = useUser();
  const { pathname } = useLocation();
  const drawer = useItemDrawer();
  const viewing = new URLSearchParams(useLocation().search).has('view');
  const progress = useProgressDrawer();
  const main = useRef<HTMLElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [more, setMore] = useState(false);
  // A sitting has the whole screen: the question and its own way out, nothing
  // else to glance at or tap by mistake.
  const sitting = SITTING.test(pathname) || pathname.startsWith('/speaking/say/');
  // Reading has the screen edge to edge; on a phone the text page has its own
  // bar and dock, and the sections wait behind its back button.
  const immersive = /^\/read\/text\//.test(pathname);
  // On a wide screen, pinned: words open in a column of their own to the right,
  // where words are what the page is about (reading, the library). Elsewhere,
  // and in a sitting, a word opens over the page as before.
  const docked = useWordDock() && !sitting && dockablePath(pathname);

  useColorScheme(theme);
  useScrollRestoration(main);
  useActivityReport();
  useCatalogReport();
  useErrorReport();
  useEffect(() => {
    // The fonts for printing, fetched once the page has settled; the PDF code is its own piece (R5).
    import('../pdf/fonts').then((m) => m.preloadFonts()).catch(() => undefined);
  }, []);
  // Going somewhere closes the sheet that took you there.
  useEffect(() => setMore(false), [pathname]);

  const sections = [
    { to: paths.read(), han: '读', label: 'Read', also: [] as string[] },
    { to: paths.cards(), han: '卡', label: 'Cards', also: ['/review', '/learn'] },
    ...(isSpeakSectionEnabled ? [{ to: paths.speaking(), han: '说', label: 'Speak', also: [] as string[] }] : []),
    { to: paths.library(), han: '字', label: 'Library', also: ['/families'] },
  ];
  const lit = (s: (typeof sections)[number]) =>
    pathname.startsWith(s.to) || s.also.some((p) => pathname.startsWith(p));
  const inMore = !sections.some(lit) && MORE_PATHS.some((p) => pathname.startsWith(p));

  return (
    <div className="app" data-focus={sitting || undefined} data-immersive={immersive || undefined} data-docked={docked || undefined}>
      <nav className="nav" aria-label="Sections">
        {sections.map((s) => (
          <Link key={s.to} to={s.to} className="nav-tab" aria-current={lit(s) ? 'page' : undefined}>
            <span className="nav-ic hanzi" aria-hidden>
              {s.han}
              {s.to === paths.cards() && <CardsDot />}
            </span>
            {s.label}
          </Link>
        ))}
        {/* Me's places, in the rail itself on anything wider than a phone. */}
        {MORE.map((m) => (
          <Link key={m.to} to={m.to} className="nav-tab nav-wide" aria-current={pathname.startsWith(m.to) ? 'page' : undefined}>
            <span className="nav-ic hanzi" aria-hidden>
              {m.han}
            </span>
            {m.label}
          </Link>
        ))}
        <FeedbackTab current={pathname.startsWith('/feedback')} />
        <Link to={paths.account()} className="nav-tab nav-wide nav-account" aria-current={pathname.startsWith('/account') ? 'page' : undefined}>
          <span className="nav-ic" aria-hidden>
            <span className="avatar">{[...user.username][0]?.toUpperCase()}</span>
            <SyncDot />
          </span>
          Account
        </Link>
        <button
          ref={moreButton}
          className="nav-tab nav-more"
          aria-haspopup="dialog"
          aria-expanded={more}
          aria-current={inMore ? 'page' : undefined}
          onClick={() => setMore((m) => !m)}
        >
          <span className="nav-ic hanzi" aria-hidden>
            我
            <SyncDot />
          </span>
          Me
        </button>
      </nav>

      <main className="main" ref={main}>
        <div className="page">
          <LegacyWorkNotice />
          <Outlet />
        </div>
      </main>

      {more && <MoreSheet anchor={moreButton} onClose={() => setMore(false)} />}

      {viewing && <CharViewer />}

      {docked && <WordSide item={drawer.item} onClose={drawer.clear} />}

      {!docked &&
        drawer.item &&
        (isWordId(drawer.item) ? (
          <WordDrawer id={drawer.item} onClose={drawer.close} />
        ) : (
          <ItemDrawer id={drawer.item} onClose={drawer.close} />
        ))}
      {progress.open && (docked || !drawer.item) && <ProgressDrawer onClose={progress.close} />}
    </div>
  );
}

/**
 * A dot in ink on Cards while some wait today: there are cards, never a
 * count of what is overdue.
 */
function CardsDot() {
  const { count } = useCardsToday();
  return count > 0 ? <i className="nav-dot" data-quiet="" aria-label="Cards waiting" /> : null;
}

/** A dot on Me when the work on screen has not reached the server: the one thing worth interrupting for. */
function SyncDot() {
  const status = useSyncStatus();
  const trouble = status && (status.phase === 'offline' || status.phase === 'failing' || status.phase === 'signed-out');
  return trouble ? <i className="nav-dot" aria-label="Not saved" /> : null;
}

/** Send feedback, in the rail: the site's own form, or the one set for the build. */
function FeedbackTab({ current }: { current: boolean }) {
  const user = useUser();
  const outside = feedbackUrl(window.location.pathname, user.username);
  const inner = (
    <>
      <span className="nav-ic hanzi" aria-hidden>
        言
      </span>
      Feedback
    </>
  );
  return outside ? (
    <a href={outside} className="nav-tab nav-wide" target="_blank" rel="noreferrer">
      {inner}
    </a>
  ) : (
    <Link to={paths.feedback(window.location.pathname)} className="nav-tab nav-wide" aria-current={current ? 'page' : undefined}>
      {inner}
    </Link>
  );
}

const MORE = [
  { to: paths.videos(), han: '视', label: 'Videos', blurb: 'Watch, write it out, check it' },
  { to: paths.play(), han: '玩', label: 'Play', blurb: 'Games and the walk through Beijing' },
  { to: paths.stats(), han: '进', label: 'Progress', blurb: 'Days, words and characters over time' },
  { to: paths.settings(), han: '设', label: 'Settings', blurb: isSpeakSectionEnabled ? 'Learning, speaking, keys, printing, the look' : 'Learning, keys, printing, the look' },
];

/**
 * Me, everything that is not one of the four places: a sheet from the bottom on a
 * phone, a panel beside the rail on anything wider. Your name, at the foot of
 * the sheet, is the account: who you are, security and your data.
 */
function MoreSheet({ anchor, onClose }: { anchor: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const user = useUser();
  const feedback = feedbackUrl(window.location.pathname, user.username);
  const { leave, leaving } = useSignOut();
  const panel = useRef<HTMLDivElement>(null);
  // R18: Tab stays inside the sheet while it is open.
  useFocusTrap(panel);
  // Beside the rail, the panel opens level with Me rather than at the foot
  // of the screen, a hand's width away from what was tapped.
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    const at = anchor.current?.getBoundingClientRect();
    const el = panel.current;
    if (!at || !el || !window.matchMedia('(min-width: 700px)').matches) return;
    setTop(Math.max(16, Math.min(at.top - 8, window.innerHeight - el.offsetHeight - 16)));
  }, [anchor]);
  // Pulled down, it goes the way it came, like every other sheet on a phone.
  const sheet = useSheetDrag(onClose);
  const { close } = sheet;

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', escape);
    panel.current?.focus();
    return () => document.removeEventListener('keydown', escape);
  }, [close]);

  return (
    <>
      <div className="more-scrim" data-leaving={sheet.leaving || undefined} onClick={close} onTouchMove={(e) => e.preventDefault()} />
      <div
        className="more-sheet"
        role="dialog"
        aria-label="Me"
        ref={panel}
        tabIndex={-1}
        {...sheet.sheetProps}
        style={top === null ? sheet.sheetProps.style : { ...sheet.sheetProps.style, top, bottom: 'auto' }}
      >
        <span className="sheet-grab" aria-hidden {...sheet.gripProps} />
        <div className="more-list">
          {MORE.map((m) => (
            <Link key={m.to} to={m.to} className="more-row">
              <span className="more-ic hanzi" aria-hidden>
                {m.han}
              </span>
              <span className="more-text">
                <b>{m.label}</b>
                <span className="small muted">{m.blurb}</span>
              </span>
              <Icon name="chevron" className="muted" />
            </Link>
          ))}
          {/* The site's own form (A12), unless a form elsewhere was set for the build (VITE_FEEDBACK_URL). */}
          {feedback ? (
            <a href={feedback} className="more-row" target="_blank" rel="noreferrer">
              <span className="more-ic hanzi" aria-hidden>
                言
              </span>
              <span className="more-text">
                <b>Send feedback</b>
                <span className="small muted">Something wrong, missing or good: say it in a short form</span>
              </span>
              <Icon name="chevron" className="muted" />
            </a>
          ) : (
            <Link to={paths.feedback(window.location.pathname)} className="more-row">
              <span className="more-ic hanzi" aria-hidden>
                言
              </span>
              <span className="more-text">
                <b>Send feedback</b>
                <span className="small muted">Something wrong, missing or good: a line or two</span>
              </span>
              <Icon name="chevron" className="muted" />
            </Link>
          )}
        </div>
        <div className="more-foot">
          <Link to={paths.account()} className="more-row">
            <span className="more-ic" aria-hidden>
              <span className="avatar">{[...user.username][0]?.toUpperCase()}</span>
            </span>
            <span className="more-text">
              <b>{user.username}</b>
              <span className="small muted">Your account, security and data</span>
            </span>
            <Icon name="chevron" className="muted" />
          </Link>
          {/* Whether the work is saved is said in Account › Your data, and by the dot on Me when it is not (P18). */}
          <div className="row more-sync">
            <span className="spacer" />
            <button className="btn quiet sm" onClick={() => void leave()} disabled={leaving}>
              {leaving ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpenCheck,
  ChartNoAxesCombined,
  Check,
  CircleCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  EllipsisVertical,
  FilePlus,
  GraduationCap,
  Layers3,
  PenLine,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Badge, BrandLogo, Button, Card, Navbar } from "../components/ui";
import { useTheme } from "../hooks/useTheme";

const NAV_ITEMS = [
  { id: "product", label: "Product" },
  { id: "workflow", label: "How it works" },
  { id: "educators", label: "For educators" },
  { id: "students", label: "For students" },
];

const CAPABILITIES = [
  {
    title: "Rubric-based evaluation",
    description:
      "Subjective answers receive criterion-wise scoring, partial marks, and feedback tied directly to your rubric.",
  },
  {
    Icon: CircleCheck,
    title: "MCQ grading",
    description:
      "Objective questions are graded accurately alongside written responses in a single assessment workflow.",
  },
  {
    Icon: ShieldCheck,
    title: "Exam integrity controls",
    description:
      "Fullscreen monitoring, tab visibility tracking, and clipboard controls support focused attempts.",
  },
  {
    Icon: FilePlus,
    title: "Exam and rubric setup",
    description:
      "Create structured questions, define grading criteria, attach briefs, and publish to sections.",
  },
  {
    Icon: ChartNoAxesCombined,
    title: "Assessment analytics",
    description:
      "Review score distributions, track completion, and inspect performance across every class section.",
  },
  {
    Icon: Download,
    title: "CSV and Excel reports",
    description:
      "Export clean assessment records and analytics summaries for department reviews and archiving.",
  },
];

const LANDING_FLASHCARDS = [
  {
    id: "fc-1",
    deck: "Lecture 9 · Attention & Transformers",
    prompt:
      "Why does scaled dot-product attention divide QKᵀ by √dk before passing scores into softmax?",
    answer:
      "As key dimension dk grows, the variance of Q·Kᵀ scales linearly with dk. Dividing by √dk restores unit variance so softmax avoids flat saturated tails where gradients vanish.",
  },
  {
    id: "fc-2",
    deck: "QUIZ 3 · Model Evaluation",
    prompt:
      "Why is standard accuracy misleading when a dataset has 2% positive and 98% negative labels?",
    answer:
      "A dummy classifier predicting every sample as negative achieves 98% accuracy while catching zero positives. PR-AUC and positive-class F1 evaluate minority detection honestly.",
  },
  {
    id: "fc-3",
    deck: "Slide 7 · Motivation & Self-Efficacy",
    prompt:
      "How do formative rubric comments influence student self-efficacy compared to raw numeric marks?",
    answer:
      "Specific, actionable comments show students exactly which steps are within reach next attempt, strengthening perceived competence and guiding targeted revision.",
  },
];

const HERO_COMPARISON_ROWS = [
  {
    criterion: "Semantic retrieval & chunking",
    note: "Explains embedding similarity and top-k context clearly",
    score: "3.5 / 3.5",
    tone: "text-[var(--color-primary)]",
  },
  {
    criterion: "Context grounding",
    note: "Constrains generation strictly to retrieved passages",
    score: "3.0 / 3.5",
    tone: "text-[var(--color-text)]",
  },
  {
    criterion: "Evaluation metrics",
    note: "Add faithfulness and retrieval recall@k checks",
    score: "1.5 / 3.0",
    tone: "text-[var(--color-warning)]",
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01.",
    title: "Author rubrics once, reuse across sections",
    desc: "Combine subjective prompts and multiple-choice items with weighted criteria, reference solutions, and scheduled exam windows.",
  },
  {
    num: "02.",
    title: "Pinpoint exact gaps in every written response",
    desc: "Replace bare numeric scores with structured diagnosis separating what earned credit, what went missing, and why marks changed.",
  },
  {
    num: "03.",
    title: "Keep final grading authority with educators",
    desc: "Review tab-visibility flags, adjust any criterion score inline before release, and keep a clean audit trail for each section.",
  },
  {
    num: "04.",
    title: "Turn returned scripts into focused revision",
    desc: "Students compare responses against model answers, resubmit revised assignments, and drill weak topics with flashcards.",
  },
];

const EDUCATOR_POINTS = [
  {
    title: "Create exams and rubrics",
    detail: "Write questions, set weighted criteria, and publish directly to sections.",
  },
  {
    title: "Review and adjust marks",
    detail: "Inspect criterion scores side by side and override whenever appropriate.",
  },
  {
    title: "Understand and export results",
    detail: "Review class analytics and download CSV or Excel reports in one click.",
  },
];

const STUDENT_POINTS = [
  {
    title: "Join and attempt exams",
    detail: "See upcoming deadlines and enter distraction-free assessment sessions.",
  },
  {
    title: "Submit typed or file work",
    detail: "Write responses directly or attach PDF, DOCX, text, and code files.",
  },
  {
    title: "Study with AI flashcards",
    detail: "Turn your course notes into focused flashcard decks before exam day.",
  },
];

const HeroAssessmentPreview = () => {
  const [gradingMode, setGradingMode] = useState("plixor");

  return (
    <div
      id="hero-result"
      className="w-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-lg)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3.5 sm:px-6">
        <div className="inline-flex items-center rounded-lg bg-[var(--color-surface-subtle)] p-1">
          {[
            { id: "traditional", label: "Traditional grading" },
            { id: "plixor", label: "With Plixor" },
          ].map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setGradingMode(mode.id)}
              aria-pressed={gradingMode === mode.id}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                gradingMode === mode.id
                  ? "bg-[var(--color-primary)] text-[var(--color-primary-text)] shadow-sm"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
        <span className="text-xs font-medium text-[var(--color-text-muted)]">
          Applied AI 401 · Midterm Q2
        </span>
      </div>

      <div className="p-4 sm:p-6 lg:px-9 lg:py-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[var(--color-text-muted)] m-0">
              {gradingMode === "plixor"
                ? "Evaluated against 3 published criteria"
                : "Final score recorded"}
            </p>
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] mt-2 mb-0">
              RAG architecture & hallucination control
            </h2>
          </div>
          <div className="text-right">
            <p className="text-3xl font-bold tabular-nums text-[var(--color-primary)] leading-none m-0">
              8<span className="text-base text-[var(--color-text-muted)]"> / 10</span>
            </p>
          </div>
        </div>

        <div
          aria-label="Score breakdown: 8 out of 10"
          className="mt-5 flex h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]"
        >
          <span className="w-[35%] bg-[var(--color-primary)]" />
          <span className="w-[30%] bg-[color-mix(in_srgb,var(--color-primary)_68%,white)]" />
          <span className="w-[15%] bg-[var(--color-warning)]" />
        </div>

        {gradingMode === "plixor" ? (
          <div className="mt-2 divide-y divide-[var(--color-border)]">
            {HERO_COMPARISON_ROWS.map((row) => (
              <div
                key={row.criterion}
                className="grid gap-1.5 py-3.5 text-[13px] sm:grid-cols-[minmax(150px,0.9fr)_minmax(0,1.4fr)_auto] sm:items-center sm:gap-4"
              >
                <span className="font-semibold text-[var(--color-text)]">
                  {row.criterion}
                </span>
                <span className="text-[var(--color-text-secondary)]">{row.note}</span>
                <span className={`font-bold tabular-nums sm:text-right ${row.tone}`}>
                  {row.score}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] px-4 py-5 sm:px-5">
            <p className="text-sm font-semibold text-[var(--color-text)] m-0">
              One final mark, without the diagnostic detail.
            </p>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)] mt-1.5 mb-0">
              Students see their score, but not which rubric criteria earned
              credit or what to improve next.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

const Reveal = ({ children, delay = 0, className = "" }) => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`scroll-reveal ${visible ? "scroll-reveal-visible" : ""} ${className}`}
    >
      {children}
    </div>
  );
};

export default function Landing() {
  const { appChromeStyle } = useTheme();
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [cardStatus, setCardStatus] = useState({ "fc-1": "mastered" });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState(NAV_ITEMS[0].id);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });
  const navRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const linkRefs = useRef({});
  const clickLockRef = useRef({ id: null, until: 0 });

  const updateIndicator = (targetId) => {
    const linkEl = linkRefs.current[targetId];
    const navEl = navRef.current;
    if (!linkEl || !navEl) return;
    setIndicator({
      left: linkEl.offsetLeft,
      width: linkEl.offsetWidth,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    updateIndicator(activeSection);
  }, [activeSection]);

  useEffect(() => {
    const handleResize = () => updateIndicator(activeSection);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [activeSection]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const closeOnOutsideClick = (event) => {
      if (!mobileMenuRef.current?.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    let rafId = null;

    const computeActive = () => {
      rafId = null;
      const lock = clickLockRef.current;
      if (lock.id && Date.now() < lock.until) {
        return;
      }
      clickLockRef.current = { id: null, until: 0 };

      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        setActiveSection(NAV_ITEMS[NAV_ITEMS.length - 1].id);
        return;
      }

      const threshold = 160;
      let nextActive = NAV_ITEMS[0].id;
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) {
          nextActive = item.id;
        }
      }
      setActiveSection(nextActive);
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(computeActive);
    };

    computeActive();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleNavClick = (event, id) => {
    event.preventDefault();
    setMobileMenuOpen(false);
    if (id === "get-started") {
      const section = document.getElementById(id);
      if (!section) return;
      section.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.replaceState(null, "", `#${id}`);
      return;
    }

    if (id === "top") {
      clickLockRef.current = { id: NAV_ITEMS[0].id, until: Date.now() + 700 };
      setActiveSection(NAV_ITEMS[0].id);
      window.scrollTo({ top: 0, behavior: "smooth" });
      window.history.replaceState(null, "", "#top");
      return;
    }

    const section = document.getElementById(id);
    if (!section) return;
    clickLockRef.current = { id, until: Date.now() + 850 };
    setActiveSection(id);
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  };

  const currentCard = LANDING_FLASHCARDS[cardIdx];
  const masteredCount = LANDING_FLASHCARDS.filter(
    (card) => cardStatus[card.id] === "mastered"
  ).length;
  const masteryPct = Math.round(
    (masteredCount / LANDING_FLASHCARDS.length) * 100
  );

  const handleSelectCard = (nextIndex) => {
    setFlipped(false);
    setCardIdx(
      (nextIndex + LANDING_FLASHCARDS.length) % LANDING_FLASHCARDS.length
    );
  };

  const handleRateCard = (status) => {
    setCardStatus((previous) => ({ ...previous, [currentCard.id]: status }));
    if (cardIdx < LANDING_FLASHCARDS.length - 1) {
      setFlipped(false);
      setCardIdx((index) => index + 1);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[var(--color-text)]" style={appChromeStyle}>
      <Navbar
        left={
          <a
            href="#top"
            onClick={(event) => handleNavClick(event, "top")}
            aria-label="PLIXOR home"
            className="flex items-center shrink-0 transition-opacity hover:opacity-85"
          >
            <BrandLogo size="md" typed colorStyle={{ color: "var(--color-navbar-text)" }} />
          </a>
        }
        center={
          <nav
            ref={navRef}
            aria-label="Main navigation"
            className="relative inline-flex items-center p-1 rounded-[var(--radius-full)] border"
            style={{
              borderColor: "var(--color-navbar-border)",
              background: "color-mix(in srgb, var(--color-navbar-text) 5%, transparent)",
            }}
          >
            <span
              aria-hidden="true"
              className="nav-pill-indicator absolute top-1 bottom-1 left-0 rounded-[var(--radius-full)] border pointer-events-none"
              style={{
                transform: `translateX(${indicator.left}px)`,
                width: `${indicator.width}px`,
                opacity: indicator.ready ? 1 : 0,
                background: "color-mix(in srgb, var(--color-navbar-text) 10%, var(--color-navbar))",
                borderColor: "var(--color-navbar-border)",
                boxShadow: "var(--shadow-xs)",
              }}
            />
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  ref={(el) => {
                    linkRefs.current[item.id] = el;
                  }}
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(event) => handleNavClick(event, item.id)}
                  className="relative z-10 px-4 py-1.5 rounded-[var(--radius-full)] text-sm font-medium whitespace-nowrap transition-colors duration-200"
                  style={{
                    color: isActive
                      ? "var(--color-navbar-text)"
                      : "var(--color-navbar-muted)",
                    fontWeight: isActive ? 600 : 500,
                  }}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        }
        right={
          <div className="flex items-center gap-2">
            <Link to="/login" className="hidden sm:inline-flex">
              <Button variant="navbar" size="sm">
                Sign in
              </Button>
            </Link>
            <a
              href="#get-started"
              onClick={(event) => handleNavClick(event, "get-started")}
              className="btn-fx btn-fx-primary hidden h-8 shrink-0 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border border-transparent bg-[var(--color-primary)] px-3 text-xs font-semibold text-[var(--color-primary-text)] shadow-[var(--shadow-xs)] transition-colors hover:bg-[var(--color-primary-hover)] md:inline-flex"
            >
              Get started
            </a>
            <div ref={mobileMenuRef} className="relative md:hidden">
              <button
                type="button"
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-landing-navigation"
                onClick={() => setMobileMenuOpen((open) => !open)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-navbar-border)] bg-transparent text-[var(--color-navbar-text)] transition-opacity hover:opacity-85"
              >
                <EllipsisVertical size={20} />
              </button>
              {mobileMenuOpen && (
                <nav
                  id="mobile-landing-navigation"
                  aria-label="Mobile navigation"
                  className="absolute right-0 top-full z-50 mt-2 w-[min(17rem,calc(100vw-1.5rem))] rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-[var(--shadow-lg)]"
                >
                  {NAV_ITEMS.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      aria-current={activeSection === item.id ? "location" : undefined}
                      onClick={(event) => handleNavClick(event, item.id)}
                      className="block rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)]"
                    >
                      {item.label}
                    </a>
                  ))}
                  <a
                    href="#get-started"
                    onClick={(event) => handleNavClick(event, "get-started")}
                    className="mt-1 block rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-primary)] transition-colors hover:bg-[var(--color-primary-soft)]"
                  >
                    Get started
                  </a>
                </nav>
              )}
            </div>
          </div>
        }
      />

      <main id="top" className="flex-1">
        <section
          id="product"
          aria-label="PLIXOR overview"
          className="section-anchor relative overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-bg)]"
        >
          <div
            aria-hidden="true"
            className="hero-grid-bg pointer-events-none absolute inset-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[190px] h-[380px] w-[min(920px,100vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-primary)_12%,transparent)_0%,transparent_70%)]"
          />

          <div className="relative mx-auto max-w-[1200px] px-5 pb-12 pt-14 sm:px-[28.8px] sm:pb-16 sm:pt-[76.8px]">
            <div className="mx-auto max-w-[820px] text-center">
              <p
                className="animate-rise-in text-[13.5px] font-semibold text-[var(--color-primary)] mb-3.5"
                style={{ animationDelay: "0ms" }}
              >
                Rubric-led assessment workspace
              </p>

              <h1
                className="animate-rise-in text-balance text-[clamp(2.55rem,5.4vw,4.55rem)] font-bold leading-[1.04] tracking-[-0.032em] text-[var(--color-text)] mb-0"
                style={{
                  animationDelay: "80ms",
                  fontFamily: "var(--font-display)",
                }}
              >
                Make every mark{" "}
                <span className="relative inline-block whitespace-nowrap text-[var(--color-primary)]">
                  explainable
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 280 14"
                    fill="none"
                    preserveAspectRatio="none"
                    className="hero-title-underline absolute -bottom-1 left-0 h-[9px] w-full sm:-bottom-1.5 sm:h-3"
                  >
                    <path
                      d="M3 10.5C68 3.2 192 2.4 277 8.5"
                      stroke="currentColor"
                      strokeOpacity="0.4"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                .
              </h1>

              <p
                className="animate-rise-in mx-auto mt-6 max-w-[54ch] text-base leading-[1.65] text-[var(--color-text-secondary)] sm:text-lg"
                style={{ animationDelay: "160ms" }}
              >
Automate exam grading against structured rubrics, give educators final sign-off on every mark, and turn missed concepts into focused flashcards.              </p>

              <div
                className="animate-rise-in mt-8 flex flex-wrap items-center justify-center gap-3"
                style={{ animationDelay: "230ms" }}
              >
                <Link to="/login?mode=register">
                  <Button
                    size="lg"
                    className="btn-fx-static h-12 min-w-[208px] rounded-xl px-6"
                  >
                    Create workspace
                  </Button>
                </Link>
                <a
                  href="#workflow"
                  onClick={(event) => handleNavClick(event, "workflow")}
                  className="btn-fx-static inline-flex h-12 min-w-[188px] items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-5 text-sm font-semibold text-[var(--color-text)] hover:border-[var(--color-primary-border)] hover:bg-[var(--color-primary-soft)]"
                >
                  See how it works
                </a>
              </div>
            </div>

            <div
              className="animate-scale-fade-in mx-auto mt-14 max-w-[880px] sm:mt-16"
              style={{ animationDelay: "300ms" }}
            >
              <HeroAssessmentPreview />
            </div>

            <div className="animate-rise-in mx-auto mt-9 grid max-w-[1140px] grid-cols-1 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] sm:grid-cols-3">
              {[
                { num: "01", label: "ASSESS", detail: "Questions backed by clear criteria." },
                { num: "02", label: "EVALUATE", detail: "Marks grounded in the rubric." },
                { num: "03", label: "REVIEW", detail: "Educators decide the final result." },
              ].map((item, index) => (
                <div
                  key={item.num}
                  className={`px-5 py-5 sm:px-6 ${
                    index > 0 ? "border-t border-[var(--color-border)] sm:border-t-0 sm:border-l" : ""
                  }`}
                >
                  <p className="text-xs font-semibold tracking-wider text-[var(--color-primary)] tabular-nums m-0">
                    {item.num} <span className="ml-2">{item.label}</span>
                  </p>
                  <p className="mt-2 text-base font-semibold leading-relaxed text-[var(--color-text)] mb-0">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <Reveal className="mx-auto mb-9 max-w-2xl text-center sm:mb-12">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-2">
                Assessment platform
              </div>
              <h2
                className="text-2xl font-bold tracking-tight text-[var(--color-text)] m-0 sm:text-4xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Everything your institution needs
              </h2>
              <p className="mt-3 mb-0 text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
                A unified workspace for authoring exams, grading submissions, and tracking learning outcomes.
              </p>
            </Reveal>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
              {CAPABILITIES.map(({ Icon, title, description }, idx) => (
                <Reveal key={title} delay={(idx % 2) * 65} className="min-w-0">
                  <Card interactive padding="sm" className="group h-full min-w-0 sm:p-5">
                    {Icon && (
                      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] transition-transform duration-200 group-hover:scale-105 sm:mb-4 sm:h-11 sm:w-11">
                        <Icon size={18} />
                      </div>
                    )}
                    <h3
                      className="text-sm font-bold leading-snug text-[var(--color-text)] m-0 sm:text-lg"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {title}
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed mt-2 mb-0 sm:text-sm">
                      {description}
                    </p>
                  </Card>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section
          id="flashcards"
          className="border-y border-[var(--color-border)] py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:gap-10 sm:px-8 lg:grid-cols-12 lg:gap-14">
            <Reveal className="lg:col-span-5">
              <div className="space-y-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)] m-0">
                  Flashcards & active recall
                </p>
                <h2
                  className="text-2xl font-bold tracking-tight text-[var(--color-text)] m-0 leading-tight sm:text-4xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Turn weak rubric areas into study decks.
                </h2>
                <p className="text-sm leading-relaxed text-[var(--color-text-secondary)] m-0 max-w-lg sm:text-base">
                  Don’t stop at the grade. Students flip through lecture-linked
                  flashcards, flag concepts that need review, and track deck
                  mastery before the next exam.
                </p>

                <ul className="m-0 list-none space-y-3 p-0 pt-1 text-sm text-[var(--color-text-secondary)]">
                  {[
                    "Organize custom decks by course, slide, or quiz topic",
                    "Flip smoothly between question prompts and model answers",
                    "Track mastered vs. review-needed progress across every deck",
                  ].map((point) => (
                    <li key={point} className="flex min-w-0 items-start gap-2.5">
                      <CircleCheck
                        size={16}
                        className="text-[var(--color-primary)] mt-0.5 shrink-0"
                      />
                      <span className="min-w-0">{point}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-2">
                  <Link to="/flashcards">
                    <Button variant="secondary" className="group max-w-full whitespace-normal text-left">
                      Open flashcards workspace
                      <ArrowRight
                        size={16}
                        className="transition-transform duration-150 group-hover:translate-x-0.5"
                      />
                    </Button>
                  </Link>
                </div>
              </div>
            </Reveal>

            <Reveal delay={100} className="lg:col-span-7">
              <Card padding="sm" className="space-y-4 sm:!p-6 sm:space-y-5">
                <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-[var(--color-text-muted)] m-0">
                      Interactive deck preview
                    </p>
                    <p className="text-sm font-semibold text-[var(--color-text)] truncate mt-1 mb-0">
                      {currentCard.deck}
                    </p>
                  </div>
                  <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:shrink-0">
                    <span className="font-mono-num text-xs font-semibold text-[var(--color-primary)]">
                      {masteredCount}/{LANDING_FLASHCARDS.length} mastered
                    </span>
                    <div
                      className="w-20 h-2 rounded-full bg-[var(--color-surface-subtle)] overflow-hidden"
                      role="progressbar"
                      aria-label="Flashcard mastery"
                      aria-valuemin={0}
                      aria-valuemax={LANDING_FLASHCARDS.length}
                      aria-valuenow={masteredCount}
                    >
                      <div
                        className="h-full rounded-full bg-[var(--color-primary)] transition-[width] duration-300"
                        style={{ width: `${masteryPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFlipped((wasFlipped) => !wasFlipped)}
                  aria-label={flipped ? "Show question prompt" : "Reveal model answer"}
                  aria-pressed={flipped}
                  className={`flex min-h-[196px] w-full flex-col justify-between rounded-[var(--radius-md)] border p-4 text-left transition-colors cursor-pointer sm:p-7 ${
                    flipped
                      ? "bg-[var(--color-primary-soft)] border-[var(--color-primary-border)]"
                      : "bg-[var(--color-surface-subtle)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        flipped
                          ? "text-[var(--color-primary)]"
                          : "text-[var(--color-text-muted)]"
                      }`}
                    >
                      {flipped ? "Model answer" : "Question prompt"}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--color-primary)]">
                      <RotateCcw size={14} />
                      <span>{flipped ? "Show question" : "Tap to reveal"}</span>
                    </span>
                  </div>

                  <p
                    key={`${currentCard.id}-${flipped ? "answer" : "question"}`}
                    className="my-4 text-base font-medium leading-relaxed text-[var(--color-text)] sm:my-5 sm:text-lg"
                  >
                    {flipped ? currentCard.answer : currentCard.prompt}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)] font-mono-num">
                    <span>
                      Card {cardIdx + 1} / {LANDING_FLASHCARDS.length}
                    </span>
                    {cardStatus[currentCard.id] && (
                      <span
                        className={`font-sans font-semibold ${
                          cardStatus[currentCard.id] === "mastered"
                            ? "text-[var(--color-primary)]"
                            : "text-[var(--color-warning)]"
                        }`}
                      >
                        {cardStatus[currentCard.id] === "mastered"
                          ? "Marked mastered"
                          : "Needs review"}
                      </span>
                    )}
                  </div>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label="Previous flashcard"
                      onClick={() => handleSelectCard(cardIdx - 1)}
                    >
                      <ChevronLeft size={16} />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label="Next flashcard"
                      onClick={() => handleSelectCard(cardIdx + 1)}
                    >
                      <ChevronRight size={16} />
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => handleRateCard("review")}
                    >
                      Needs review
                    </Button>
                    <Button onClick={() => handleRateCard("mastered")}>
                      Mark mastered
                    </Button>
                  </div>
                </div>
              </Card>
            </Reveal>
          </div>
        </section>

        <section
          id="workflow"
          className="section-anchor border-t border-[var(--color-border)] bg-[var(--color-card)] py-12 sm:py-16 lg:py-[86.4px]"
        >
          <div className="mx-auto grid max-w-[1200px] items-start gap-7 px-4 sm:gap-10 sm:px-[28.8px] lg:grid-cols-12 lg:gap-[57.6px]">
            <Reveal className="space-y-3 sm:space-y-[14.4px] lg:sticky lg:top-24 lg:col-span-5">
              <p className="font-semibold text-[13px] text-[var(--color-primary)] m-0">
                How Plixor works
              </p>
              <h2 className="m-0 text-balance text-2xl font-bold leading-[1.1] text-[var(--color-text)] sm:text-[clamp(1.9rem,3.2vw,2.75rem)]">
                Built for the entire assessment cycle.
              </h2>
              <p className="m-0 max-w-[44ch] text-sm leading-[1.68] text-[var(--color-text-secondary)] sm:text-[15.5px]">
                Move cleanly from exam authoring to transparent feedback
                release without splitting scripts, rubrics, and gradebooks
                across separate tools.
              </p>
            </Reveal>

            <div className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)] lg:col-span-7">
              {WORKFLOW_STEPS.map((step, idx) => (
                <Reveal key={step.num} delay={idx * 65}>
                  <div className="flex items-baseline gap-3 py-5 sm:gap-7 sm:py-[28.8px]">
                    <span className="shrink-0 text-[13px] font-bold tabular-nums text-[var(--color-primary)] sm:text-sm">
                      {step.num}
                    </span>
                    <div className="min-w-0 space-y-1 sm:space-y-[4.8px]">
                      <h3 className="m-0 text-base font-bold leading-snug text-[var(--color-text)] sm:text-[19px]">
                        {step.title}
                      </h3>
                      <p className="m-0 max-w-[56ch] text-sm leading-[1.68] text-[var(--color-text-secondary)] sm:text-[15px]">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section
          id="educators"
          className="section-anchor border-b border-[var(--color-border)] bg-[var(--color-bg)] py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto grid max-w-7xl items-center gap-7 px-4 sm:gap-10 sm:px-8 lg:grid-cols-2 lg:gap-14">
            <Reveal>
              <div className="inline-flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
                  <GraduationCap size={19} />
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                  For educators
                </span>
              </div>
              <h2
                className="m-0 text-2xl font-bold leading-tight tracking-tight text-[var(--color-text)] sm:text-4xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Build the assessment. Guide the final judgment.
              </h2>
              <p className="text-base text-[var(--color-text-secondary)] leading-relaxed mt-4 mb-0 max-w-lg">
                Author structured exams and assignments, inspect AI-assisted scoring side by side, and decide when results are ready to publish.
              </p>
              <div className="mt-7 divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
                {EDUCATOR_POINTS.map((row) => (
                  <div key={row.title} className="py-4 flex items-start gap-3">
                    <Check size={16} className="text-[var(--color-primary)] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-[var(--color-text)]">
                        {row.title}
                      </div>
                      <div className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                        {row.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>

            <Reveal delay={100}>
              <Card padding="lg" interactive className="space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Section overview
                    </div>
                    <div
                      className="text-lg font-bold text-[var(--color-text)] mt-1"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      CS-401 · Algorithms Midterm
                    </div>
                  </div>
                  <Badge tone="success">Ready to review</Badge>
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                  {[
                    { label: "Submissions", value: "42 / 44" },
                    { label: "Class average", value: "78.4%" },
                    { label: "Flagged", value: "2" },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="min-w-0 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-2.5 sm:p-3.5"
                    >
                      <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
                        {stat.label}
                      </div>
                      <div
                        className="mt-1 text-lg font-bold tabular-nums text-[var(--color-text)] sm:text-xl"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-2 flex flex-col gap-2.5">
                  {[
                    { name: "Dynamic programming rubric", status: "Reviewed", tone: "success" },
                    { name: "Graph traversal proofs", status: "Needs check", tone: "warning" },
                    { name: "Complexity analysis MCQ", status: "Auto-graded", tone: "primary" },
                  ].map((item) => (
                    <div
                      key={item.name}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-medium text-[var(--color-text)]">{item.name}</span>
                      <Badge tone={item.tone}>{item.status}</Badge>
                    </div>
                  ))}
                </div>
              </Card>
            </Reveal>
          </div>
        </section>

        <section
          id="students"
          className="section-anchor bg-[var(--color-bg)] py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto grid max-w-7xl items-center gap-7 px-4 sm:gap-10 sm:px-8 lg:grid-cols-2 lg:gap-14">
            <Reveal delay={100} className="order-2 lg:order-1">
              <Card padding="lg" interactive className="space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Feedback summary
                    </div>
                    <div
                      className="text-lg font-bold text-[var(--color-text)] mt-1"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Essay · Environmental Policy
                    </div>
                  </div>
                  <Badge tone="primary">17 / 20</Badge>
                </div>
                <div className="space-y-3">
                  {[
                    { title: "Evidence & citations", pct: "90%", width: "90%" },
                    { title: "Policy trade-offs", pct: "85%", width: "85%" },
                    { title: "Clarity & structure", pct: "80%", width: "80%" },
                  ].map((bar) => (
                    <div key={bar.title}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-[var(--color-text-secondary)]">
                          {bar.title}
                        </span>
                        <span className="font-semibold text-[var(--color-text)] tabular-nums">
                          {bar.pct}
                        </span>
                      </div>
                      <div className="h-2 rounded-[var(--radius-full)] bg-[var(--color-border)] overflow-hidden">
                        <div
                          className="h-full rounded-[var(--radius-full)] bg-[var(--color-primary)]"
                          style={{ width: bar.width }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                    <Layers3 size={15} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-text)]">
                      Study deck generated
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                      12 flashcards ready from your lecture notes to review weak criteria.
                    </div>
                  </div>
                </div>
              </Card>
            </Reveal>

            <Reveal className="order-1 lg:order-2">
              <div className="inline-flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
                  <BookOpenCheck size={19} />
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                  For students
                </span>
              </div>
              <h2
                className="m-0 text-2xl font-bold leading-tight tracking-tight text-[var(--color-text)] sm:text-4xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Know what counted—and what to work on next.
              </h2>
              <p className="text-base text-[var(--color-text-secondary)] leading-relaxed mt-4 mb-0 max-w-lg">
                Access scheduled assessments, submit your work cleanly, and review structured feedback tied directly to every grading criterion.
              </p>
              <div className="mt-7 divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
                {STUDENT_POINTS.map((row) => (
                  <div key={row.title} className="py-4 flex items-start gap-3">
                    <Check size={16} className="text-[var(--color-primary)] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-[var(--color-text)]">
                        {row.title}
                      </div>
                      <div className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                        {row.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        <section
          id="get-started"
          className="scroll-mt-[calc(var(--navbar-height)+16px)] py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <Reveal>
              <Card
                padding="lg"
                interactive
                className="flex flex-col md:flex-row md:items-center md:justify-between gap-6"
              >
                <div className="max-w-xl">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-2">
                    PLIXOR workspace
                  </div>
                  <h2
                    className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)] m-0"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Make the reasoning part of the result.
                  </h2>
                  <p className="text-sm sm:text-base text-[var(--color-text-secondary)] mt-2 mb-0">
                    Create rubric-based exams, review AI-assisted grading, and return feedback students can act on.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <Link to="/login?mode=register">
                    <Button size="lg" className="group">
                      Get started
                      <ArrowRight
                        size={16}
                        className="transition-transform duration-150 group-hover:translate-x-0.5"
                      />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="secondary" size="lg">
                      Sign in
                    </Button>
                  </Link>
                </div>
              </Card>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10">
          <div className="grid gap-10 md:grid-cols-[1fr_auto]">
            <div className="max-w-sm">
              <a
                href="#top"
                onClick={(event) => handleNavClick(event, "top")}
                aria-label="PLIXOR home"
                className="inline-flex items-center"
              >
                <BrandLogo size="md" typed={false} colorStyle={{ color: "var(--color-text)" }} />
              </a>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mt-3 mb-0">
                Rubric-grounded assessment, transparent feedback, and teacher oversight.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-12 gap-y-6 text-sm">
              <div>
                <div className="font-semibold text-[var(--color-text)] mb-3">Explore</div>
                <div className="flex flex-col gap-2.5 text-[var(--color-text-muted)]">
                  <a
                    href="#product"
                    onClick={(event) => handleNavClick(event, "product")}
                    className="hover:text-[var(--color-text)] transition-colors"
                  >
                    Product
                  </a>
                  <a
                    href="#workflow"
                    onClick={(event) => handleNavClick(event, "workflow")}
                    className="hover:text-[var(--color-text)] transition-colors"
                  >
                    How it works
                  </a>
                </div>
              </div>
              <div>
                <div className="font-semibold text-[var(--color-text)] mb-3">For you</div>
                <div className="flex flex-col gap-2.5 text-[var(--color-text-muted)]">
                  <a
                    href="#educators"
                    onClick={(event) => handleNavClick(event, "educators")}
                    className="hover:text-[var(--color-text)] transition-colors"
                  >
                    Educators
                  </a>
                  <a
                    href="#students"
                    onClick={(event) => handleNavClick(event, "students")}
                    className="hover:text-[var(--color-text)] transition-colors"
                  >
                    Students
                  </a>
                </div>
              </div>
              <div>
                <div className="font-semibold text-[var(--color-text)] mb-3">Account</div>
                <div className="flex flex-col gap-2.5 text-[var(--color-text-muted)]">
                  <Link to="/login" className="hover:text-[var(--color-text)] transition-colors">
                    Sign in
                  </Link>
                  <Link
                    to="/login?mode=register"
                    className="hover:text-[var(--color-text)] transition-colors"
                  >
                    Get started
                  </Link>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-[var(--color-border)] flex flex-col sm:flex-row justify-between gap-2 text-xs text-[var(--color-text-muted)]">
            <span>© 2025 PLIXOR. Assessment with clarity.</span>
            <span>Built for educators and learners.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

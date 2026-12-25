import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpenCheck,
  ChartNoAxesCombined,
  Check,
  CircleCheck,
  Download,
  FilePlus,
  GraduationCap,
  Layers3,
  ListChecks,
  PenLine,
  ShieldCheck,
} from "lucide-react";
import { useTheme } from "../hooks/useTheme";
import { Badge, BrandLogo, Button, Card, Navbar } from "../components/ui";

const HEADLINE_LINE_1 = "Clear criteria.";
const HEADLINE_LINE_2 = "Feedback students can use.";

const NAV_ITEMS = [
  { id: "product", label: "Product" },
  { id: "workflow", label: "How it works" },
  { id: "educators", label: "For educators" },
  { id: "students", label: "For students" },
];

const CAPABILITIES = [
  {
    Icon: ListChecks,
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

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Create assessment",
    description: "Set up questions, attach files, and define clear rubric criteria.",
  },
  {
    step: "02",
    title: "Students attempt",
    description: "Learners join scheduled sessions and submit typed or uploaded work.",
  },
  {
    step: "03",
    title: "AI evaluates",
    description: "Written answers are scored against criteria while MCQs grade instantly.",
  },
  {
    step: "04",
    title: "Review & publish",
    description: "Educators inspect, override where needed, and return actionable feedback.",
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

const TypingHeadline = () => {
  const fullLength = HEADLINE_LINE_1.length + HEADLINE_LINE_2.length;
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const [count, setCount] = useState(() => (reducedMotion ? fullLength : 0));
  const [phase, setPhase] = useState("typing");

  useEffect(() => {
    if (reducedMotion) return;

    let delay = 85;
    if (phase === "typing") {
      if (count >= fullLength) {
        delay = 2800;
        const timer = window.setTimeout(() => setPhase("deleting"), delay);
        return () => window.clearTimeout(timer);
      }
      delay = count === HEADLINE_LINE_1.length ? 380 : 85;
      const timer = window.setTimeout(
        () => setCount((prev) => Math.min(prev + 1, fullLength)),
        delay
      );
      return () => window.clearTimeout(timer);
    }

    if (phase === "deleting") {
      if (count <= 0) {
        const timer = window.setTimeout(() => setPhase("typing"), 650);
        return () => window.clearTimeout(timer);
      }
      delay = 46;
      const timer = window.setTimeout(
        () => setCount((prev) => Math.max(prev - 1, 0)),
        delay
      );
      return () => window.clearTimeout(timer);
    }
  }, [count, phase, fullLength, reducedMotion]);

  const typedLine1 = HEADLINE_LINE_1.slice(0, Math.min(count, HEADLINE_LINE_1.length));
  const showBreak = count >= HEADLINE_LINE_1.length;
  const typedLine2 =
    count > HEADLINE_LINE_1.length
      ? HEADLINE_LINE_2.slice(0, count - HEADLINE_LINE_1.length)
      : "";

  return (
    <h1
      aria-label={`${HEADLINE_LINE_1} ${HEADLINE_LINE_2}`}
      className="grid text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-[var(--color-text)] m-0"
      style={{ fontFamily: "var(--font-display)" }}
    >
      <span aria-hidden="true" className="col-start-1 row-start-1 invisible select-none">
        {HEADLINE_LINE_1}
        <br />
        {HEADLINE_LINE_2}
        <span className="inline-block w-[6px]" />
      </span>
      <span aria-hidden="true" className="col-start-1 row-start-1">
        {typedLine1}
        {showBreak && <br />}
        {typedLine2}
        <span className="typing-cursor" />
      </span>
    </h1>
  );
};

const HeroShowcase3D = () => {
  const stageRef = useRef(null);

  const handleMouseMove = (event) => {
    const el = stageRef.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const tiltY = (px - 0.5) * 14;
    const tiltX = (0.5 - py) * 12;
    el.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
    el.style.setProperty("--glare-x", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-y", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-opacity", "1");
  };

  const handleMouseLeave = () => {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
    el.style.setProperty("--glare-opacity", "0");
  };

  return (
    <div
      ref={stageRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="hero-3d-stage relative animate-scale-fade-in delay-150 py-2"
    >
      <div
        aria-hidden="true"
        className="hero-3d-aura pointer-events-none absolute -inset-4 rounded-[28px] blur-2xl"
      />
      <div className="hero-3d-tilt-wrap">
        <div className="hero-3d-float">
          <div className="hero-3d-frame p-4 sm:p-6 rounded-[var(--radius-xl)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-[var(--radius-xl)] z-20"
            >
              <div className="hero-3d-glare absolute inset-0" />
              <div className="hero-3d-sheen absolute inset-y-0 left-0 w-2/5" />
            </div>

            <div className="relative z-10 flex flex-col gap-4 w-full [transform-style:preserve-3d]">
              <Card padding="lg" className="hero-3d-card-top w-full space-y-5">
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-[var(--color-border)]">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                      Biology · Cell transport
                    </div>
                    <h2
                      className="text-lg font-bold text-[var(--color-text)] mt-2 mb-0 leading-snug"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Explain how osmosis moves water across a cell membrane.
                    </h2>
                  </div>
                  <div className="text-right shrink-0 pl-4 border-l border-[var(--color-border)]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Question 03
                    </div>
                    <div className="text-sm font-bold text-[var(--color-text)] tabular-nums mt-0.5">
                      8 pts
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Student answer
                    </span>
                    <Badge tone="neutral">Submitted response</Badge>
                  </div>
                  <p className="text-sm text-[var(--color-text)] leading-7 m-0">
                    “Water moves through the cell membrane{" "}
                    <span className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--color-primary-soft)] border-b-2 border-[var(--color-primary)]">
                      toward the side with more dissolved particles
                    </span>
                    , helping balance the concentration on both sides.”
                  </p>
                </div>

                <div className="pt-4 border-t border-[var(--color-border)] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                    <PenLine size={15} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-primary)]">
                      Educator note
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5 mb-0">
                      Encourage referencing the concentration gradient explicitly.
                    </p>
                  </div>
                </div>
              </Card>

              <Card
                padding="md"
                className="hero-3d-card-bottom w-full shadow-[var(--shadow-md)]"
              >
                <div className="flex items-end justify-between gap-3 pb-3.5 border-b border-[var(--color-border)]">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Rubric score
                    </div>
                    <div
                      className="text-3xl font-extrabold text-[var(--color-text)] tabular-nums mt-1"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      6.5{" "}
                      <span className="text-sm font-medium text-[var(--color-text-muted)]">
                        / 8
                      </span>
                    </div>
                  </div>
                  <Badge tone="warning">Partial credit</Badge>
                </div>

                <div className="divide-y divide-[var(--color-border)] mt-1">
                  {[
                    { name: "Water movement", score: "2 / 2", tone: "text-[var(--color-success)]" },
                    { name: "Membrane role", score: "2 / 2", tone: "text-[var(--color-success)]" },
                    { name: "Concentration gradient", score: "1.5 / 2", tone: "text-[var(--color-primary)]" },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="text-[var(--color-text-secondary)]">{row.name}</span>
                      <span className={`font-semibold tabular-nums ${row.tone}`}>
                        {row.score}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 mt-1 border-t border-[var(--color-border)] flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                  <CircleCheck size={14} className="text-[var(--color-primary)]" />
                  AI-assisted · Ready for educator review
                </div>
              </Card>
            </div>
          </div>
        </div>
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
  const { isNavbarDark } = useTheme();
  const [activeSection, setActiveSection] = useState(NAV_ITEMS[0].id);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });
  const navRef = useRef(null);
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

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[var(--color-text)]">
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
              borderColor: isNavbarDark
                ? "color-mix(in srgb, var(--color-navbar-text) 16%, transparent)"
                : "var(--color-navbar-border)",
              background: isNavbarDark
                ? "color-mix(in srgb, var(--color-navbar-text) 7%, transparent)"
                : "var(--color-surface-subtle)",
            }}
          >
            <span
              aria-hidden="true"
              className="nav-pill-indicator absolute top-1 bottom-1 left-0 rounded-[var(--radius-full)] border pointer-events-none"
              style={{
                transform: `translateX(${indicator.left}px)`,
                width: `${indicator.width}px`,
                opacity: indicator.ready ? 1 : 0,
                background: isNavbarDark
                  ? "color-mix(in srgb, var(--color-navbar-text) 18%, transparent)"
                  : "var(--color-card)",
                borderColor: isNavbarDark
                  ? "color-mix(in srgb, var(--color-navbar-text) 24%, transparent)"
                  : "var(--color-border)",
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
                      ? isNavbarDark
                        ? "var(--color-navbar-text)"
                        : "var(--color-primary)"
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
            <Link to="/login?mode=register">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        }
      />

      <main id="top" className="flex-1">
        <section
          id="product"
          aria-label="PLIXOR overview"
          className="section-anchor border-b border-[var(--color-border)]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-14 lg:pt-14 lg:pb-16 grid gap-10 lg:gap-16 lg:grid-cols-[0.88fr_1.12fr] items-start">
            <div className="max-w-xl lg:pt-14 xl:pt-16">
              <TypingHeadline />
              <p className="animate-rise-in delay-150 text-base sm:text-lg text-[var(--color-text-secondary)] leading-relaxed mt-6 mb-0 max-w-lg">
                PLIXOR pairs rubric-guided AI grading with criterion-level marks and thoughtful feedback—while educators keep full control over every final score.
              </p>
              <div className="animate-rise-in delay-225 flex flex-wrap items-center gap-3.5 mt-8">
                <Link to="/login?mode=register">
                  <Button size="lg" className="group px-7">
                    Get started
                    <ArrowRight
                      size={16}
                      className="transition-transform duration-150 group-hover:translate-x-0.5"
                    />
                  </Button>
                </Link>
                <a
                  href="#workflow"
                  onClick={(event) => handleNavClick(event, "workflow")}
                >
                  <Button variant="secondary" size="lg" className="group">
                    How it works
                    <ArrowRight
                      size={15}
                      className="text-[var(--color-primary)] transition-transform duration-150 group-hover:translate-x-0.5"
                    />
                  </Button>
                </a>
              </div>
              <div className="animate-rise-in delay-300 mt-10 pt-7 border-t border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-3 gap-5">
                {[
                  {
                    Icon: ListChecks,
                    title: "Partial credit",
                    subtitle: "Scored per criterion",
                  },
                  {
                    Icon: ShieldCheck,
                    title: "Educator control",
                    subtitle: "Edit any final mark",
                  },
                  {
                    Icon: PenLine,
                    title: "Clear feedback",
                    subtitle: "Actionable review notes",
                  },
                ].map(({ Icon, title, subtitle }) => (
                  <div key={title} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary-border)] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--color-text)] leading-snug">
                        {title}
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)] leading-snug mt-0.5">
                        {subtitle}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <HeroShowcase3D />
          </div>
        </section>

        <section
          aria-label="Core PLIXOR principles"
          className="bg-[var(--color-inverse-bg)] text-[var(--color-inverse-text)]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--color-inverse-border)]">
            {[
              { num: "01", label: "ASSESS", text: "Questions backed by clear criteria." },
              { num: "02", label: "EVALUATE", text: "Marks grounded in the rubric." },
              { num: "03", label: "REVIEW", text: "Educators decide the final result." },
            ].map((item, idx) => (
              <Reveal key={item.num} delay={idx * 65}>
                <div className="py-7 md:px-8">
                  <div className="text-xs font-semibold tracking-wider text-[var(--color-inverse-muted)] tabular-nums">
                    {item.num} <span className="ml-2">{item.label}</span>
                  </div>
                  <p
                    className="text-lg font-semibold mt-2 mb-0"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {item.text}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <Reveal className="text-center max-w-2xl mx-auto mb-12">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-2">
                Assessment platform
              </div>
              <h2
                className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)] m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Everything your institution needs
              </h2>
              <p className="text-base text-[var(--color-text-secondary)] mt-3 mb-0 leading-relaxed">
                A unified workspace for authoring exams, grading submissions, and tracking learning outcomes.
              </p>
            </Reveal>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map(({ Icon, title, description }, idx) => (
                <Reveal key={title} delay={(idx % 3) * 65}>
                  <Card interactive className="group h-full">
                    <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-105">
                      <Icon size={20} />
                    </div>
                    <h3
                      className="text-lg font-bold text-[var(--color-text)] m-0"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {title}
                    </h3>
                    <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mt-2 mb-0">
                      {description}
                    </p>
                  </Card>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section
          id="workflow"
          className="section-anchor py-16 lg:py-20 border-y border-[var(--color-border)] bg-[var(--color-surface-subtle)]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <Reveal className="text-center max-w-2xl mx-auto mb-12">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-2">
                The assessment flow
              </div>
              <h2
                className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)] m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                A clear four-step workflow
              </h2>
              <p className="text-base text-[var(--color-text-secondary)] mt-3 mb-0 leading-relaxed">
                From authoring to finalized grades, every decision stays transparent.
              </p>
            </Reveal>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item, idx) => (
                <Reveal key={item.step} delay={idx * 65}>
                  <Card interactive className="group h-full text-center">
                    <div className="w-12 h-12 mx-auto rounded-[var(--radius-full)] bg-[var(--color-primary)] text-[var(--color-primary-text)] flex items-center justify-center text-sm font-bold tabular-nums shadow-[var(--shadow-sm)] transition-transform duration-200 group-hover:scale-105">
                      {item.step}
                    </div>
                    <h3
                      className="text-base font-bold text-[var(--color-text)] mt-4 mb-0"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mt-2 mb-0">
                      {item.description}
                    </p>
                  </Card>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section
          id="educators"
          className="section-anchor py-16 lg:py-20 border-b border-[var(--color-border)]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 grid gap-10 lg:gap-14 lg:grid-cols-2 items-center">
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
                className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)] m-0 leading-tight"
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
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Submissions", value: "42 / 44" },
                    { label: "Class average", value: "78.4%" },
                    { label: "Flagged", value: "2" },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="p-3.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)]"
                    >
                      <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
                        {stat.label}
                      </div>
                      <div
                        className="text-xl font-bold text-[var(--color-text)] tabular-nums mt-1"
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
                      className="px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] flex items-center justify-between gap-3 text-sm"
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
          className="section-anchor py-16 lg:py-20 bg-[var(--color-surface-subtle)]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 grid gap-10 lg:gap-14 lg:grid-cols-2 items-center">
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
                  <Badge tone="success">17 / 20</Badge>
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
                          className="h-full rounded-[var(--radius-full)] bg-[var(--color-success)]"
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
                <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--color-success-soft)] text-[var(--color-success)] flex items-center justify-center">
                  <BookOpenCheck size={19} />
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-success)]">
                  For students
                </span>
              </div>
              <h2
                className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)] m-0 leading-tight"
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
                    <Check size={16} className="text-[var(--color-success)] shrink-0 mt-0.5" />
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
          aria-label="Responsible AI and educator oversight"
          className="bg-[var(--color-inverse-bg)] text-[var(--color-inverse-text)] py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 grid gap-12 lg:grid-cols-2 items-center">
            <Reveal>
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-inverse-muted)] mb-3">
                Responsible by design
              </div>
              <h2
                className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                AI assists the work.
                <br />
                The educator owns the judgment.
              </h2>
              <p className="text-base text-[var(--color-inverse-muted)] leading-relaxed mt-4 mb-0 max-w-lg">
                Subjective evaluation stays anchored to teacher-defined criteria. Every score and comment remains inspectable and editable before grades are finalized.
              </p>
            </Reveal>
            <Reveal delay={90}>
              <div className="divide-y divide-[var(--color-inverse-border)] border-y border-[var(--color-inverse-border)]">
                {[
                  {
                    num: "01",
                    title: "Rubric-grounded",
                    detail: "Scoring follows the exact criteria established with the assessment.",
                  },
                  {
                    num: "02",
                    title: "Visible by criterion",
                    detail: "Partial marks and inline notes make every evaluation easy to inspect.",
                  },
                  {
                    num: "03",
                    title: "Teacher-reviewed",
                    detail: "Educators retain full authority to review, comment, and override scores.",
                  },
                ].map((item) => (
                  <div key={item.num} className="py-5 flex items-start gap-5">
                    <span className="text-sm font-bold text-[var(--color-primary)] tabular-nums">
                      {item.num}
                    </span>
                    <div>
                      <div className="text-base font-semibold">{item.title}</div>
                      <div className="text-sm text-[var(--color-inverse-muted)] mt-1">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        <section id="get-started" className="py-16 lg:py-20">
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

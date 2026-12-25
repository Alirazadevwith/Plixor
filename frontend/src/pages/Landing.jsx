import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  ChartNoAxesCombined,
  Check,
  CircleCheck,
  Download,
  FilePlus,
  Globe,
  GraduationCap,
  ListChecks,
  Microscope,
  PenLine,
  BookOpen, 
  Atom,
  FlaskConical,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import plixorLogo from "./plixor-logo.png";


//import { Badge, Separator } from "@/components/flowcn";
//import { Badge, Separator } from "../components/flowcn/index";

import "./c6423af4-c52f-420f-b9b2-7f554a04cda0.css";
//import "./PLIXOR-Homepage.screen.css";

export default function PLIXORHomepage() {
  return (
    <div data-appearance="light" className="landing-page">
      <div className="bg-background text-foreground w-full min-h-screen overflow-x-hidden">
        <header className="landing-header">
          <div className="landing-header-inner">
            <a
              aria-label="PLIXOR home"
              href="#top"
              className="landing-logo-link"
            >
              <img className="landing-logo" src={plixorLogo} alt="PLIXOR" />
            </a>
            <nav
              aria-label="Main navigation"
              className="landing-header-nav font-serif font-normal text-secondary-foreground text-base leading-6 tracking-[0px]"
            >
              <a
                href="#product"
                className="landing-nav-link"
              >
                Product
              </a>
              <a
                href="#workflow"
                className="landing-nav-link"
              >
                How it works
              </a>
              <a
                href="#educators"
                className="landing-nav-link"
              >
                For educators
              </a>
              <a
                href="#students"
                className="landing-nav-link"
              >
                For students
              </a>
            </nav>
            <div className="landing-header-actions">
              <a
                href="#get-started"
                className="landing-header-cta font-medium rounded-md bg-primary text-primary-foreground text-sm inline-flex px-5 py-3 items-center focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Get started
              </a>
              <a
                href="#get-started"
                className="landing-sign-in font-serif text-secondary-foreground text-sm leading-6 tracking-[0px]"
              >
                Sign in
              </a>
            </div>
          </div>
        </header>
        <main id="top">
          <section
            aria-label="PLIXOR overview"
            className="bg-background border-t-border border-r-border border-b border-b-border border-l-border relative overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none hidden absolute z-0 inset-0 lg:block"
            >
              <Pencil className="text-primary/70 absolute top-32 left-[34%] size-7 motion-safe:animate-bounce motion-reduce:animate-none" />
              <GraduationCap className="text-primary/60 absolute top-20 right-[5%] size-9 motion-safe:animate-bounce motion-reduce:animate-none" />
              <Globe className="landing-hero-icon landing-hero-icon-globe motion-safe:animate-bounce motion-reduce:animate-none" style={{ left: "15%", top: "330px", width: "36px", height: "36px", zIndex: 5 }} />
              <Microscope className="text-primary/60 absolute right-[4%] bottom-28 size-8 motion-safe:animate-bounce motion-reduce:animate-none" />
              <BookOpen className="landing-hero-icon landing-hero-icon-book motion-safe:animate-bounce motion-reduce:animate-none" style={{ left: "6%", top: "64px" }} />
              <Atom className="landing-hero-icon landing-hero-icon-atom motion-safe:animate-bounce motion-reduce:animate-none" style={{ left: "31%", top: "680px" }} />
              <FlaskConical className="landing-hero-icon landing-hero-icon-flask motion-safe:animate-bounce motion-reduce:animate-none" style={{ left: "18%", bottom: "150px" }} />
            </div>
            <div className="grid relative z-10 mx-auto px-8 py-14 items-center gap-12 max-w-7xl lg:py-20 lg:gap-16 lg:grid-cols-[0.78fr_1.22fr]">
              <div className="max-w-lg">
                <div className="flex mb-6 items-center gap-3">
                  <span className="bg-primary w-8 h-px" />
                  <p className="font-medium uppercase text-primary text-xs tracking-wide">
                    Rubric-led assessment
                  </p>
                </div>
               <h1
  style={{ fontFamily: '"Lexend Deca", sans-serif', fontWeight: 400 }}
  className="text-[#003C46] text-[40px] leading-[48px] tracking-[0px] mt-2"
>
  Clear criteria.
  <br />
  Feedback students can use.
</h1>
                <p className="text-[#636363] text-base leading-6 mt-6 max-w-md">
                  PLIXOR supports rubric-guided AI grading with criterion-wise
                  marks and meaningful feedback—while teachers stay in control.
                </p>
                <div className="flex mt-8 flex-wrap items-center gap-4">
                  <a
                    href="#get-started"
                    className="font-medium rounded-md bg-primary text-primary-foreground text-sm inline-flex px-5 py-3.5 items-center gap-3 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Get started <ArrowRight className="size-4" />
                  </a>
                  <a
                    href="#workflow"
                    className="font-medium rounded-md text-secondary-foreground text-sm inline-flex p-3 items-center gap-2 motion-reduce:transition-none hover:bg-secondary"
                  >
                    Explore how it works{" "}
                    <ArrowRight className="text-primary size-4" />
                  </a>
                </div>
                <div className="text-muted-foreground text-xs border-t-border border-r-border border-b border-b-border border-l-border flex mt-14 pt-6 items-center gap-3">
                  <Check className="text-primary size-4" />
                  <span>
                    Criterion-wise feedback, ready for educator review
                  </span>
                </div>
              </div>
              <div
                aria-label="PLIXOR student answer sheet with rubric scoring and teacher feedback"
                id="product"
                className="bg-secondary/50 p-4 motion-reduce:transition-none sm:p-6 lg:p-8 hover:shadow-md"
              >
                <div className="shadow-sm bg-card border border-border p-6 sm:p-8">
                  <div className="border-t-border border-r-border border-b border-b-border border-l-border flex pb-5 justify-between items-start gap-4">
                    <div>
                      <p className="font-medium uppercase text-primary text-xs tracking-wide">
                        Biology · Cell transport
                      </p>
                      <h2
                        className="font-normal text-[#636363] text-lg leading-7 mt-3 max-w-sm"
                        style={{ fontFamily: '"Lexend Deca", sans-serif', fontWeight: 400 }}
                      >
                        Explain how osmosis moves water across a cell membrane.
                      </h2>
                    </div>
                    <span className="text-right text-muted-foreground text-xs leading-5 border-l border-l-border pl-4 shrink-0">
                      QUESTION
                      <br />
                      03 · 8 pts
                    </span>
                  </div>
                  <div className="pt-5">
                    <div className="flex justify-between items-center gap-4">
                      <p className="font-medium uppercase text-muted-foreground text-xs tracking-wide">
                        Student answer
                      </p>
                      <span className="text-muted-foreground text-xs">
                        Submitted response
                      </span>
                    </div>
                    <p className="text-foreground text-sm leading-7 mt-4 max-w-xl">
                      “Water moves through the cell membrane{" "}
                      <span className="bg-secondary/60 border-b-2 border-b-primary px-1">
                        toward the side with more dissolved particles
                      </span>
                      , helping balance the concentration on both sides.”
                    </p>
                  </div>
                  <div className="border-x-border border-t border-t-border border-b-border flex mt-6 pt-5 items-start gap-3">
                    <PenLine className="text-primary mt-0.5 shrink-0 size-4" />
                    <div>
                      <p className="font-medium uppercase text-primary text-xs tracking-wide">
                        Teacher note
                      </p>
                      <p className="text-muted-foreground text-sm leading-6 mt-1">
                        Prompt the student to name the concentration gradient.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="shadow-lg bg-background border border-border relative z-10 -mt-8 ml-auto p-5 w-5/6 sm:p-6">
                  <div className="border-t-border border-r-border border-b border-b-border border-l-border flex pb-4 justify-between items-end gap-3">
                    <div>
                      <p className="font-medium uppercase text-muted-foreground text-xs tracking-wide">
                        Rubric score
                      </p>
                      <p className="font-serif font-normal text-secondary-foreground text-3xl mt-2">
                        6.5{" "}
                        <span className="font-sans text-muted-foreground text-sm">
                          / 8
                        </span>
                      </p>
                    </div>
                    <span className="inline-flex items-center border border-border rounded-sm text-xs px-2 py-1">
  Partial credit
</span>
                  </div>
                  <div className="mt-1">
                    <div className="border-t-border border-r-border border-b border-b-border border-l-border flex py-3 justify-between items-center gap-3">
                      <span className="text-foreground text-sm">
                        Water movement
                      </span>
                      <span className="font-medium text-secondary-foreground text-sm">
                        2 / 2
                      </span>
                    </div>
                    <div className="border-t-border border-r-border border-b border-b-border border-l-border flex py-3 justify-between items-center gap-3">
                      <span className="text-foreground text-sm">
                        Membrane role
                      </span>
                      <span className="font-medium text-secondary-foreground text-sm">
                        2 / 2
                      </span>
                    </div>
                    <div className="flex py-3 justify-between items-center gap-3">
                      <span className="text-foreground text-sm">
                        Concentration gradient
                      </span>
                      <span className="font-medium text-primary text-sm">
                        1.5 / 2
                      </span>
                    </div>
                  </div>
                  <div className="text-muted-foreground text-xs border-x-border border-t border-t-border border-b-border flex mt-1 pt-4 items-center gap-2">
                    <CircleCheck className="text-primary size-4" /> AI-assisted
                    · educator review
                  </div>
                </div>
                <div className="text-muted-foreground text-xs flex mt-4 px-1 justify-between gap-3">
                  <span>Illustrative assessment</span>
                  <span>Scores follow question criteria</span>
                </div>
              </div>
            </div>
          </section>
          <section
            aria-label="Core PLIXOR principles"
            className="bg-foreground text-background"
          >
            <div className="grid mx-auto p-8 gap-0 max-w-7xl md:grid-cols-3">
              <div className="border-t-background/20 border-r-background/20 border-b border-b-background/20 border-l-background/20 py-5 md:border-b-0 md:pr-8">
                <p className="font-medium text-background/60 text-xs">
                  01 <span className="ml-3">ASSESS</span>
                </p>
                <p className="font-serif font-normal text-background text-lg mt-3">
                  Questions with clear criteria.
                </p>
              </div>
              <div className="border-t-background/20 border-r-background/20 border-b border-b-background/20 border-l-background/20 py-5 md:border-t-background/20 md:border-r-background/20 md:border-b-0 md:border-b-background/20 md:border-l md:border-l-background/20 md:px-8">
                <p className="font-medium text-background/60 text-xs">
                  02 <span className="ml-3">EVALUATE</span>
                </p>
                <p className="font-serif font-normal text-background text-lg mt-3">
                  Marks tied to the rubric.
                </p>
              </div>
              <div className="py-5 md:border-y-background/20 md:border-r-background/20 md:border-l md:border-l-background/20 md:pl-8">
                <p className="font-medium text-background/60 text-xs">
                  03 <span className="ml-3">REVIEW</span>
                </p>
                <p className="font-serif font-normal text-background text-lg mt-3">
                  Educators decide the final result.
                </p>
              </div>
            </div>
          </section>
          <section
            aria-label="PLIXOR assessment capabilities"
            className="bg-background py-16 lg:py-20"
          >
            <div className="mx-auto px-8 max-w-7xl">
              <div className="text-center mx-auto mb-10 max-w-2xl">
                <p className="font-medium uppercase text-primary text-xs tracking-wide">
                  PLIXOR assessment platform
                </p>
                <h2          style={{ fontFamily: '"Lexend Deca", sans-serif', fontWeight: 400 }}className="text-[#003C46] text-[40px] leading-[48px] tracking-[0px] mt-2">

                   Everything your institution needs </h2>
                <p className="text-[#636363] text-base leading-6 mt-4">
                  A connected workspace for creating exams, evaluating answers,
                  and understanding results.
                </p>
              </div>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                <div className="bg-card border border-border p-6 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-sm">
                  <span className="rounded-md bg-secondary text-primary flex justify-center items-center size-10">
                    <ListChecks className="size-5" />
                  </span>
                  <h3 className="plixor-heading text-lg mt-4">Rubric-based evaluation</h3>
                  <p className="text-[#636363] text-sm leading-6 mt-2">
                    Subjective answers receive criterion-wise scoring, partial
                    marks, and feedback tied to the rubric.
                  </p>
                </div> 
                <div className="bg-card border border-border p-6 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-sm">
                  <span className="rounded-md bg-secondary text-primary flex justify-center items-center size-10">
                    <CircleCheck className="size-5" />
                  </span>
                  <h3 className="plixor-heading text-lg mt-4">
                    MCQ grading
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mt-2">
                    Objective questions are graded alongside written responses
                    in the same assessment flow.
                  </p>
                </div>
                <div className="bg-card border border-border p-6 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-sm">
                  <span className="rounded-md bg-secondary text-primary flex justify-center items-center size-10">
                    <ShieldCheck className="size-5" />
                  </span>
                  <h3 className="plixor-heading text-lg mt-4">
                    Exam integrity controls
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mt-2">
                    Fullscreen, tab visibility, and clipboard controls support
                    focused exam attempts.
                  </p>
                </div>
                <div className="bg-card border border-border p-6 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-sm">
                  <span className="rounded-md bg-secondary text-primary flex justify-center items-center size-10">
                    <FilePlus className="size-5" />
                  </span>
                  <h3 className="plixor-heading text-lg mt-4">
                    Exam and rubric setup
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mt-2">
                    Teachers create questions, define assessment criteria, and
                    publish exams for students.
                  </p>
                </div>
                <div className="bg-card border border-border p-6 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-sm">
                  <span className="rounded-md bg-secondary text-primary flex justify-center items-center size-10">
                    <ChartNoAxesCombined className="size-5" />
                  </span>
                  <h3 className="plixor-heading text-lg mt-4">
                    Assessment analytics
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mt-2">
                    Review performance across exams and see outcomes through
                    assessment analytics.
                  </p>
                </div>
                <div className="bg-card border border-border p-6 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-sm">
                  <span className="rounded-md bg-secondary text-primary flex justify-center items-center size-10">
                    <Download className="size-5" />
                  </span>
                  <h3 className="plixor-heading text-lg mt-4">
                    CSV and Excel reports
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mt-2">
                    Export assessment results for review and record keeping.
                  </p>
                </div>
              </div>
            </div>
          </section>
          <section id="workflow" className="bg-secondary/40 py-16 lg:py-20">
            <div className="mx-auto px-8 max-w-7xl">
              <div className="text-center mx-auto max-w-2xl">
                <p className="font-medium uppercase text-primary text-xs tracking-wide">
                  The assessment flow
                </p>
                <h2                   style={{ fontFamily: '"Lexend Deca", sans-serif', fontWeight: 400 }}className="text-[#003C46] text-[40px] leading-[48px] tracking-[0px] mt-2">
                  A clear four-step workflow
                </h2>
                <p className="text-[#636363] text-base leading-6 mt-4">
                  From exam creation to reviewed results, with rubric criteria
                  guiding evaluation.
                </p>
              </div>
              <div className="grid relative mt-12 gap-8 md:gap-5 md:grid-cols-4">
                <div className="pointer-events-none border-x-primary/50 border-t-2 border-t-primary/50 border-b-primary/50 border-dashed hidden absolute inset-x-[12%] top-6 md:block" />
                <div className="text-center relative">
                  <div className="font-medium shadow-sm rounded-full bg-primary text-primary-foreground text-lg flex mx-auto justify-center items-center size-12 motion-reduce:transition-none hover:scale-105">
                    1
                  </div>
                  <h3 className="font-serif font-normal text-muted-foreground text-lg mt-5">
                    Create exam
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mx-auto mt-2 max-w-xs">
                    Set up questions and rubric criteria for the assessment.
                  </p>
                </div>
                <div className="text-center relative">
                  <div className="font-medium shadow-sm rounded-full bg-primary text-primary-foreground text-lg flex mx-auto justify-center items-center size-12 motion-reduce:transition-none hover:scale-105">
                    2
                  </div>
                  <h3 className="font-serif font-normal text-muted-foreground text-lg mt-5">
                    Students attempt
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mx-auto mt-2 max-w-xs">
                    Students access the exam and submit written answers or
                    supported files.
                  </p>
                </div>
                <div className="text-center relative">
                  <div className="font-medium shadow-sm rounded-full bg-primary text-primary-foreground text-lg flex mx-auto justify-center items-center size-12 motion-reduce:transition-none hover:scale-105">
                    3
                  </div>
                  <h3 className="font-serif font-normal text-muted-foreground text-lg mt-5">
                    AI evaluates
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mx-auto mt-2 max-w-xs">
                    Subjective answers are assessed against criteria; MCQs are
                    graded too.
                  </p>
                </div>
                <div className="text-center relative">
                  <div className="font-medium shadow-sm rounded-full bg-primary text-primary-foreground text-lg flex mx-auto justify-center items-center size-12 motion-reduce:transition-none hover:scale-105">
                    4
                  </div>
                  <h3 className="font-serif font-normal text-muted-foreground text-lg mt-5">
                    Review results
                  </h3>
                  <p className="text-[#636363] text-sm leading-6 mx-auto mt-2 max-w-xs">
                    Teachers review evaluations and students receive marks with
                    feedback.
                  </p>
                </div>
              </div>
            </div>
          </section>
          <section
            aria-label="For educators and students"
            className="bg-background py-16 lg:py-20"
          >
            <div className="mx-auto px-8 max-w-7xl">
              <div className="mb-10 max-w-2xl">
                <p className="font-medium uppercase text-primary text-xs tracking-wide">
                  Built around the people who teach and learn
                </p>
                <h2                   style={{ fontFamily: '"Lexend Deca", sans-serif', fontWeight: 400 }}className="text-[#003C46] text-[40px] leading-[48px] tracking-[0px] mt-2">
                  One assessment. Two clear perspectives.
                </h2>
                <p className="text-[#636363] text-base leading-6 mt-4">
                  Purposeful tools for educators and a clearer experience for
                  students.
                </p>
              </div>
              <div className="landing-perspective-grid grid gap-6 lg:grid-cols-2">
                <div
                  id="educators"
                  className="landing-perspective-card shadow-sm bg-card border border-border p-7 motion-reduce:transition-none lg:p-9 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="border-t-border border-r-border border-b border-b-border border-l-border flex pb-5 justify-between items-center">
                    <div className="flex items-center gap-3">
                      <span className="rounded-md bg-secondary text-primary flex justify-center items-center size-10">
                        <GraduationCap className="size-5" />
                      </span>
                      <p className="font-medium uppercase text-primary text-xs tracking-wide">
                        For educators
                      </p>
                    </div>
                    <ArrowUpRight className="text-muted-foreground size-4" />
                  </div>
                  <h3 className="font-serif font-normal text-muted-foreground text-2xl leading-8 mt-6">
                    Build the assessment. Guide the final judgment.
                  </h3>
                  <p className="text-[#636363] text-base leading-6 mt-3">
                    Create exams with clear criteria, then review AI-assisted
                    results and decide what is ready to return.
                  </p>
                  <div className="border-x-border border-y border-y-border mt-7">
                    <div className="border-t-border border-r-border border-b border-b-border border-l-border flex py-4 items-start gap-3">
                      <Check className="text-primary mt-0.5 shrink-0 size-4" />
                      <div>
                        <p className="font-medium text-muted-foreground text-sm">
                          Create exams and rubrics
                        </p>
                        <p className="text-[#636363] text-sm leading-5 mt-1">
                          Write questions, set criteria, and publish for
                          students.
                        </p>
                      </div>
                    </div>
                    <div className="border-t-border border-r-border border-b border-b-border border-l-border flex py-4 items-start gap-3">
                      <Check className="text-primary mt-0.5 shrink-0 size-4" />
                      <div>
                        <p className="font-medium text-muted-foreground text-sm">
                          Review and adjust marks
                        </p>
                        <p className="text-[#636363] text-sm leading-5 mt-1">
                          Inspect criterion-level scores and override when
                          appropriate.
                        </p>
                      </div>
                    </div>
                    <div className="flex py-4 items-start gap-3">
                      <Check className="text-primary mt-0.5 shrink-0 size-4" />
                      <div>
                        <p className="font-medium text-muted-foreground text-sm">
                          Understand and export results
                        </p>
                        <p className="text-[#636363] text-sm leading-5 mt-1">
                          Review assessment analytics and export reports to CSV
                          or Excel.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div
                  id="students"
                  className="landing-perspective-card bg-secondary/50 border border-border p-7 motion-reduce:transition-none lg:p-9 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="border-t-border border-r-border border-b border-b-border border-l-border flex pb-5 justify-between items-center">
                    <div className="flex items-center gap-3">
                      <span className="rounded-md bg-background text-primary flex justify-center items-center size-10">
                        <BookOpenCheck className="size-5" />
                      </span>
                      <p className="font-medium uppercase text-primary text-xs tracking-wide">
                        For students
                      </p>
                    </div>
                    <ArrowUpRight className="text-muted-foreground size-4" />
                  </div>
                  <h3 className="font-serif font-normal text-muted-foreground text-2xl leading-8 mt-6">
                    Know what counted—and what to work on next.
                  </h3>
                  <p className="text-[#636363] text-base leading-6 mt-3">
                    Access shared exams, submit your work, and see results
                    linked to the criteria behind them.
                  </p>
                  <div className="border-x-border border-y border-y-border mt-7">
                    <div className="border-t-border border-r-border border-b border-b-border border-l-border flex py-4 items-start gap-3">
                      <Check className="text-primary mt-0.5 shrink-0 size-4" />
                      <div>
                        <p className="font-medium text-muted-foreground text-sm">
                          Join and attempt an exam
                        </p>
                        <p className="text-[#636363] text-sm leading-5 mt-1">
                          Find assessments shared by your teacher.
                        </p>
                      </div>
                    </div>
                    <div className="border-t-border border-r-border border-b border-b-border border-l-border flex py-4 items-start gap-3">
                      <Check className="text-primary mt-0.5 shrink-0 size-4" />
                      <div>
                        <p className="font-medium text-muted-foreground text-sm">
                          Submit your answers
                        </p>
                        <p className="text-[#636363] text-sm leading-5 mt-1">
                          Type responses or attach supported PDF, DOCX, and TXT
                          files.
                        </p>
                      </div>
                    </div>
                    <div className="flex py-4 items-start gap-3">
                      <Check className="text-primary mt-0.5 shrink-0 size-4" />
                      <div>
                        <p className="font-medium text-muted-foreground text-sm">
                          Review scores and feedback
                        </p>
                        <p className="text-[#636363] text-sm leading-5 mt-1">
                          See criterion-linked marks and comments after review.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
          <section
            aria-label="Responsible AI and educator oversight"
            id="oversight"
            className="bg-foreground text-background"
          >
            <div className="grid mx-auto px-8 py-16 gap-12 max-w-7xl lg:py-20 lg:gap-20 lg:grid-cols-[1fr_1fr]">
              <div>
                <p className="font-medium uppercase text-background/60 text-xs tracking-wide">
                  Responsible by design
                </p>
                <h2 className="font-serif font-normal text-background text-[40px] leading-[48px] tracking-[0px] mt-4 max-w-xl">
                  AI assists the work.
                  <br />
                  The educator owns the judgment.
                </h2>
                <p className="text-background/75 text-base leading-6 mt-5 max-w-lg">
                  Subjective evaluation is grounded in teacher-defined criteria.
                  Marks and feedback remain reviewable, and teachers can make
                  changes before results are finalized.
                </p>
              </div>
              <div className="border-x-background/25 border-y border-y-background/25 grid self-center gap-0">
                <div className="border-t-background/25 border-r-background/25 border-b border-b-background/25 border-l-background/25 flex py-5 gap-5">
                  <span className="font-serif text-primary text-sm">01</span>
                  <div>
                    <p className="font-medium text-background text-base">
                      Rubric-grounded
                    </p>
                    <p className="text-background/70 text-sm leading-6 mt-1">
                      The criteria are established with the exam.
                    </p>
                  </div>
                </div>
                <div className="border-t-background/25 border-r-background/25 border-b border-b-background/25 border-l-background/25 flex py-5 gap-5">
                  <span className="font-serif text-primary text-sm">02</span>
                  <div>
                    <p className="font-medium text-background text-base">
                      Visible by criterion
                    </p>
                    <p className="text-background/70 text-sm leading-6 mt-1">
                      Partial marks and comments make the evaluation easier to
                      inspect.
                    </p>
                  </div>
                </div>
                <div className="flex py-5 gap-5">
                  <span className="font-serif text-primary text-sm">03</span>
                  <div>
                    <p className="font-medium text-background text-base">
                      Teacher-reviewed
                    </p>
                    <p className="text-background/70 text-sm leading-6 mt-1">
                      Educators retain the ability to review and override marks.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
          <section
            id="get-started"
            className="bg-background px-8 py-16 lg:py-20"
          >
            <div className="border-x-border border-y border-y-border grid mx-auto py-10 gap-8 max-w-7xl md:py-14 md:items-center md:grid-cols-[1fr_auto]">
              <div className="max-w-2xl">
                <p className="font-medium uppercase text-primary text-xs tracking-wide">
                  PLIXOR assessment workspace
                </p>
                <h2                   style={{ fontFamily: '"Lexend Deca", sans-serif', fontWeight: 400 }}className="text-[#003C46] text-[40px] leading-[48px] tracking-[0px] mt-2">
                  Make the reasoning part of the result.
                </h2>
                <p className="text-muted-foreground text-base leading-6 mt-4 max-w-xl">
                  Create rubric-based exams, review AI-assisted evaluation, and
                  return feedback students can use.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/login?mode=register"
                  className="font-medium rounded-md bg-primary text-primary-foreground text-sm inline-flex px-5 py-3.5 items-center gap-3 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  Get started <ArrowRight className="size-4" />
                </a>
                <a
                  href="/login"
                  className="font-medium rounded-md text-secondary-foreground text-sm border border-border inline-flex px-5 py-3.5 items-center motion-reduce:transition-none hover:bg-secondary"
                >
                  Sign in
                </a>
              </div>
            </div>
          </section>
        </main>
        <footer
          id="signin"
          className="bg-background border-x-border border-t border-t-border border-b-border"
        >
          <div className="mx-auto px-8 py-10 max-w-7xl">
            <div className="grid gap-10 md:grid-cols-[1fr_auto]">
              <div className="max-w-sm">
                <a
                  aria-label="PLIXOR home"
                  href="#top"
                  className="landing-logo-link"
                >
                  <img className="landing-logo landing-logo-footer" src={plixorLogo} alt="PLIXOR" />
                </a>
                <p className="text-muted-foreground text-sm leading-6 mt-4">
                  Rubric-grounded assessment, transparent feedback, and teacher
                  oversight.
                </p>
              </div>
              <div className="text-sm grid gap-x-14 gap-y-6 grid-cols-2 sm:grid-cols-3">
                <div>
                  <p className="font-medium text-secondary-foreground mb-3">
                    Explore
                  </p>
                  <a
                    href="#product"
                    className="text-muted-foreground block mb-3 motion-reduce:transition-none hover:text-secondary-foreground"
                  >
                    Product
                  </a>
                  <a
                    href="#workflow"
                    className="text-muted-foreground block motion-reduce:transition-none hover:text-secondary-foreground"
                  >
                    How it works
                  </a>
                </div>
                <div>
                  <p className="font-medium text-secondary-foreground mb-3">
                    For you
                  </p>
                  <a
                    href="#educators"
                    className="text-muted-foreground block mb-3 motion-reduce:transition-none hover:text-secondary-foreground"
                  >
                    Educators
                  </a>
                  <a
                    href="#students"
                    className="text-muted-foreground block motion-reduce:transition-none hover:text-secondary-foreground"
                  >
                    Students
                  </a>
                </div>
                <div>
                  <p className="font-medium text-secondary-foreground mb-3">
                    Account
                  </p>
                  <a
                    href="#signin"
                    className="text-muted-foreground block mb-3 motion-reduce:transition-none hover:text-secondary-foreground"
                  >
                    Sign in
                  </a>
                  <a
                    href="#get-started"
                    className="text-muted-foreground block motion-reduce:transition-none hover:text-secondary-foreground"
                  >
                    Get started
                  </a>
                </div>
              </div>
            </div>
            <div className="my-8 h-px w-full bg-border" />
            <div className="text-muted-foreground text-xs flex flex-col justify-between gap-3 sm:flex-row">
              <span>© 2025 PLIXOR. Assessment with clarity.</span>
              <span>Built for educators and learners.</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

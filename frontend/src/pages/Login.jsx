import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as zod from "zod";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import { useTheme } from "../hooks/useTheme";
import friendlyError from "../lib/errors";
import ErrorNotice from "../components/ErrorNotice";
import { BrandLogo, Button, Card, FormField, Input, Navbar } from "../components/ui";
import AccountRecovery from "../components/AccountRecovery";
import PendingApproval from "../components/PendingApproval";

const loginSchema = zod.object({
  email: zod.string().email("Enter a valid email address."),
  password: zod.string().min(6, "Password must be at least 6 characters."),
});

const registerSchema = zod.object({
  email: zod.string().email("Enter a valid email address."),
  password: zod.string().min(6, "Password must be at least 6 characters."),
  fullName: zod.string().min(1, "Enter your full name."),
  role: zod.enum(["teacher", "student"]),
});

const ROLES = [
  { value: "student", label: "Student", detail: "Take exams", Icon: GraduationCap },
  { value: "teacher", label: "Teacher", detail: "Needs approval", Icon: BookOpenCheck },
];

const HIGHLIGHTS = [
  {
    title: "Rubric-guided grading",
    detail: "Consistent criterion scores with partial credit and clear reasoning.",
    Icon: Check,
  },
  {
    title: "Educator oversight built in",
    detail: "Review AI-assisted evaluations and adjust any score in seconds.",
    Icon: ShieldCheck,
  },
  {
    title: "Built for every role",
    detail: "Dedicated workspaces for faculty, students, and platform admins.",
    Icon: BookOpenCheck,
  },
];

const Login = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isRegister, setIsRegister] = useState(
    searchParams.get("mode") === "register"
  );
  const [apiError, setApiError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recovery, setRecovery] = useState(null);
  const [pendingApproval, setPendingApproval] = useState(false);
  const { login, register } = useApp();
  const { isNavbarDark } = useTheme();
  const navigate = useNavigate();

  const {
    register: registerField,
    handleSubmit,
    setError,
    setFocus,
    getValues,
    formState: { errors, isSubmitting },
    reset,
  } = useForm({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
    defaultValues: { role: "student" },
  });

  const onSubmit = async (data) => {
    setApiError("");
    setSuccessMsg("");
    try {
      if (isRegister) {
        const account = await register(data.email, data.password, data.role, data.fullName);
        setIsRegister(false);
        setSearchParams({}, { replace: true });
        reset();
        if (account.verification_required) {
          setRecovery({ step: "verify", email: data.email });
        } else if (account.is_approved === false) {
          setPendingApproval(true);
        } else {
          setSuccessMsg("Your account is ready. Please sign in to continue.");
        }
      } else {
        await login(data.email, data.password);
        navigate("/dashboard");
      }
    } catch (err) {
      const msg = friendlyError(err, "We couldn't sign you in. Please try again.");
      const status = err?.response?.status;
      if (err?.response?.headers?.["x-approval-required"]) {
        setPendingApproval(true);
      } else if (err?.response?.headers?.["x-verification-required"]) {
        setRecovery({ step: "verify", email: data.email });
      } else if (isRegister && /email/i.test(msg)) {
        setError("email", { type: "server", message: msg });
        setFocus("email");
      } else if (!isRegister && status === 401) {
        setError("password", { type: "server", message: msg });
        setFocus("password");
      } else {
        setApiError(msg);
      }
    }
  };

  const switchMode = (registerMode) => {
    setIsRegister(registerMode);
    setSearchParams(registerMode ? { mode: "register" } : {}, { replace: true });
    setApiError("");
    setSuccessMsg("");
    setShowPassword(false);
    reset();
  };

  const changeStep = (step, email = getValues("email") || "") => {
    setApiError("");
    setSuccessMsg("");
    setShowPassword(false);
    setIsRegister(false);
    setSearchParams({}, { replace: true });
    setRecovery(step ? { step, email } : null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[var(--color-text)]">
      <Navbar
        left={
          <Link
            to="/"
            aria-label="PLIXOR home"
            className="flex items-center shrink-0 transition-opacity hover:opacity-85"
          >
            <BrandLogo size="md" typed colorStyle={{ color: "var(--color-navbar-text)" }} />
          </Link>
        }
        right={
          <Link to="/">
            <Button
              variant="navbar"
              size="sm"
              className="group"
            >
              <ArrowLeft
                size={15}
                className="transition-transform duration-150 group-hover:-translate-x-0.5"
              />
              <span className="hidden sm:inline">Back to home</span>
            </Button>
          </Link>
        }
      />

      <main className="flex-1 min-h-0 grid lg:grid-cols-[1.02fr_0.98fr]">
        <aside className="hidden lg:flex relative overflow-hidden flex-col justify-between p-10 xl:p-12 auth-showcase-surface text-[var(--color-inverse-text)]">
          <div aria-hidden="true" className="absolute inset-0 auth-showcase-grid opacity-70 pointer-events-none" />

          <div className="relative z-10 max-w-lg my-auto">
            <h1
              className="animate-rise-in text-3xl xl:text-4xl font-extrabold tracking-tight leading-[1.12] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Thoughtful grading.
              <br />
              Total clarity.
            </h1>
            <p className="animate-rise-in delay-75 text-sm xl:text-base text-[var(--color-inverse-muted)] leading-relaxed mt-3 mb-6 max-w-md">
              PLIXOR unites structured exams, rubric-grounded evaluation, and transparent feedback inside one calm, reliable workspace.
            </p>

            <div className="animate-rise-in delay-150 space-y-2.5">
              {HIGHLIGHTS.map(({ title, detail, Icon }) => (
                <div
                  key={title}
                  className="px-4 py-3 rounded-[var(--radius-lg)] border transition-colors duration-200 flex items-start gap-3"
                  style={{
                    borderColor: "var(--color-inverse-border)",
                    background: "color-mix(in srgb, var(--color-inverse-text) 5%, transparent)",
                  }}
                >
                  <div
                    className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center shrink-0"
                    style={{
                      background: "color-mix(in srgb, var(--color-primary) 26%, transparent)",
                      color: "var(--color-inverse-text)",
                    }}
                  >
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--color-inverse-text)]">
                      {title}
                    </div>
                    <div className="text-xs text-[var(--color-inverse-muted)] mt-0.5 leading-relaxed">
                      {detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 animate-rise-in delay-225 flex items-center justify-between text-xs text-[var(--color-inverse-muted)] pt-4 border-t border-[var(--color-inverse-border)]">
            <span>Clear criteria · Partial credit · Educator oversight</span>
            <span>© 2025 PLIXOR</span>
          </div>
        </aside>

        <section className="flex flex-col items-center justify-center px-5 py-6 sm:px-6 sm:py-7 lg:px-8 lg:py-6 min-h-[calc(100vh-var(--navbar-height))]">
          <div className="w-full max-w-[430px]">
            <div className="animate-scale-fade-in">
              <Card padding="none" className="p-5 sm:p-6 shadow-[var(--shadow-md)]">
                {pendingApproval ? (
                  <PendingApproval
                    onSignIn={() => {
                      setPendingApproval(false);
                      reset();
                    }}
                  />
                ) : recovery ? (
                  <AccountRecovery
                    key={recovery.step}
                    step={recovery.step}
                    email={recovery.email}
                    onStep={changeStep}
                    onVerified={() => navigate("/dashboard")}
                    onPending={() => {
                      setRecovery(null);
                      setPendingApproval(true);
                    }}
                    onDone={(message) => {
                      setRecovery(null);
                      reset();
                      setSuccessMsg(message);
                    }}
                  />
                ) : (
                  <>
                <div key={isRegister ? "register-header" : "login-header"} className="animate-fade-in mb-3.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-1">
                    <span className="w-1.5 h-1.5 rounded-[var(--radius-full)] bg-[var(--color-primary)]" />
                    {isRegister ? "Create workspace account" : "PLIXOR workspace"}
                  </div>
                  <h2
                    className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--color-text)] m-0 leading-tight"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {isRegister ? "Create your account" : "Welcome back"}
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[var(--color-text-secondary)] mt-1 mb-0 leading-snug">
                    {isRegister
                      ? "Set up your account to start creating or joining assessments."
                      : "Sign in to continue to your assessments, rubrics, and feedback."}
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Account access mode"
                  className="grid grid-cols-2 p-1 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] mb-3.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isRegister}
                    onClick={() => switchMode(false)}
                    className={`h-8 rounded-[var(--radius-sm)] text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer border-0 ${
                      !isRegister
                        ? "bg-[var(--color-card)] text-[var(--color-text)] shadow-[var(--shadow-xs)]"
                        : "bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isRegister}
                    onClick={() => switchMode(true)}
                    className={`h-8 rounded-[var(--radius-sm)] text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer border-0 ${
                      isRegister
                        ? "bg-[var(--color-card)] text-[var(--color-text)] shadow-[var(--shadow-xs)]"
                        : "bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    Create account
                  </button>
                </div>

                {successMsg && (
                  <div className="mb-3 animate-fade-in">
                    <ErrorNotice tone="success" message={successMsg} compact />
                  </div>
                )}

                {apiError && (
                  <div className="mb-3 animate-fade-in">
                    <ErrorNotice message={apiError} compact />
                  </div>
                )}

                <form
                  key={isRegister ? "register-form" : "login-form"}
                  onSubmit={handleSubmit(onSubmit)}
                  noValidate
                  className="space-y-2.5 animate-fade-in"
                >
                  {isRegister && (
                    <FormField
                      label="Full name"
                      htmlFor="fullName"
                      error={errors.fullName?.message}
                    >
                      <div className="relative group">
                        <User
                          size={15}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] group-focus-within:text-[var(--color-primary)] transition-colors pointer-events-none"
                        />
                        <Input
                          id="fullName"
                          type="text"
                          autoComplete="name"
                          error={Boolean(errors.fullName)}
                          placeholder="Your full name"
                          className="h-10 pl-10 rounded-[var(--radius-md)]"
                          {...registerField("fullName")}
                        />
                      </div>
                    </FormField>
                  )}

                  <FormField
                    label="Email address"
                    htmlFor="email"
                    error={errors.email?.message}
                  >
                    <div className="relative group">
                      <Mail
                        size={15}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] group-focus-within:text-[var(--color-primary)] transition-colors pointer-events-none"
                      />
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        error={Boolean(errors.email)}
                        placeholder="you@institution.edu"
                        className="h-10 pl-10 rounded-[var(--radius-md)]"
                        {...registerField("email", {
                          setValueAs: (value) => value.trim(),
                        })}
                      />
                    </div>
                  </FormField>

                  {isRegister && (
                    <fieldset className="border-0 p-0 mx-0 mt-0 min-w-0">
                      <legend className="text-xs font-semibold text-[var(--color-text)] p-0 mb-1.5">
                        I am a
                      </legend>
                      <div className="grid grid-cols-2 gap-2.5">
                        {ROLES.map(({ value, label, detail, Icon }) => (
                          <label key={value} className="relative cursor-pointer">
                            <input
                              type="radio"
                              value={value}
                              className="peer sr-only"
                              {...registerField("role")}
                            />
                            <span className="flex items-center gap-2.5 p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-text-muted)] transition-colors hover:border-[var(--color-primary)] peer-checked:border-[var(--color-primary)] peer-checked:text-[var(--color-primary)] peer-checked:bg-[color-mix(in_srgb,var(--color-primary)_8%,transparent)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--color-primary)]">
                              <Icon size={18} className="shrink-0" />
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold text-[var(--color-text)]">{label}</span>
                                <span className="block text-[11px] text-[var(--color-text-muted)]">{detail}</span>
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  <FormField
                    label="Password"
                    htmlFor="password"
                    error={errors.password?.message}
                  >
                    <div className="relative group">
                      <Lock
                        size={15}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] group-focus-within:text-[var(--color-primary)] transition-colors pointer-events-none"
                      />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={isRegister ? "new-password" : "current-password"}
                        error={Boolean(errors.password)}
                        placeholder={
                          isRegister ? "At least 6 characters" : "Enter your password"
                        }
                        className="h-10 pl-10 pr-11 rounded-[var(--radius-md)]"
                        {...registerField("password")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((visible) => !visible)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)] cursor-pointer transition-colors"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </FormField>

                  {!isRegister && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => changeStep("forgot")}
                        className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer bg-transparent border-0 p-0"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  <Button
                    type="submit"
                    fullWidth
                    size="md"
                    loading={isSubmitting}
                    className="mt-1 h-10 group"
                  >
                    {isSubmitting
                      ? isRegister
                        ? "Creating account..."
                        : "Signing in..."
                      : isRegister
                        ? "Create account"
                        : "Sign in"}
                    {!isSubmitting && (
                      <ArrowRight
                        size={16}
                        className="transition-transform duration-150 group-hover:translate-x-0.5"
                      />
                    )}
                  </Button>
                </form>

                <div className="mt-3.5 pt-3.5 border-t border-[var(--color-border)] text-center text-xs sm:text-[13px] text-[var(--color-text-secondary)]">
                  {isRegister ? (
                    <>
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => switchMode(false)}
                        className="font-semibold text-[var(--color-primary)] hover:underline cursor-pointer bg-transparent border-0 p-0"
                      >
                        Sign in
                      </button>
                    </>
                  ) : (
                    <>
                      New to PLIXOR?{" "}
                      <button
                        type="button"
                        onClick={() => switchMode(true)}
                        className="font-semibold text-[var(--color-primary)] hover:underline cursor-pointer bg-transparent border-0 p-0"
                      >
                        Create an account
                      </button>
                    </>
                  )}
                </div>
                  </>
                )}
              </Card>
            </div>

            <p className="animate-rise-in delay-150 text-center text-xs text-[var(--color-text-muted)] mt-3 mb-0">
              Administrator access is provisioned separately. © 2025 PLIXOR.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Login;

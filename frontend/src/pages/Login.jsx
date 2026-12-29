import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as zod from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import friendlyError from "../lib/errors";
import ErrorNotice from "../components/ErrorNotice";
import { BrandLogo, Button, FormField, Input } from "../components/ui";
import AccountRecovery from "../components/AccountRecovery";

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

const Login = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isRegister, setIsRegister] = useState(
    searchParams.get("mode") === "register"
  );
  const [apiError, setApiError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const submitArrowRef = useRef(null);
  const [recovery, setRecovery] = useState(null);
  const { login, register } = useApp();
  const navigate = useNavigate();

  const {
    register: registerField,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    watch,
    getValues,
    formState: { errors, isSubmitting },
    reset,
  } = useForm({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
    defaultValues: { role: "teacher" },
  });
  const selectedRole = watch("role") || "teacher";

  const animateAuthCorners = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const arrow = submitArrowRef.current;
    if (!arrow) return;

    arrow.getAnimations().forEach((animation) => animation.cancel());
    arrow.animate(
      [
        { transform: "translateX(0)", opacity: 1 },
        { transform: "translateX(460px)", opacity: 0 },
      ],
      {
        duration: 1100,
        easing: "cubic-bezier(0.35, 0, 0.2, 1)",
        fill: "forwards",
      }
    );
  };

  const onSubmit = async (data) => {
    setApiError("");
    setSuccessMsg("");
    try {
      if (isRegister) {
        const account = await register(data.email, data.password, data.role, data.fullName);
        setIsRegister(false);
        setSearchParams({}, { replace: true });
        reset({ role: "teacher" });
        if (account.verification_required) {
          setRecovery({ step: "verify", email: data.email });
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
      if (err?.response?.headers?.["x-verification-required"]) {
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
    <div
      className="relative min-h-screen flex flex-col overflow-hidden bg-[#F5F7FA] text-[#202B40]"
      style={{
        "--font-display": '"Lexend Deca", sans-serif',
        "--font-sans": '"Noto Sans", sans-serif',
        "--color-text": "#202B40",
        "--color-text-secondary": "#46536B",
        "--color-text-muted": "#64728A",
        "--color-border": "#DCE2EB",
        "--color-input-bg": "#FFFFFF",
        "--color-surface-subtle": "#FAFBFD",
        "--color-card": "#FFFFFF",
      }}
    >
      <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[14%] left-1/2 -translate-x-1/2 w-[780px] h-[460px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(49,88,197,0.13)_0%,rgba(245,247,250,0)_68%)]"
      />

      <header className="relative z-10 h-16 px-5 sm:px-8 flex items-center justify-between max-w-[1200px] w-full mx-auto">
        <Link
          to="/"
          aria-label="Back to PLIXOR home"
          className="inline-flex items-center shrink-0 text-[var(--color-primary)] transition-opacity hover:opacity-80"
        >
          <BrandLogo size="md" />
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#46536B] hover:text-[#202B40] transition-colors whitespace-nowrap"
        >
          <ArrowLeft size={14} />
          <span>Back to home</span>
        </Link>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 py-8 sm:py-10">
        <div className="w-full max-w-[448px] animate-stage-enter">
          {!recovery && (
            <div key={isRegister ? "register-heading" : "login-heading"} className="flex flex-col items-center gap-3 text-center mb-7 animate-fade-in">
              <h1
                className="text-[32px] sm:text-[38px] font-bold tracking-[-0.03em] text-[#202B40] leading-[1.06] m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {isRegister ? "Create your workspace." : "Welcome back."}
              </h1>
              <p className="text-[14.5px] text-[#64728A] m-0">
                {isRegister
                  ? "Structured assessment for educators and students."
                  : "Resume grading queues, rubrics, and feedback sheets."}
              </p>
            </div>
          )}

          <div className="relative">
            <span aria-hidden="true" className="auth-corner auth-corner-tl hidden sm:block absolute -top-2 -left-2 w-2.5 h-2.5 border-t border-l border-[#B8C4D6]" />
            <span aria-hidden="true" className="auth-corner auth-corner-tr hidden sm:block absolute -top-2 -right-2 w-2.5 h-2.5 border-t border-r border-[#B8C4D6]" />
            <span aria-hidden="true" className="auth-corner auth-corner-bl hidden sm:block absolute -bottom-2 -left-2 w-2.5 h-2.5 border-b border-l border-[#B8C4D6]" />
            <span aria-hidden="true" className="auth-corner auth-corner-br hidden sm:block absolute -bottom-2 -right-2 w-2.5 h-2.5 border-b border-r border-[#B8C4D6]" />

            <div className="bg-white border border-[#DCE2EB] rounded-[8px] shadow-[0_1px_2px_rgba(32,43,64,0.04),0_28px_60px_-32px_rgba(32,43,64,0.2)] overflow-hidden">
              {recovery ? (
                <div className="p-6 sm:p-7">
                  <AccountRecovery
                    key={recovery.step}
                    step={recovery.step}
                    email={recovery.email}
                    onStep={changeStep}
                    onVerified={() => navigate("/dashboard")}
                    onDone={(message) => {
                      setRecovery(null);
                      reset({ role: "teacher" });
                      setSuccessMsg(message);
                    }}
                  />
                </div>
              ) : (
                <>
                  <div className="p-1.5 bg-[#FAFBFD] border-b border-[#DCE2EB]">
                    <div role="tablist" aria-label="Account access mode" className="relative grid grid-cols-2">
                      <span
                        aria-hidden="true"
                        className={`absolute inset-y-0 w-1/2 rounded-[6px] bg-white border border-[#DCE2EB] shadow-[0_1px_2px_rgba(32,43,64,0.06)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isRegister ? "translate-x-full" : "translate-x-0"
                        }`}
                      />
                      <button
                        type="button"
                        role="tab"
                        aria-selected={!isRegister}
                        onClick={() => switchMode(false)}
                        className={`relative z-10 h-9 text-[13px] font-semibold transition-colors cursor-pointer border-0 bg-transparent ${
                          !isRegister ? "text-[#202B40]" : "text-[#64728A] hover:text-[#202B40]"
                        }`}
                      >
                        Sign in
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isRegister}
                        onClick={() => switchMode(true)}
                        className={`relative z-10 h-9 text-[13px] font-semibold transition-colors cursor-pointer border-0 bg-transparent ${
                          isRegister ? "text-[#202B40]" : "text-[#64728A] hover:text-[#202B40]"
                        }`}
                      >
                        Create account
                      </button>
                    </div>
                  </div>

                  <div key={isRegister ? "register-form" : "login-form"} className="p-6 sm:p-7 animate-fade-in">
                    {isRegister && (
                      <div className="mb-5">
                        <span className="block text-[12.5px] font-semibold text-[#46536B] mb-2">
                          Account type
                        </span>
                        <div className="grid grid-cols-2 gap-2.5">
                          {[
                            { value: "teacher", title: "Educator", detail: "Rubrics & grading" },
                            { value: "student", title: "Student", detail: "Feedback & study" },
                          ].map((item) => {
                            const selected = selectedRole === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                aria-pressed={selected}
                                onClick={() =>
                                  setValue("role", item.value, {
                                    shouldDirty: true,
                                    shouldValidate: true,
                                  })
                                }
                                className={`px-4 py-3 rounded-[8px] border text-left transition-all duration-150 cursor-pointer ${
                                  selected
                                    ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)] ring-1 ring-[var(--color-primary-border)]"
                                    : "border-[#DCE2EB] bg-white hover:border-[#C7D0DE] hover:bg-[#FAFBFD]"
                                }`}
                              >
                                <span className="flex items-center justify-between gap-2">
                                  <span className="text-[13.5px] font-bold text-[#202B40] leading-none">
                                    {item.title}
                                  </span>
                                  {selected && (
                                    <span className="w-4 h-4 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-text)] inline-flex items-center justify-center shrink-0">
                                      <Check size={10} strokeWidth={3} />
                                    </span>
                                  )}
                                </span>
                                <span className="block text-[11.5px] text-[#64728A] mt-1.5">
                                  {item.detail}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        {errors.role?.message && (
                          <p role="alert" className="text-xs text-[var(--color-danger)] mt-1.5">
                            {errors.role.message}
                          </p>
                        )}
                      </div>
                    )}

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
                      onSubmit={handleSubmit(onSubmit)}
                      noValidate
                      className="space-y-4"
                    >
                      {isRegister && (
                        <FormField label="Full name" htmlFor="fullName" error={errors.fullName?.message}>
                          <div className="relative group">
                            <User
                              size={16}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9FAEC4] group-focus-within:text-[var(--color-primary)] transition-colors pointer-events-none"
                            />
                            <Input
                              id="fullName"
                              type="text"
                              autoComplete="name"
                              error={Boolean(errors.fullName)}
                              placeholder="Your full name"
                              className="h-11 pl-10 rounded-[8px]"
                              {...registerField("fullName")}
                            />
                          </div>
                        </FormField>
                      )}

                      <FormField label="Email address" htmlFor="email" error={errors.email?.message}>
                        <div className="relative group">
                          <Mail
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9FAEC4] group-focus-within:text-[var(--color-primary)] transition-colors pointer-events-none"
                          />
                          <Input
                            id="email"
                            type="email"
                            autoComplete="email"
                            error={Boolean(errors.email)}
                            placeholder="you@institution.edu"
                            className="h-11 pl-10 rounded-[8px]"
                            {...registerField("email", {
                              setValueAs: (value) => value.trim(),
                            })}
                          />
                        </div>
                      </FormField>

                      <FormField label="Password" htmlFor="password" error={errors.password?.message}>
                        <div className="relative group">
                          <Lock
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9FAEC4] group-focus-within:text-[var(--color-primary)] transition-colors pointer-events-none"
                          />
                          <Input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            autoComplete={isRegister ? "new-password" : "current-password"}
                            error={Boolean(errors.password)}
                            placeholder={isRegister ? "At least 6 characters" : "Enter your password"}
                            className="h-11 pl-10 pr-11 rounded-[8px]"
                            {...registerField("password")}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((visible) => !visible)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            aria-pressed={showPassword}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-[6px] text-[#8592A6] hover:text-[#202B40] hover:bg-[#F5F7FA] cursor-pointer transition-colors"
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        {!isRegister && (
                          <div className="mt-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => changeStep("forgot")}
                              className="text-[12px] font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] cursor-pointer bg-transparent border-0 p-0"
                            >
                              Forgot password?
                            </button>
                          </div>
                        )}
                      </FormField>

                      <Button
                        type="submit"
                        fullWidth
                        size="lg"
                        loading={isSubmitting}
                        onClick={animateAuthCorners}
                        className="btn-fx-static mt-1 h-11 rounded-[8px]"
                      >
                        {isSubmitting
                          ? isRegister
                            ? "Creating account..."
                            : "Signing in..."
                          : isRegister
                            ? `Create ${selectedRole === "teacher" ? "Educator" : "Student"} account`
                            : "Sign in"}
                        <ArrowRight ref={submitArrowRef} size={16} aria-hidden="true" />
                      </Button>
                      {isRegister && (
                        <p className="text-center text-[11.5px] text-[#8592A6] pt-0.5 m-0">
                          Protected workspace access for courses, rubrics, and gradebooks.
                        </p>
                      )}
                    </form>
                  </div>
                </>
              )}
            </div>
          </div>

          {!recovery && (
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[13px] text-[#64728A]">
              <span>{isRegister ? "Already have an account?" : "New to PLIXOR?"}</span>
              <button
                type="button"
                onClick={() => switchMode(!isRegister)}
                className="font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] hover:underline underline-offset-4 cursor-pointer bg-transparent border-0 p-0"
              >
                {isRegister ? "Sign in" : "Create an account"}
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="relative z-10 min-h-14 px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 max-w-[1200px] w-full mx-auto text-[12px] text-[#8592A6]">
        <span>© 2025 PLIXOR</span>
        <span>Administrator access is provisioned separately.</span>
        <span>Rubric-led academic evaluation</span>
      </footer>
    </div>
  );
};

export default Login;

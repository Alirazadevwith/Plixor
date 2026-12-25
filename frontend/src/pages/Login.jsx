import { useState } from "react";
import friendlyError from "../lib/errors";
import FieldError, { fieldInputStyle } from "../components/FieldError";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as zod from "zod";
import { useApp } from "../hooks/useApp";
import { ArrowRight, ArrowUpRight, BookOpenCheck, Check, Eye, EyeOff, GraduationCap, ShieldCheck } from "lucide-react";
import plixorLogo from "./plixor-logo.png";
import "./Login.css";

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
  const [isRegister, setIsRegister] = useState(searchParams.get("mode") === "register");
  const [apiError, setApiError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { login, register } = useApp();
  const navigate = useNavigate();

  const {
    register: registerField,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
    reset,
  } = useForm({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
  });

  const onSubmit = async (data) => {
    setApiError("");
    try {
      if (isRegister) {
        await register(data.email, data.password, data.role, data.fullName);
        setIsRegister(false);
        setSearchParams({}, { replace: true });
        reset();
      } else {
        await login(data.email, data.password);
        navigate("/dashboard");
      }
    } catch (err) {
      const msg = friendlyError(err, "Could not sign in. Please try again.");
      const status = err?.response?.status;
      if (isRegister && /email/i.test(msg)) {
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

  const inputStyle = {
    width: "100%",
    padding: "12px 14px",
    border: "1px solid #dce4ee",
    borderRadius: 5,
    fontSize: 14,
    color: "#243044",
    background: "#fff",
    outline: "none",
    transition: "border-color 0.2s",
  };

  const switchMode = (registerMode) => {
    setIsRegister(registerMode);
    setSearchParams(registerMode ? { mode: "register" } : {}, { replace: true });
    setApiError("");
    setShowPassword(false);
    reset();
  };

  return (
    <main className="login-page">
      <aside className="login-sidebar">
        <div className="login-sidebar-inner">
          <p className="login-kicker"><span /> A thoughtful way to assess</p>
          <div className="login-intro">
            <p className="login-eyebrow">Designed for teaching and learning</p>
            <h1>Clarity for every part of the process.</h1>
            <p className="login-description">
              PLIXOR brings the people, criteria, and feedback around an
              assessment into one considered workspace.
            </p>
            <div className="login-benefits">
              {[
                { number: "01", title: "For educators", detail: "Create exams, set rubric criteria, and review results.", Icon: ArrowUpRight },
                { number: "02", title: "For students", detail: "Attempt exams and understand feedback linked to criteria.", Icon: ArrowUpRight },
                { number: "03", title: "Teacher-led review", detail: "AI assists evaluation; educators remain in control.", Icon: Check },
              ].map(({ number, title, detail, Icon }) => (
                <div className="login-benefit" key={number}>
                  <span className="login-benefit-number">{number}</span>
                  <div>
                    <h2>{title}</h2>
                    <p>{detail}</p>
                  </div>
                  <Icon aria-hidden="true" className="login-benefit-icon" size={16} />
                </div>
              ))}
            </div>
          </div>
          <p className="login-sidebar-footer">
            Clear criteria · thoughtful feedback · human oversight
            <BookOpenCheck aria-hidden="true" size={17} />
          </p>
        </div>
      </aside>

      <section className="login-main">
        <div className="login-main-inner">
          <header className="login-header">
            <Link aria-label="PLIXOR home" to="/" className="login-logo">
              <img src={plixorLogo} alt="PLIXOR" />
            </Link>
            <Link className="login-home-link" to="/">Back to homepage</Link>
          </header>

          <div className="login-form-content">
            <p className="login-eyebrow">PLIXOR workspace</p>
            <h1>{isRegister ? "Create your account" : "Welcome back."}</h1>
            <p className="login-form-subtitle">
              {isRegister
                ? "Create an account to get started with PLIXOR."
                : "Sign in to continue to your assessments and feedback."}
            </p>

            {apiError && <div className="login-api-error" role="alert">{apiError}</div>}

            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="login-fields">
                {isRegister && (
                  <div className="login-field">
                    <label htmlFor="fullName">Full name</label>
                    <input
                      id="fullName"
                      type="text"
                      autoComplete="name"
                      {...registerField("fullName")}
                      aria-invalid={Boolean(errors.fullName)}
                      style={fieldInputStyle(inputStyle, Boolean(errors.fullName))}
                      placeholder="Your full name"
                    />
                    <FieldError message={errors.fullName?.message} />
                  </div>
                )}
                <div className="login-field">
                  <label htmlFor="email">Email address</label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    {...registerField("email", { setValueAs: (value) => value.trim() })}
                    aria-invalid={Boolean(errors.email)}
                    style={fieldInputStyle(inputStyle, Boolean(errors.email))}
                    placeholder="you@institution.edu"
                  />
                  <FieldError message={errors.email?.message} />
                  {!errors.email && <p className="login-field-hint">Use the email associated with your PLIXOR account.</p>}
                </div>
                {isRegister && (
                  <div className="login-field">
                    <label htmlFor="role">I am a</label>
                    <select
                      id="role"
                      {...registerField("role")}
                      aria-invalid={Boolean(errors.role)}
                      style={fieldInputStyle({ ...inputStyle, cursor: "pointer" }, Boolean(errors.role))}
                    >
                      <option value="student">Student</option>
                      <option value="teacher">Teacher</option>
                    </select>
                    <FieldError message={errors.role?.message} />
                  </div>
                )}
                <div className="login-field">
                  <label htmlFor="password">Password</label>
                  <div className="login-password-wrap">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isRegister ? "new-password" : "current-password"}
                      {...registerField("password")}
                      aria-invalid={Boolean(errors.password)}
                      style={fieldInputStyle(inputStyle, Boolean(errors.password))}
                      placeholder={isRegister ? "At least 6 characters" : "Enter your password"}
                    />
                    <button
                      type="button"
                      className="login-password-toggle"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <FieldError message={errors.password?.message} />
                </div>
              </div>

              <button className="login-submit" type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? "Processing..."
                  : isRegister
                    ? "Create your account"
                    : "Sign in"}
                {!isSubmitting && <ArrowRight aria-hidden="true" size={17} />}
              </button>
            </form>

            <div className="login-switch">
              {isRegister ? (
                <>
                  Already have an account?{" "}
                  <button type="button" onClick={() => switchMode(false)}>Sign in</button>
                </>
              ) : (
                <>
                  New to PLIXOR?{" "}
                  <button type="button" onClick={() => switchMode(true)}>Get started</button>
                </>
              )}
            </div>

            <p className="login-admin-note">
              Administrator access is managed separately for platform operations.
            </p>
          </div>

          <footer className="login-footer">
            <span>© 2025 PLIXOR</span>
            <span>Assessment with clarity.</span>
          </footer>
        </div>
      </section>
    </main>
  );
};

export default Login;

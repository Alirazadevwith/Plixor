import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import ErrorNotice from "./ErrorNotice";
import { Button, FormField, Input } from "./ui";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { useApp } from "../hooks/useApp";

const RESEND_SECONDS = 60;

const COPY = {
  verify: { title: "Check your email.", action: "Verify email" },
  forgot: { title: "Forgot password?", action: "Send reset code" },
  reset: { title: "Set a new password.", action: "Change password" },
};

const AccountRecovery = ({ step, email, onStep, onVerified, onPending, onDone }) => {
  const { verifyEmail } = useApp();
  const [address, setAddress] = useState(email);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(step === "forgot" ? 0 : RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const run = async (task) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await task();
    } catch (err) {
      setError(friendlyError(err, "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const target = address.trim();
    if (!/^\S+@\S+\.\S+$/.test(target)) {
      setError("Enter a valid email address.");
      return;
    }
    if (step !== "forgot" && !/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (step === "reset" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    run(async () => {
      if (step === "verify") {
        try {
          await verifyEmail(target, code);
        } catch (err) {
          if (!err?.response?.headers?.["x-approval-required"]) throw err;
          onPending();
          return;
        }
        onVerified();
      } else if (step === "forgot") {
        await api.post("/auth/forgot-password", { email: target });
        onStep("reset", target);
      } else {
        const res = await api.post("/auth/reset-password", { email: target, code, password });
        onDone(res.data.message);
      }
    });
  };

  const resend = () =>
    run(async () => {
      const path = step === "verify" ? "/auth/resend-code" : "/auth/forgot-password";
      const res = await api.post(path, { email: address.trim() });
      setNotice(res.data.message);
      setWait(RESEND_SECONDS);
    });

  const subtitle = {
    verify: `We sent a 6-digit code to ${address}.`,
    forgot: "Enter your email and we will send you a 6-digit reset code.",
    reset: `If an account exists for ${address}, a 6-digit code is on its way.`,
  }[step];

  const linkClass =
    "font-semibold text-[var(--color-primary)] hover:underline cursor-pointer bg-transparent border-0 p-0 disabled:opacity-55 disabled:cursor-default disabled:no-underline";

  return (
    <div className="animate-fade-in">
      <div className="mb-3.5">
        <h2
          className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--color-text)] m-0 leading-tight"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {COPY[step].title}
        </h2>
        <p className="text-xs sm:text-[13px] text-[var(--color-text-secondary)] mt-1 mb-0 leading-snug">{subtitle}</p>
      </div>

      {error && (
        <div className="mb-3">
          <ErrorNotice message={error} compact />
        </div>
      )}
      {notice && (
        <div className="mb-3">
          <ErrorNotice tone="success" message={notice} compact />
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-2.5">
        {step === "forgot" && (
          <FormField label="Email address" htmlFor="recovery-email">
            <Input
              id="recovery-email"
              type="email"
              autoComplete="email"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="you@institution.edu"
              autoFocus
            />
          </FormField>
        )}
        {step !== "forgot" && (
          <FormField label="Verification code" htmlFor="recovery-code">
            <Input
              id="recovery-code"
              className="text-center text-lg tracking-[0.5em]"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              autoFocus
            />
          </FormField>
        )}
        {step === "reset" && (
          <FormField label="New password" htmlFor="recovery-password">
            <div className="relative">
              <Input
                id="recovery-password"
                className="pr-11"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer bg-transparent border-0"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </FormField>
        )}

        <Button type="submit" fullWidth size="md" loading={busy} className="mt-1 h-10">
          {busy ? "Processing..." : COPY[step].action}
          {!busy && <ArrowRight aria-hidden="true" size={16} />}
        </Button>
      </form>

      <div className="mt-3.5 pt-3.5 border-t border-[var(--color-border)] text-center text-xs sm:text-[13px] text-[var(--color-text-secondary)] space-y-2">
        {step !== "forgot" && (
          <div>
            Did not get the code?{" "}
            <button type="button" onClick={resend} disabled={busy || wait > 0} className={linkClass}>
              {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
            </button>
          </div>
        )}
        <div>
          <button type="button" onClick={() => onStep(null)} className={linkClass}>
            Back to sign in
          </button>
        </div>
      </div>
    </div>
  );
};

export default AccountRecovery;

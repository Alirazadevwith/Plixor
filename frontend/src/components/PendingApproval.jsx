import { Link } from "react-router-dom";
import { ArrowRight, Clock } from "lucide-react";
import { Button } from "./ui";

const PendingApproval = ({ onSignIn }) => (
  <div role="status" className="animate-fade-in text-center py-2">
    <div
      className="w-14 h-14 mx-auto mb-4 rounded-[var(--radius-full)] flex items-center justify-center text-[var(--color-primary)]"
      style={{ background: "color-mix(in srgb, var(--color-primary) 12%, transparent)" }}
    >
      <Clock size={26} />
    </div>
    <h2
      className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--color-text)] m-0 leading-tight"
      style={{ fontFamily: "var(--font-display)" }}
    >
      Your request is with our team
    </h2>
    <p className="text-sm text-[var(--color-text-secondary)] mt-2 mb-5 leading-relaxed">
      Thanks for joining PLIXOR. An administrator will review your teacher account. Once it is
      approved, you can sign in and open your dashboard.
    </p>
    <Link to="/" className="block">
      <Button fullWidth size="md" className="h-10 group">
        Go to home page
        <ArrowRight size={16} className="transition-transform duration-150 group-hover:translate-x-0.5" />
      </Button>
    </Link>
    <button
      type="button"
      onClick={onSignIn}
      className="mt-3 text-xs sm:text-[13px] font-semibold text-[var(--color-primary)] hover:underline cursor-pointer bg-transparent border-0 p-0"
    >
      Back to sign in
    </button>
  </div>
);

export default PendingApproval;

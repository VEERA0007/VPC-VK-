import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { VeeraLogo } from './VeeraLogo';

interface ParentAuthScreenProps {
  onLogin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onRegister: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function ParentAuthScreen({ onLogin, onRegister }: ParentAuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [hasAccounts, setHasAccounts] = useState<boolean | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data: { hasAccounts?: boolean }) => {
        if (!active) return;
        const exists = Boolean(data.hasAccounts);
        setHasAccounts(exists);
        if (!exists) {
          setMode('register');
        }
      })
      .catch(() => {
        if (active) setHasAccounts(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter both your email address and password.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'login'
          ? await onLogin(trimmedEmail, password)
          : await onRegister(trimmedEmail, password, displayName.trim() || 'Family');
      if (!result.ok) {
        setError(result.error || 'Could not sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-[440px] mx-auto bg-[#F4F6FB] border border-slate-200/90 rounded-[34px] shadow-[0_18px_50px_rgba(15,23,42,0.10)] overflow-hidden">
      {/* Top Curved Royal Blue Header matching Veera Parental Control */}
      <div className="bg-gradient-to-b from-[#335CF2] via-[#3E68F6] to-[#4E78FA] px-6 pt-8 pb-14 text-center rounded-b-[32px]">
        <div className="inline-flex items-center justify-center bg-white rounded-2xl px-4 py-2 shadow-md">
          <VeeraLogo variant="parent" />
        </div>
        <h1 className="mt-4 text-xl font-display font-bold text-white">
          Veera Parental Control
        </h1>
        <p className="mt-1 text-xs text-blue-100">
          Same account for Windows &amp; Android · Connected to Veera Kids
        </p>
      </div>

      {/* Form Card */}
      <div className="px-5 -mt-8 pb-7 relative z-10">
        <div className="bg-white rounded-[24px] p-5 shadow-[0_8px_28px_rgba(15,23,42,0.08)] space-y-4">
          {/* Sign In / Create Account Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#141C2E] shadow-xs'
                  : 'text-[#64748B] hover:text-[#141C2E]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#141C2E] shadow-xs'
                  : 'text-[#64748B] hover:text-[#141C2E]'
              }`}
            >
              Create Account
            </button>
          </div>

          {hasAccounts === false && mode === 'register' && (
            <div className="bg-[#EBF2FF] border border-[#C7D9FF] text-[#1E3A8A] text-[11.5px] px-3.5 py-2.5 rounded-xl flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#335CF2]" />
              <span>
                Create your guardian email and password once—then sign in with the same login on both Windows and Android.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="veera-auth-name"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Family / Parent Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="veera-auth-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Family"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#335CF2]/25 focus:border-[#335CF2]"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="veera-auth-email"
                className="block text-xs font-semibold text-[#334155] mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="veera-auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#335CF2]/25 focus:border-[#335CF2]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="veera-auth-password"
                className="block text-xs font-semibold text-[#334155] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="veera-auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#335CF2]/25 focus:border-[#335CF2]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#334155] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#335CF2] hover:bg-[#2852E5] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                ? 'Sign In to Parental Control'
                : 'Create Guardian Account'}
            </button>
          </form>

          <p className="text-center text-[11px] text-[#64748B]">
            No subscription required · Encrypted session kept in memory
          </p>
        </div>
      </div>
    </div>
  );
}

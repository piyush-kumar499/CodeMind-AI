import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

const getPasswordStrength = (pw) => {
  if (!pw || pw.length < 6) return null;
  let score = 0;
  if (/[a-z]/.test(pw)) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  if (pw.length >= 10) score++;
  if (score <= 2) return { label: 'Weak', color: 'bg-accent-danger', width: '33%' };
  if (score <= 3) return { label: 'Medium', color: 'bg-accent-warning', width: '66%' };
  return { label: 'Strong', color: 'bg-accent-success', width: '100%' };
};

export default function AuthPage({ initialTab }) {
  const { register, login, otpError, loginError, authLoading, authStep, otpEmail, otpAttempts, profile, verifyOtp, resendOtp, logout } = useAuthStore();
  const storeSetState = useAuthStore.setState;
  const [tab, setTab] = useState(initialTab || 'login');
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '', confirm_password: '' });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [matchError, setMatchError] = useState('');

  // OTP state
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpResending, setOtpResending] = useState(false);
  const [otpShake, setOtpShake] = useState(false);
  const otpInputs = useRef([]);

  // Prefill from navigation state (e.g. "Use a different email")
  useEffect(() => {
    if (location.state?.prefill) {
      setForm((f) => ({ ...f, ...location.state.prefill, email: '', password: '', confirm_password: '' }));
    }
  }, [location.state?.prefill]);

  // OTP countdown timer
  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  // Auto-focus first OTP box
  useEffect(() => {
    if (authStep === 'verify-otp') {
      setTimeout(() => otpInputs.current[0]?.focus(), 100);
    }
  }, [authStep]);

  // Real-time password match validation
  useEffect(() => {
    if (tab !== 'register' || !form.confirm_password) {
      setMatchError('');
      return;
    }
    setMatchError(form.password !== form.confirm_password ? 'Passwords do not match' : '');
  }, [form.password, form.confirm_password, tab]);

  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const validators = {
    first_name: (v) => tab === 'register' && !v.trim() ? 'First name is required' : '',
    last_name: (v) => tab === 'register' && !v.trim() ? 'Last name is required' : '',
    email: (v) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'Valid email is required' : '',
    password: (v) => {
      if (!v) return 'Password is required';
      if (v.length < 6) return 'At least 6 characters';
      return '';
    },
    confirm_password: (v) => tab === 'register' && v !== form.password ? 'Passwords do not match' : '',
  };

  const validate = () => {
    const errs = {};
    for (const key of tab === 'register' ? ['first_name', 'last_name', 'email', 'password', 'confirm_password'] : ['email', 'password']) {
      const msg = validators[key](form[key]);
      if (msg) errs[key] = msg;
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setErrors({});

    let ok;
    if (tab === 'register') {
      ok = await register({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
    } else {
      ok = await login({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
    }

    if (!ok) {
      setLoading(false);
    } else {
      setLoading(false);
    }
  };

  const switchTab = (t) => {
    setTab(t);
    setErrors({});
    setMatchError('');
    storeSetState({ otpError: '', loginError: '' });
    navigate(t === 'login' ? '/auth/login' : '/auth/register', { replace: true, state: { bg: location.state?.bg } });
  };

  // --- OTP handlers ---
  const handleOtpChange = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const newCode = [...otpCode];
    newCode[index] = value;
    setOtpCode(newCode);
    if (value && index < 5) {
      otpInputs.current[index + 1]?.focus();
    }
    if (value && index === 5) {
      setTimeout(() => handleOtpSubmit(newCode.join('')), 50);
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpCode[index] && index > 0) {
      otpInputs.current[index - 1]?.focus();
    }
    if (e.key === 'Enter') {
      handleOtpSubmit(otpCode.join(''));
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setOtpCode(pasted.split(''));
      otpInputs.current[5]?.focus();
      setTimeout(() => handleOtpSubmit(pasted), 50);
    }
  };

  const handleOtpSubmit = async (code) => {
    const otp = code || otpCode.join('');
    if (otp.length !== 6) return;
    setOtpLoading(true);
    const ok = await verifyOtp({ email: otpEmail, code: otp });
    setOtpLoading(false);
    if (!ok) {
      setOtpCode(['', '', '', '', '', '']);
      otpInputs.current[0]?.focus();
      setOtpShake(true);
      setTimeout(() => setOtpShake(false), 500);
    }
  };

  const handleOtpResend = async () => {
    setOtpResending(true);
    const ok = await resendOtp();
    if (ok) { setOtpCode(['', '', '', '', '', '']); setOtpCooldown(60); }
    setOtpResending(false);
  };

  const handleUseDifferentEmail = async () => {
    await logout();
    navigate('/auth/login', {
      replace: true,
      state: { bg: location.state?.bg },
    });
  };

  const otpIsValid = otpCode.join('').length === 6;
  const strength = getPasswordStrength(form.password);

  // Shared left panel
  const leftPanel = (
    <div className="hidden md:flex flex-1 items-center justify-center bg-gradient-to-br from-accent/5 to-bg-primary">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-accent/10 flex items-center justify-center">
          <svg className="w-8 h-8 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-text-primary mb-2">CodeMind</h1>
        <p className="text-sm text-text-secondary leading-relaxed">
          Your AI-powered coding companion. Chat with state-of-the-art language models, manage conversations, and streamline your development workflow.
        </p>
      </div>
    </div>
  );

  // ===== OTP Verification View =====
  if (authStep === 'verify-otp') {
    const isExhausted = otpAttempts <= 0;
    return (
      <div className="h-full flex flex-col md:flex-row bg-bg-primary overflow-hidden">
        {/* Mobile branding */}
        <div className="md:hidden flex items-center justify-center pt-8 pb-4 px-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center">
              <svg className="w-4 h-4 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
            </div>
            <span className="text-lg font-semibold text-text-primary">CodeMind</span>
          </div>
        </div>
        {leftPanel}
        <div className="flex-1 flex items-center justify-center p-4 md:p-8">
          <div className="w-full max-w-sm text-center">
            <div className="w-14 h-14 mx-auto mb-6 rounded-2xl bg-accent/10 flex items-center justify-center">
              <svg className="w-7 h-7 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-text-primary mb-2">Verify your email</h2>
            <p className="text-sm text-text-secondary mb-1">We sent a 6-digit code to</p>
            <p className="text-sm text-text-primary font-semibold mb-6">{otpEmail || profile?.email || ''}</p>

            <div className={`flex justify-center gap-2 md:gap-3 mb-6 ${otpShake ? 'animate-shake' : ''}`} onPaste={handleOtpPaste}>
              {otpCode.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => (otpInputs.current[i] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(i, e)}
                  disabled={isExhausted}
                  className={`w-10 md:w-11 h-12 md:h-14 text-center text-lg font-semibold text-text-primary bg-bg-secondary border-2 rounded-xl outline-none transition-all
                    ${isExhausted ? 'border-border/50 opacity-40 cursor-not-allowed' : otpError ? 'border-accent-danger' : 'border-border focus:border-accent focus:shadow-[0_0_0_3px_rgba(99,102,241,0.15)]'}
                  `}
                />
              ))}
            </div>

            {otpError && (
              <div className="mb-4 bg-accent-danger/10 border border-accent-danger/20 rounded-lg px-3 py-2">
                <p className="text-xs text-accent-danger">{otpError}</p>
              </div>
            )}

            {!isExhausted && (
              <p className="text-xs text-text-tertiary mb-4">{otpAttempts} attempt{otpAttempts !== 1 ? 's' : ''} remaining</p>
            )}

            <button
              onClick={() => handleOtpSubmit()}
              disabled={!otpIsValid || otpLoading || isExhausted}
              className="w-full py-2.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors mb-4"
            >
              {otpLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Verifying...
                </span>
              ) : (
                'Verify Email'
              )}
            </button>

            {!isExhausted ? (
              <div className="flex items-center justify-center gap-1 text-xs text-text-tertiary">
                <span>Didn't receive it?</span>
                {otpCooldown > 0 ? (
                  <span className="text-text-tertiary">Resend code ({otpCooldown}s)</span>
                ) : (
                  <button
                    onClick={handleOtpResend}
                    disabled={otpResending}
                    className="text-accent hover:text-accent/80 disabled:opacity-50 transition-colors"
                  >
                    {otpResending ? 'Sending...' : 'Resend code'}
                  </button>
                )}
              </div>
            ) : (
              <button
                onClick={handleOtpResend}
                disabled={otpResending}
                className="text-xs text-accent hover:text-accent/80 disabled:opacity-50 transition-colors mb-4"
              >
                {otpResending ? 'Sending...' : 'Request new OTP'}
              </button>
            )}

            <div className="mt-6 pt-6 border-t border-border">
              <button
                onClick={handleUseDifferentEmail}
                className="text-xs text-text-tertiary hover:text-text-secondary transition-colors"
              >
                Back to sign in
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===== Login / Register View =====
  return (
    <div className="h-full flex flex-col md:flex-row bg-bg-primary overflow-hidden overflow-y-auto">
      {/* Mobile branding */}
      <div className="md:hidden flex items-center justify-center pt-8 pb-2 px-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center">
            <svg className="w-4 h-4 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
          </div>
          <span className="text-lg font-semibold text-text-primary">CodeMind</span>
        </div>
      </div>
      {leftPanel}
      <div className="flex-1 flex items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-sm">
          <div className="flex mb-8 bg-bg-secondary rounded-lg p-1">
            <button
              onClick={() => switchTab('login')}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                tab === 'login' ? 'bg-accent text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => switchTab('register')}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                tab === 'register' ? 'bg-accent text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Create Account
            </button>
          </div>

          {location.state?.authMessage && (
            <div className="flex items-center gap-2 px-4 py-3 mb-4 text-xs rounded-xl bg-accent/10 text-accent border border-accent/20 animate-fade-in">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
              {location.state.authMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {tab === 'register' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">First Name</label>
                  <input
                    type="text"
                    value={form.first_name}
                    onChange={(e) => update('first_name', e.target.value)}
                    className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                    placeholder="John"
                  />
                  {errors.first_name && <p className="text-[11px] text-accent-danger mt-1">{errors.first_name}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Last Name</label>
                  <input
                    type="text"
                    value={form.last_name}
                    onChange={(e) => update('last_name', e.target.value)}
                    className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                    placeholder="Doe"
                  />
                  {errors.last_name && <p className="text-[11px] text-accent-danger mt-1">{errors.last_name}</p>}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                placeholder="you@example.com"
              />
              {errors.email && <p className="text-[11px] text-accent-danger mt-1">{errors.email}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => update('password', e.target.value)}
                  className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 pr-10 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                  placeholder={tab === 'register' ? 'Create a password' : 'Enter your password'}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary transition-colors">
                  {showPassword ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>
                  )}
                </button>
              </div>
              {errors.password && <p className="text-[11px] text-accent-danger mt-1">{errors.password}</p>}

              {tab === 'register' && strength && (
                <div className="mt-2">
                  <div className="h-1 w-full bg-bg-tertiary rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${strength.color}`} style={{ width: strength.width }} />
                  </div>
                  <p className={`text-[11px] mt-0.5 ${strength.label === 'Weak' ? 'text-accent-danger' : strength.label === 'Medium' ? 'text-accent-warning' : 'text-accent-success'}`}>
                    {strength.label}
                  </p>
                </div>
              )}

              {tab === 'login' && (
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={() => navigate('/auth/forgot-password', { state: { bg: location.state?.bg || '/' }, replace: true })}
                    className="text-xs text-accent hover:text-accent/80 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </div>

            {tab === 'register' && (
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Confirm Password</label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    value={form.confirm_password}
                    onChange={(e) => update('confirm_password', e.target.value)}
                    className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 pr-10 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                    placeholder="Confirm your password"
                  />
                  <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary transition-colors">
                    {showConfirm ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>
                    )}
                  </button>
                </div>
                {matchError && <p className="text-[11px] text-accent-danger mt-1">{matchError}</p>}
              </div>
            )}

            {(loginError && tab === 'login') || (otpError && tab === 'register') ? (
              <div className="bg-accent-danger/10 border border-accent-danger/20 rounded-lg px-3 py-2">
                <p className="text-xs text-accent-danger">{loginError || otpError}</p>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading || authLoading}
              className="w-full py-2.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  {tab === 'register' ? 'Creating account...' : 'Signing in...'}
                </span>
              ) : (
                tab === 'register' ? 'Create Account' : 'Sign In'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

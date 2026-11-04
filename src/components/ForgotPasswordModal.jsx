import { useState, useRef, useEffect } from 'react';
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

export default function ForgotPasswordModal() {
  const { forgotStep, forgotEmail, forgotError, forgotAttempts, sendForgotOtp, verifyForgotOtp, forgotResetPassword, resetForgotFlow } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  // OTP state
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpShake, setOtpShake] = useState(false);
  const otpInputs = useRef([]);

  // Reset password state
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [matchError, setMatchError] = useState('');

  useEffect(() => {
    if (forgotStep === 'otp') {
      setTimeout(() => otpInputs.current[0]?.focus(), 100);
    }
  }, [forgotStep]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    if (!confirmPassword) { setMatchError(''); return; }
    setMatchError(password !== confirmPassword ? 'Passwords do not match' : '');
  }, [password, confirmPassword]);

  // Auto-redirect to login after success
  useEffect(() => {
    if (forgotStep === 'success') {
      const timer = setTimeout(() => {
        resetForgotFlow();
        const bg = location.state?.bg;
        navigate(bg || '/auth/login', { replace: true });
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [forgotStep]);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    setLoading(true);
    const ok = await sendForgotOtp(email.trim().toLowerCase());
    setLoading(false);
    if (ok) setOtpCooldown(60);
  };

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
    const ok = await verifyForgotOtp(otp);
    setOtpLoading(false);
    if (!ok) {
      setOtpCode(['', '', '', '', '', '']);
      otpInputs.current[0]?.focus();
      setOtpShake(true);
      setTimeout(() => setOtpShake(false), 500);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    if (password.length < 6 || password !== confirmPassword) return;
    setResetLoading(true);
    await forgotResetPassword(password);
    setResetLoading(false);
  };

  const handleBackToLogin = () => {
    resetForgotFlow();
    navigate('/auth/login', { replace: true, state: { bg: location.state?.bg } });
  };

  const strength = getPasswordStrength(password);
  const otpIsValid = otpCode.join('').length === 6;
  const emailError = forgotStep === 'email' && forgotError;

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

  // Success step
  if (forgotStep === 'success') {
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
            <div className="w-14 h-14 mx-auto mb-5 rounded-full bg-accent-success/10 flex items-center justify-center">
              <svg className="w-7 h-7 text-accent-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m4.5 12.75 6 6 9-13.5" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-text-primary mb-2">Password Reset</h2>
            <p className="text-sm text-text-secondary mb-6">
              Your password has been reset successfully. Redirecting you to login...
            </p>
            <button onClick={handleBackToLogin} className="text-xs text-accent hover:text-accent/80 transition-colors">
              Go to login now
            </button>
          </div>
        </div>
      </div>
    );
  }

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
          <button onClick={handleBackToLogin} className="flex items-center gap-1.5 text-xs text-text-tertiary hover:text-text-secondary transition-colors mb-8">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            Back to login
          </button>

          {/* Step 1: Enter email */}
          {forgotStep === 'email' && (
            <>
              <h2 className="text-xl font-semibold text-text-primary mb-2">Reset your password</h2>
              <p className="text-sm text-text-secondary mb-6">Enter your email address and we'll send you a verification code.</p>

              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                    placeholder="you@example.com"
                    autoFocus
                  />
                  {emailError && <p className="text-[11px] text-accent-danger mt-1">{emailError}</p>}
                </div>

                <button
                  type="submit"
                  disabled={loading || !email}
                  className="w-full py-2.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Sending...
                    </span>
                  ) : (
                    'Send OTP'
                  )}
                </button>
              </form>
            </>
          )}

          {/* Step 2: Verify OTP */}
          {forgotStep === 'otp' && (
            <div className="text-center">
              <h2 className="text-xl font-semibold text-text-primary mb-2">Verify your email</h2>
              <p className="text-sm text-text-secondary mb-1">We sent a 6-digit code to</p>
              <p className="text-sm text-text-primary font-semibold mb-6">{forgotEmail}</p>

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
                    className={`w-10 md:w-11 h-12 md:h-14 text-center text-lg font-semibold text-text-primary bg-bg-secondary border-2 rounded-xl outline-none transition-all
                      ${forgotError ? 'border-accent-danger' : 'border-border focus:border-accent focus:shadow-[0_0_0_3px_rgba(99,102,241,0.15)]'}
                    `}
                  />
                ))}
              </div>

              {forgotError && (
                <div className="mb-4 bg-accent-danger/10 border border-accent-danger/20 rounded-lg px-3 py-2">
                  <p className="text-xs text-accent-danger">{forgotError}</p>
                </div>
              )}

              <p className="text-xs text-text-tertiary mb-4">{forgotAttempts} attempt{forgotAttempts !== 1 ? 's' : ''} remaining</p>

              <button
                onClick={() => handleOtpSubmit()}
                disabled={!otpIsValid || otpLoading}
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

              <div className="flex items-center justify-center gap-1 text-xs text-text-tertiary">
                <span>Didn't receive it?</span>
                {otpCooldown > 0 ? (
                  <span className="text-text-tertiary">Resend code ({otpCooldown}s)</span>
                ) : (
                  <button
                    onClick={async () => {
                      const ok = await sendForgotOtp(forgotEmail);
                      if (ok) setOtpCooldown(60);
                    }}
                    className="text-accent hover:text-accent/80 transition-colors"
                  >
                    Resend code
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Reset password */}
          {forgotStep === 'reset' && (
            <>
              <h2 className="text-xl font-semibold text-text-primary mb-2">Reset your password</h2>
              <p className="text-sm text-text-secondary mb-6">Enter your new password below.</p>

              <form onSubmit={handleReset} className="space-y-4" noValidate>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">New Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 pr-10 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                      placeholder="Create a new password"
                      autoFocus
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary transition-colors">
                      {showPassword ? (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>
                      )}
                    </button>
                  </div>

                  {strength && (
                    <div className="mt-2">
                      <div className="h-1 w-full bg-bg-tertiary rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${strength.color}`} style={{ width: strength.width }} />
                      </div>
                      <p className={`text-[11px] mt-0.5 ${strength.label === 'Weak' ? 'text-accent-danger' : strength.label === 'Medium' ? 'text-accent-warning' : 'text-accent-success'}`}>
                        {strength.label}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Confirm New Password</label>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-bg-secondary border border-border rounded-lg px-3 py-2 pr-10 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                      placeholder="Confirm your new password"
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

                {forgotError && (
                  <div className="bg-accent-danger/10 border border-accent-danger/20 rounded-lg px-3 py-2">
                    <p className="text-xs text-accent-danger">{forgotError}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={resetLoading || password.length < 6 || password !== confirmPassword}
                  className="w-full py-2.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  {resetLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Resetting...
                    </span>
                  ) : (
                    'Reset Password'
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

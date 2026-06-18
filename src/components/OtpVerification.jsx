import { useState, useRef, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';

export default function OtpVerification() {
  const { user, profile, otpEmail, otpError, verifyOtp, resendOtp, logout } = useAuthStore();
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [sent, setSent] = useState(false);
  const inputs = useRef([]);

  const email = otpEmail || user?.email || profile?.email || '';

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  const handleChange = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const newCode = [...code];
    newCode[index] = value;
    setCode(newCode);
    if (value && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
    if (e.key === 'Enter') {
      handleSubmit();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setCode(pasted.split(''));
      inputs.current[5]?.focus();
    }
  };

  const handleSubmit = async () => {
    const otp = code.join('');
    if (otp.length !== 6) return;
    setLoading(true);
    await verifyOtp({ email, code: otp });
    setLoading(false);
  };

  const handleResend = async () => {
    setResending(true);
    const ok = await resendOtp();
    if (ok) setSent(true);
    setResending(false);
  };

  const isValid = code.join('').length === 6;

  return (
    <div className="h-full flex bg-bg-primary overflow-hidden">
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm text-center">
          <div className="w-14 h-14 mx-auto mb-6 rounded-2xl bg-accent/10 flex items-center justify-center">
            <svg className="w-7 h-7 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-text-primary mb-2">Verify your email</h2>
          <p className="text-sm text-text-secondary mb-6">
            We sent a 6-digit code to<br />
            <span className="text-text-primary font-medium">{email}</span>
          </p>

          <div className="flex justify-center gap-2.5 mb-6" onPaste={handlePaste}>
            {code.map((digit, i) => (
              <input
                key={i}
                ref={(el) => (inputs.current[i] = el)}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                className="w-10 h-12 text-center text-lg font-semibold text-text-primary bg-bg-secondary border border-border rounded-lg outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors"
              />
            ))}
          </div>

          {otpError && (
            <div className="mb-4 bg-accent-danger/10 border border-accent-danger/20 rounded-lg px-3 py-2">
              <p className="text-xs text-accent-danger">{otpError}</p>
            </div>
          )}

          {sent && (
            <div className="mb-4 bg-accent-success/10 border border-accent-success/20 rounded-lg px-3 py-2">
              <p className="text-xs text-accent-success">A new code has been sent to your email.</p>
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={!isValid || loading}
            className="w-full py-2.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors mb-4"
          >
            {loading ? (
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
            <button
              onClick={handleResend}
              disabled={resending}
              className="text-accent hover:text-accent/80 disabled:opacity-50 transition-colors"
            >
              {resending ? 'Sending...' : 'Resend code'}
            </button>
          </div>

          <div className="mt-6 pt-6 border-t border-border">
            <button
              onClick={logout}
              className="text-xs text-text-tertiary hover:text-text-secondary transition-colors"
            >
              Use a different email
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

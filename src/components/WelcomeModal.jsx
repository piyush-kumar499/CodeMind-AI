import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function WelcomeModal() {
  const { showWelcome, welcomeType, dismissWelcome, profile, registerName } = useAuthStore();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const name = profile?.first_name || registerName.first || 'there';

  useEffect(() => {
    if (showWelcome) {
      requestAnimationFrame(() => setVisible(true));
    } else {
      setVisible(false);
    }
  }, [showWelcome]);

  const handleGetStarted = () => {
    dismissWelcome();
    navigate('/', { replace: true });
  };

  if (!showWelcome) return null;

  const isFirst = welcomeType === 'first';

  return (
    <div
      className={`fixed inset-0 z-[300] flex items-center justify-center transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}
      onClick={handleGetStarted}
    >
      <div className="absolute inset-0 bg-black/60" />
      <div
        className="relative w-[90vw] max-w-md bg-bg-secondary border border-border rounded-2xl shadow-2xl p-10 text-center animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-accent/10 flex items-center justify-center">
          <svg className="w-9 h-9 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        </div>

        <h2 className="text-xl font-semibold text-text-primary mb-2">
          {isFirst ? `Welcome, ${name}!` : `Welcome back, ${name}!`}
        </h2>
        <p className="text-sm text-text-secondary mb-7 leading-relaxed">
          {isFirst
            ? "Your email has been verified. You're all set to start using CodeMind."
            : "Glad to see you again. You're all set to continue using CodeMind."}
        </p>

        <button
          onClick={handleGetStarted}
          className="px-8 py-2.5 bg-accent hover:bg-accent/90 text-white text-sm font-medium rounded-lg transition-colors"
        >
          {isFirst ? 'Get Started' : 'Continue'}
        </button>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import InputArea from './InputArea';

export default function HomeView() {
  const navigate = useNavigate();
  const authStep = useAuthStore((s) => s.authStep);
  const profile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const displayName = profile?.first_name
    ? profile.first_name
    : user?.email?.split('@')[0] || '';
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem('codemind-auth-banner-dismissed') === '1'; } catch { return false; }
  });

  const handleDismiss = () => {
    setDismissed(true);
    try { localStorage.setItem('codemind-auth-banner-dismissed', '1'); } catch {}
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-4 max-md:px-2 pb-10 max-md:pb-6">
      {/* Desktop: inline auth suggestion banner */}
      {authStep === 'unauthenticated' && !dismissed && (
        <div className="hidden md:flex flex-wrap items-center gap-3 px-5 py-3 mx-auto mt-4 w-full max-w-[760px] bg-accent/5 border border-accent/15 rounded-xl shadow-sm shadow-accent/5">
          <div className="w-9 h-9 rounded-full bg-accent/10 items-center justify-center shrink-0 flex">
            <svg className="w-[18px] h-[18px] text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-text-primary">Sign in to start chatting</p>
            <p className="text-xs text-text-tertiary mt-0.5">Login or create an account to use CodeMind</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/auth/login', { state: { bg: window.location.pathname } })}
              className="px-4 py-2 rounded-lg bg-accent hover:bg-accent/90 text-white text-sm font-medium transition-all hover:shadow-lg hover:shadow-accent/20 shrink-0"
            >
              Login
            </button>
            <button
              onClick={() => navigate('/auth/register', { state: { bg: window.location.pathname } })}
              className="px-4 py-2 rounded-lg bg-bg-tertiary hover:bg-bg-tertiary/70 text-text-secondary hover:text-text-primary text-sm font-medium transition-colors shrink-0"
            >
              Sign Up
            </button>
            <button
              onClick={handleDismiss}
              className="p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors shrink-0"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Mobile: centered overlay auth suggestion */}
      {authStep === 'unauthenticated' && !dismissed && (
        <div className="md:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="mx-4 w-full max-w-sm bg-bg-primary border border-accent/15 rounded-xl shadow-xl shadow-black/20 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center shrink-0 mt-0.5">
                <svg className="w-[18px] h-[18px] text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-text-primary">Sign in to start chatting</p>
                <p className="text-xs text-text-tertiary mt-0.5">Login or create an account to use CodeMind</p>
              </div>
              <button
                onClick={handleDismiss}
                className="p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors shrink-0 -mr-1 -mt-1"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => navigate('/auth/login', { state: { bg: window.location.pathname } })}
                className="flex-1 px-4 py-2.5 rounded-lg bg-accent hover:bg-accent/90 text-white text-sm font-medium transition-all hover:shadow-lg hover:shadow-accent/20"
              >
                Login
              </button>
              <button
                onClick={() => navigate('/auth/register', { state: { bg: window.location.pathname } })}
                className="flex-1 px-4 py-2.5 rounded-lg bg-bg-tertiary hover:bg-bg-tertiary/70 text-text-secondary hover:text-text-primary text-sm font-medium transition-colors"
              >
                Sign Up
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col items-center justify-center">
        <div className="w-full max-w-[760px] flex flex-col items-center gap-6">
          <div className="text-center">
            <h1 className="text-3xl max-md:text-2xl font-semibold text-text-primary">{greeting}{displayName ? `, ${displayName}` : ''}</h1>
            <p className="text-base max-md:text-sm text-text-secondary mt-1.5">What can I help you build today?</p>
          </div>
          <div className="w-full">
            <InputArea centered />
          </div>
        </div>
      </div>
    </div>
  );
}

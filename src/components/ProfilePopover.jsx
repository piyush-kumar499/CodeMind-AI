import { useRef, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function ProfilePopover({ onClose }) {
  const navigate = useNavigate();
  const { profile, user, logout, updateProfile } = useAuthStore();
  const authStep = useAuthStore((s) => s.authStep);
  const ref = useRef(null);
  const [editing, setEditing] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [first_name, setFirst] = useState('');
  const [last_name, setLast] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (profile) { setFirst(profile.first_name || ''); setLast(profile.last_name || ''); }
  }, [profile]);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  const handleSave = async () => {
    if (!first_name.trim() || !last_name.trim()) { setMessage('Both fields are required.'); return; }
    setSaving(true); setMessage('');
    const ok = await updateProfile({ first_name: first_name.trim(), last_name: last_name.trim() });
    setSaving(false);
    setMessage(ok ? 'Profile updated!' : 'Failed to save.');
    if (ok) setTimeout(() => { setMessage(''); setEditing(false); }, 1500);
  };

  // Unauthenticated state — show login options
  if (authStep === 'unauthenticated') {
    return (
      <div
        ref={ref}
        className="absolute bottom-full left-2 mb-2 w-56 bg-bg-secondary border border-border rounded-xl shadow-2xl animate-fade-in overflow-hidden z-[200]"
      >
        <div className="p-1">
          <button
            onClick={() => { navigate('/auth/login', { state: { bg: window.location.pathname } }); onClose(); }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Login
          </button>
          <button
            onClick={() => { navigate('/auth/register', { state: { bg: window.location.pathname } }); onClose(); }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
            Sign Up
          </button>
        </div>
      </div>
    );
  }

  const displayName = profile?.first_name || profile?.last_name
    ? `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim()
    : 'User';
  const email = user?.email || profile?.email || '';
  const initials = (profile?.first_name?.[0] || email?.[0] || '?').toUpperCase();

  return (
    <div
      ref={ref}
      className="absolute bottom-full left-2 mb-2 w-64 bg-bg-secondary border border-border rounded-xl shadow-2xl animate-fade-in overflow-hidden z-[200]"
    >
      {/* Profile info */}
      <div className="p-3 border-b border-border flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center text-sm font-semibold text-accent shrink-0">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-text-primary truncate">{displayName}</p>
          <p className="text-[11px] text-text-tertiary truncate">{email}</p>
        </div>
      </div>

      {editing ? (
        /* Edit profile form */
        <div className="p-3 space-y-3">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">First Name</label>
            <input type="text" value={first_name} onChange={(e) => setFirst(e.target.value)} className="w-full bg-bg-primary border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none focus:border-accent" />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Last Name</label>
            <input type="text" value={last_name} onChange={(e) => setLast(e.target.value)} className="w-full bg-bg-primary border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none focus:border-accent" />
          </div>
          {message && (
            <div className={`rounded-lg px-2 py-1.5 text-xs ${message === 'Profile updated!' ? 'bg-accent-success/10 text-accent-success' : 'bg-accent-danger/10 text-accent-danger'}`}>
              {message}
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={saving} className="flex-1 py-1.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer">
              {saving ? 'Saving...' : 'Save'}
            </button>
            <button onClick={() => { setEditing(false); setMessage(''); }} className="py-1.5 px-3 bg-bg-tertiary hover:bg-bg-tertiary/70 text-text-secondary text-xs font-medium rounded-lg transition-colors cursor-pointer">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        /* Actions */
        <div className="p-1">
          <button
            onClick={() => setEditing(true)}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            Edit Profile
          </button>
          <button
            onClick={() => setConfirmLogout(true)}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-accent-danger hover:bg-accent-danger/10 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Log Out
          </button>
        </div>
      )}

      {confirmLogout && (
        <div className="border-t border-border p-3 space-y-3">
          <p className="text-xs text-text-secondary text-center">Are you sure you want to log out?</p>
          <div className="flex gap-2">
            <button onClick={() => { logout(); onClose(); }} className="flex-1 py-1.5 bg-accent-danger hover:bg-accent-danger/90 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer">
              Log Out
            </button>
            <button onClick={() => setConfirmLogout(false)} className="py-1.5 px-3 bg-bg-tertiary hover:bg-bg-tertiary/70 text-text-secondary text-xs font-medium rounded-lg transition-colors cursor-pointer">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

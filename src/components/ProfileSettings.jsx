import { useState, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';

export default function ProfileSettings() {
  const open = useUiStore((s) => s.profileSettingsOpen);
  const toggle = useUiStore((s) => s.toggleProfileSettings);
  const { profile, user, updateProfile } = useAuthStore();

  const [first_name, setFirst] = useState('');
  const [last_name, setLast] = useState('');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) {
      setFirst(profile.first_name || '');
      setLast(profile.last_name || '');
    }
  }, [profile]);

  useEffect(() => {
    if (!open) {
      setSuccess(false);
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    if (!first_name.trim() || !last_name.trim()) {
      setError('Both fields are required.');
      return;
    }
    setSaving(true);
    setError('');
    const ok = await updateProfile({ first_name: first_name.trim(), last_name: last_name.trim() });
    setSaving(false);
    if (ok) {
      setSuccess(true);
      setTimeout(() => toggle(), 1200);
    } else {
      setError('Failed to save. Please try again.');
    }
  };

  const email = user?.email || profile?.email || '';

  return (
    <div className="fixed inset-0 z-[110] flex justify-end" onClick={toggle}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative w-[400px] h-full bg-bg-secondary border-l border-border overflow-y-auto animate-slide-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text-primary">Profile Settings</h2>
          <button onClick={toggle} className="p-1 rounded hover:bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-5">
          {/* Avatar */}
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center text-2xl font-semibold text-accent">
              {(first_name?.[0] || email?.[0] || '?').toUpperCase()}
            </div>
          </div>

          {/* Email (read-only) */}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Email</label>
            <input
              type="email"
              value={email}
              disabled
              className="w-full bg-bg-primary border border-border rounded-lg px-3 py-2 text-sm text-text-tertiary outline-none cursor-not-allowed"
            />
          </div>

          {/* First name */}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">First Name</label>
            <input
              type="text"
              value={first_name}
              onChange={(e) => setFirst(e.target.value)}
              className="w-full bg-bg-primary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
              placeholder="John"
            />
          </div>

          {/* Last name */}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Last Name</label>
            <input
              type="text"
              value={last_name}
              onChange={(e) => setLast(e.target.value)}
              className="w-full bg-bg-primary border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
              placeholder="Doe"
            />
          </div>

          {error && (
            <div className="bg-accent-danger/10 border border-accent-danger/20 rounded-lg px-3 py-2">
              <p className="text-xs text-accent-danger">{error}</p>
            </div>
          )}

          {success && (
            <div className="bg-accent-success/10 border border-accent-success/20 rounded-lg px-3 py-2">
              <p className="text-xs text-accent-success">Profile updated successfully!</p>
            </div>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full py-2.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

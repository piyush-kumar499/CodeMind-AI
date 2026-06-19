import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { loadAllUserData } from '../lib/dataService';

export const useAuthStore = create((set, get) => ({
  // --- Core State ---
  user: null,
  profile: null,
  session: null,
  authLoading: true,
  authStep: 'loading',
  otpSent: false,
  otpError: '',
  loginError: '',
  otpEmail: '',
  registerName: { first: '', last: '' },
  showWelcome: false,
  welcomeType: 'first',

  // --- OTP verification state ---
  otpAttempts: 4,
  otpAttemptsExhausted: false,
  // Temporary password store for signing in after OTP verification (never persisted)
  _otpPassword: '',

  // --- Forgot Password state ---
  forgotStep: 'email',
  forgotEmail: '',
  forgotError: '',
  forgotAttempts: 4,

  // --- Initialize ---
  init: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      set({ session, user: session.user });
      await get().refreshProfile();
    } else {
      set({ authLoading: false, authStep: 'unauthenticated' });
    }

    supabase.auth.onAuthStateChange((event, session) => {
      const currentStep = get().authStep;
      set({ session, user: session?.user ?? null });

      if (event === 'SIGNED_IN' && session) {
        get().refreshProfile();
      }

      if (!session && currentStep !== 'verify-otp') {
        get().stopSessionValidation();
        set({
          profile: null, authStep: 'unauthenticated', authLoading: false,
          otpEmail: '', otpSent: false, otpError: '',
        });
      }
    });
  },

  // --- Refresh profile from DB ---
  refreshProfile: async (retries = 3) => {
    const { user } = get();
    if (!user) return;
    let profile = null;
    for (let i = 0; i < retries; i++) {
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      if (data) { profile = data; break; }
      if (i < retries - 1) await new Promise((r) => setTimeout(r, 1500));
    }
    if (!profile) {
      get().logout();
      return;
    }
    const isVerified = profile.email_verified;
    set({
      profile,
      authStep: isVerified ? 'authenticated' : 'verify-otp',
      otpEmail: isVerified ? get().otpEmail : profile.email,
      authLoading: false,
    });
    if (isVerified) {
      get().startSessionValidation();
      try {
        const data = await loadAllUserData(user.id);
        const { useSettingsStore } = await import('../store/settingsStore');
        const { useChatStore } = await import('../store/chatStore');
        if (data.settings) {
          const { ...restSettings } = data.settings;
          delete restSettings.enabledModels;
          delete restSettings.currentModel;
          delete restSettings.currentProvider;
          useSettingsStore.setState({ ...useSettingsStore.getState(), ...restSettings, loaded: true });
        } else {
          useSettingsStore.setState({ loaded: true });
        }
        const currentProviders = useChatStore.getState().providers;
        const mergedProviders = [...currentProviders];
        for (const p of data.providers) {
          const idx = mergedProviders.findIndex((dp) => dp.id === p.id);
          if (idx >= 0) mergedProviders[idx] = p;
          else mergedProviders.push(p);
        }
        const { modelsByProvider: existingModels } = useChatStore.getState();
        const mergedModels = { ...existingModels };
        for (const p of data.providers) {
          if (p.models && p.models.length > 0) {
            mergedModels[p.id] = p.models;
          } else if (!mergedModels[p.id]) {
            mergedModels[p.id] = [];
          }
        }
        const prev = useChatStore.getState();
        useChatStore.setState({
          chats: data.chats,
          providers: mergedProviders,
          apiKeys: data.apiKeys,
          modelsByProvider: mergedModels,
          enabledModels: Object.keys(data.enabledModels).length > 0 ? data.enabledModels : (data.settings?.enabledModels || {}),
          currentModel: prev.currentModel ?? data.currentModel,
          currentProvider: prev.currentProvider ?? data.currentProvider,
        });
      } catch (e) {
        console.error('Failed to load user data:', e);
      }
    }
  },

  // --- Validate user session (used by periodic check) ---
  _validationTimer: null,

  validateUserSession: async () => {
    const { user, authStep } = get();
    if (!user || authStep !== 'authenticated') return;

    try {
      const supabaseClient = (await import('../lib/supabase')).supabase;
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session?.access_token) {
        get().logout();
        return;
      }

      const res = await fetch('/api/check-user-status', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (!data.valid) {
        get().logout();
      }
    } catch (e) {
      // Silently fail — don't logout on network errors
    }
  },

  startSessionValidation: () => {
    if (get()._validationTimer) clearInterval(get()._validationTimer);
    const timer = setInterval(() => get().validateUserSession(), 60000);
    set({ _validationTimer: timer });
  },

  stopSessionValidation: () => {
    if (get()._validationTimer) {
      clearInterval(get()._validationTimer);
      set({ _validationTimer: null });
    }
  },

  // --- Check user status (returns { valid, banned }) ---
  checkUserStatus: async () => {
    const { user } = get();
    if (!user) return { valid: false };

    try {
      const supabaseClient = (await import('../lib/supabase')).supabase;
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session?.access_token) return { valid: false };

      const res = await fetch('/api/check-user-status', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}` },
      });
      return await res.json();
    } catch {
      return { valid: true }; // optimistic on network errors
    }
  },

  // --- Register ---
  register: async ({ first_name, last_name, email, password }) => {
    set({ otpError: '', otpSent: false });

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { first_name, last_name } },
    });

    if (error) {
      set({ otpError: error.message });
      return false;
    }

    if (!data.user) {
      set({ otpError: 'Registration failed. Please try again.' });
      return false;
    }

    // Save user/session from signUp so refreshProfile can find the user
    if (data.session) {
      set({ user: data.user, session: data.session, _otpPassword: '' });
    } else {
      set({ user: data.user, _otpPassword: password });
    }

    let res;
    try {
      res = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
    } catch (e) {
      set({ otpError: 'Cannot reach server. Make sure the server is running.' });
      return false;
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      set({ otpError: err.error || 'Failed to send verification email.' });
      return false;
    }

    set({
      otpSent: true,
      otpEmail: email,
      registerName: { first: first_name, last: last_name },
      authStep: 'verify-otp',
      otpAttempts: 4,
      otpAttemptsExhausted: false,
    });
    return true;
  },

  // --- Verify OTP ---
  verifyOtp: async ({ email, code }) => {
    set({ otpError: '' });

    try {
      const res = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const attempts = get().otpAttempts - 1;
        set({
          otpError: err.error || 'Invalid or expired OTP.',
          otpAttempts: attempts,
          otpAttemptsExhausted: attempts <= 0,
        });
        return false;
      }
    } catch (e) {
      set({ otpError: 'Network error. Please check your connection and try again.' });
      return false;
    }

    // If no session yet (e.g. Supabase email confirmation enabled), sign in now
    const { session, _otpPassword } = get();
    if (!session && _otpPassword) {
      const pw = _otpPassword;
      set({ _otpPassword: '' });
      try {
        const { data: sessionData, error: signInErr } = await supabase.auth.signInWithPassword({
          email,
          password: pw,
        });
        if (!signInErr && sessionData?.session) {
          set({ user: sessionData.user, session: sessionData.session });
        }
      } catch (e) {
        // sign-in failed, user can still log in manually
      }
    }

    await get().refreshProfile();
    set({
      showWelcome: true,
      welcomeType: 'first',
      otpSent: false,
      otpAttempts: 4,
      otpAttemptsExhausted: false,
    });
    return true;
  },

  // --- Resend OTP ---
  resendOtp: async () => {
    const { otpEmail } = get();
    if (!otpEmail) return false;

    const res = await fetch('/api/resend-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: otpEmail }),
    });

    if (res.ok) {
      set({ otpError: '', otpAttempts: 4, otpAttemptsExhausted: false });
    }
    return res.ok;
  },

  // --- Login ---
  login: async ({ email, password }) => {
    set({ otpError: '' });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.message === 'Invalid login credentials') {
        set({ loginError: 'Invalid email or password.' });
      } else {
        set({ loginError: error.message });
      }
      return false;
    }

    if (data.user) {
      set({ user: data.user, session: data.session, otpEmail: email, loginError: '' });
      const { data: profile } = await supabase
        .from('profiles')
        .select('email_verified, banned')
        .eq('id', data.user.id)
        .maybeSingle();

      if (!profile) {
        await supabase.auth.signOut();
        set({ loginError: 'Your account has been deleted.', user: null, session: null });
        return false;
      }
      if (profile.banned) {
        await supabase.auth.signOut();
        set({ loginError: 'Your account has been suspended.', user: null, session: null });
        return false;
      }

      if (!profile.email_verified) {
        const res = await fetch('/api/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          set({ loginError: err.error || 'Failed to send verification email.' });
          return false;
        }
        set({ otpAttempts: 4, otpAttemptsExhausted: false });
      } else if (profile && profile.email_verified) {
        const { data: fullProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();
        if (fullProfile) {
          set({ profile: fullProfile, showWelcome: true, welcomeType: 'back' });
        }
      }
    }
    return true;
  },

  // --- Logout ---
  logout: async () => {
    get().stopSessionValidation();
    await supabase.auth.signOut();
    set({
      user: null, profile: null, session: null,
      authStep: 'unauthenticated', otpSent: false, otpError: '', loginError: '',
      otpEmail: '', registerName: { first: '', last: '' }, showWelcome: false,
      otpAttempts: 4, otpAttemptsExhausted: false, _otpPassword: '',
      forgotStep: 'email', forgotEmail: '', forgotError: '', forgotAttempts: 4,
    });
    const { useChatStore } = await import('../store/chatStore');
    const { useSettingsStore } = await import('../store/settingsStore');
    useChatStore.getState().clearUserData();
    useSettingsStore.setState({ loaded: false });
  },

  // --- Update profile ---
  updateProfile: async ({ first_name, last_name }) => {
    const { user } = get();
    if (!user) return false;
    const { error } = await supabase
      .from('profiles')
      .update({ first_name, last_name })
      .eq('id', user.id);
    if (error) return false;
    set((s) => ({
      profile: s.profile ? { ...s.profile, first_name, last_name } : null,
    }));
    return true;
  },

  // --- Dismiss welcome ---
  dismissWelcome: () => set({ showWelcome: false }),

  // --- Forgot Password: Send OTP ---
  sendForgotOtp: async (email) => {
    set({ forgotError: '', forgotAttempts: 4 });
    const res = await fetch('/api/forgot-password/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      set({ forgotError: err.error || 'No account found with this email.' });
      return false;
    }
    set({ forgotStep: 'otp', forgotEmail: email });
    return true;
  },

  // --- Forgot Password: Verify OTP ---
  verifyForgotOtp: async (code) => {
    const { forgotEmail } = get();
    set({ forgotError: '' });
    const res = await fetch('/api/forgot-password/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: forgotEmail, code }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const attempts = get().forgotAttempts - 1;
      set({
        forgotError: err.error || 'Invalid or expired OTP.',
        forgotAttempts: attempts,
      });
      if (attempts <= 0) {
        set({ forgotStep: 'email', forgotError: 'Too many attempts. Please request a new OTP.' });
      }
      return false;
    }
    set({ forgotStep: 'reset', forgotError: '' });
    return true;
  },

  // --- Forgot Password: Reset password ---
  forgotResetPassword: async (password) => {
    set({ forgotError: '' });
    const res = await fetch('/api/forgot-password/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: get().forgotEmail, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      set({ forgotError: err.error || 'Failed to reset password.' });
      return false;
    }
    set({ forgotStep: 'success' });
    return true;
  },

  // --- Forgot Password: Reset state ---
  resetForgotFlow: () => set({
    forgotStep: 'email',
    forgotEmail: '',
    forgotError: '',
    forgotAttempts: 4,
  }),
}));

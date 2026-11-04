import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { loadAllUserData } from '../lib/dataService';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

async function postJson(url, body) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: 'Cannot reach the server. Please check your connection and try again.' },
    };
  }
}

async function requestOtp(email, endpoint = '/api/send-otp') {
  const result = await postJson(endpoint, { email });
  if (result.ok) return { ok: true };
  return {
    ok: false,
    error: result.data?.error || 'Failed to send the verification email. Please try again.',
  };
}

// Prevent React StrictMode from initializing Supabase twice (double
// subscriptions and duplicate data loads).
let initPromise = null;
let authSubscription = null;

export const useAuthStore = create((set, get) => ({
  // --- Core state ---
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
  // Kept in memory only so we can sign in after OTP verification when
  // Supabase's "Confirm email" setting is enabled.
  _otpPassword: '',

  // --- Forgot password state ---
  forgotStep: 'email',
  forgotEmail: '',
  forgotError: '',
  forgotAttempts: 4,
  forgotToken: '',

  // ==========================================================================
  // Initialize
  // ==========================================================================
  init: async () => {
    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (session) {
          set({ session, user: session.user });
          await get().refreshProfile();
        } else {
          set({ authLoading: false, authStep: 'unauthenticated' });
        }
      } catch (error) {
        console.error('Auth initialization failed:', error);
        set({ authLoading: false, authStep: 'unauthenticated' });
      }

      if (!authSubscription) {
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          const currentStep = get().authStep;

          if (session) {
            set({ session, user: session.user });
          } else {
            set({ session: null, user: null });
          }

          if (event === 'SIGNED_IN' && session) {
            const profile = get().profile;
            if (!profile || profile.id !== session.user.id) {
              get().refreshProfile();
            }
          }

          if (event === 'USER_UPDATED' && session) {
            get().refreshProfile();
          }

          if ((event === 'SIGNED_OUT' || !session) && currentStep !== 'verify-otp') {
            get().stopSessionValidation();
            set({
              profile: null,
              authStep: 'unauthenticated',
              authLoading: false,
              otpEmail: '',
              otpSent: false,
              otpError: '',
              _otpPassword: '',
            });
          }
        });
        authSubscription = data.subscription;
      }
    })();

    return initPromise;
  },

  // ==========================================================================
  // Load the signed-in user's profile and all app data
  // ==========================================================================
  refreshProfile: async (retries = 4) => {
    const { user } = get();
    if (!user) {
      set({ authLoading: false });
      return null;
    }

    let profile = null;
    let lastError = null;

    for (let attempt = 0; attempt < retries; attempt += 1) {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (data) {
        profile = data;
        break;
      }
      lastError = error;
      if (attempt < retries - 1) await sleep(700);
    }

    if (!profile) {
      if (lastError) console.error('Failed to load profile:', lastError.message);
      // A missing profile means the auth trigger did not run. Signing out is
      // safer than leaving the UI in a half-authenticated state.
      try { await supabase.auth.signOut(); } catch { /* ignore */ }
      set({
        user: null,
        session: null,
        profile: null,
        authStep: 'unauthenticated',
        authLoading: false,
        loginError: 'We could not load your account profile. Please sign in again or contact support.',
      });
      return null;
    }

    const isVerified = Boolean(profile.email_verified);

    set({
      profile,
      authStep: isVerified ? 'authenticated' : 'verify-otp',
      otpEmail: profile.email || user.email || '',
      authLoading: false,
      loginError: '',
    });

    if (isVerified) {
      get().startSessionValidation();
      await get().loadUserData();
    } else {
      get().stopSessionValidation();
    }

    return profile;
  },

  // Load chats, providers, keys and settings into their stores.
  loadUserData: async () => {
    const { user } = get();
    if (!user) return;

    try {
      const data = await loadAllUserData(user.id);
      const { useSettingsStore } = await import('./settingsStore');
      const { useChatStore } = await import('./chatStore');

      if (data.settings) {
        const restSettings = { ...data.settings };
        delete restSettings.enabledModels;
        delete restSettings.currentModel;
        delete restSettings.currentProvider;
        delete restSettings.messageWidth;
        useSettingsStore.setState({
          ...useSettingsStore.getState(),
          ...restSettings,
          loaded: true,
        });
      } else {
        useSettingsStore.setState({ loaded: true });
      }

      const currentProviders = useChatStore.getState().providers;
      const mergedProviders = [...currentProviders];
      for (const provider of data.providers) {
        const index = mergedProviders.findIndex((item) => item.id === provider.id);
        if (index >= 0) mergedProviders[index] = provider;
        else mergedProviders.push(provider);
      }

      const { modelsByProvider: existingModels } = useChatStore.getState();
      const mergedModels = { ...existingModels };
      for (const provider of data.providers) {
        if (provider.models && provider.models.length > 0) {
          mergedModels[provider.id] = provider.models;
        } else if (!mergedModels[provider.id]) {
          mergedModels[provider.id] = [];
        }
      }

      const previous = useChatStore.getState();
      useChatStore.setState({
        chats: data.chats,
        providers: mergedProviders,
        apiKeys: data.apiKeys,
        modelsByProvider: mergedModels,
        enabledModels:
          Object.keys(data.enabledModels).length > 0
            ? data.enabledModels
            : data.settings?.enabledModels || {},
        currentModel: previous.currentModel ?? data.currentModel,
        currentProvider: previous.currentProvider ?? data.currentProvider,
      });
    } catch (error) {
      console.error('Failed to load user data:', error);
    }
  },

  // ==========================================================================
  // Session validation (bans / deleted accounts)
  // ==========================================================================
  _validationTimer: null,

  validateUserSession: async () => {
    const { user, authStep } = get();
    if (!user || authStep !== 'authenticated') return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        get().logout();
        return;
      }

      const res = await fetch('/api/check-user-status', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) return;

      const data = await res.json();
      if (!data.valid) get().logout();
    } catch {
      // Never sign someone out because of a transient network failure.
    }
  },

  startSessionValidation: () => {
    if (get()._validationTimer) clearInterval(get()._validationTimer);
    const timer = setInterval(() => get().validateUserSession(), 60_000);
    set({ _validationTimer: timer });
  },

  stopSessionValidation: () => {
    if (get()._validationTimer) {
      clearInterval(get()._validationTimer);
      set({ _validationTimer: null });
    }
  },

  checkUserStatus: async () => {
    const { user } = get();
    if (!user) return { valid: false };

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return { valid: false };

      const res = await fetch('/api/check-user-status', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) return { valid: true };
      return await res.json();
    } catch {
      return { valid: true };
    }
  },

  // ==========================================================================
  // Register
  // ==========================================================================
  register: async ({ first_name, last_name, email, password }) => {
    const normalizedEmail = normalizeEmail(email);
    set({ otpError: '', loginError: '', otpSent: false });

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { first_name, last_name } },
    });

    if (error) {
      const message = /already|exists|registered/i.test(error.message)
        ? 'An account with this email already exists. Try signing in instead.'
        : error.message;
      set({ otpError: message });
      return false;
    }

    if (!data.user) {
      set({ otpError: 'Registration failed. Please try again.' });
      return false;
    }

    // With email enumeration protection enabled, Supabase returns a user with
    // an empty identities array when the email is already registered.
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      set({ otpError: 'An account with this email already exists. Try signing in instead.' });
      return false;
    }

    set({
      user: data.user,
      session: data.session ?? null,
      otpEmail: normalizedEmail,
      _otpPassword: data.session ? '' : password,
      registerName: { first: first_name, last: last_name },
    });

    const sent = await requestOtp(normalizedEmail, '/api/send-otp');
    if (!sent.ok) {
      set({ otpError: sent.error });
      return false;
    }

    set({
      otpSent: true,
      authStep: 'verify-otp',
      otpAttempts: 4,
      otpAttemptsExhausted: false,
    });
    return true;
  },

  // ==========================================================================
  // Verify OTP
  // ==========================================================================
  verifyOtp: async ({ email, code }) => {
    const normalizedEmail = normalizeEmail(email);
    set({ otpError: '' });

    const result = await postJson('/api/verify-otp', { email: normalizedEmail, code });
    if (!result.ok) {
      const attempts = get().otpAttempts - 1;
      const message = result.data?.error || 'Invalid or expired code.';
      set({
        otpError: message,
        // Keep the sign-in form in sync if verification pushes us back there.
        loginError: message,
        otpAttempts: attempts,
        otpAttemptsExhausted: attempts <= 0,
      });
      return false;
    }

    // If signUp returned a session we are already signed in. Otherwise use
    // the password kept in memory during registration. Supabase's admin
    // confirmation can take a moment, so retry briefly.
    let { session } = get();

    if (!session) {
      const password = get()._otpPassword;
      if (password) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password,
          });
          if (!error && data.session) {
            session = data.session;
            set({ user: data.user, session: data.session });
            break;
          }
          if (attempt < 2) await sleep(800);
        }
      }
    }

    set({
      _otpPassword: '',
      otpSent: false,
      otpError: '',
      loginError: '',
      otpAttempts: 4,
      otpAttemptsExhausted: false,
    });

    if (!session) {
      set({
        authStep: 'unauthenticated',
        authLoading: false,
        otpEmail: '',
        otpError: '',
        loginError: 'Your email is verified. Please sign in with your password.',
      });
      return false;
    }

    const profile = await get().refreshProfile();
    if (profile?.email_verified) {
      set({ showWelcome: true, welcomeType: 'first' });
      return true;
    }

    return false;
  },

  // ==========================================================================
  // Resend OTP
  // ==========================================================================
  resendOtp: async () => {
    const email = normalizeEmail(get().otpEmail || get().profile?.email || get().user?.email || '');
    if (!email) return false;

    const result = await postJson('/api/resend-otp', { email });
    if (!result.ok) {
      set({ otpError: result.data?.error || 'Failed to resend the code.' });
      return false;
    }

    set({ otpError: '', otpAttempts: 4, otpAttemptsExhausted: false });
    return true;
  },

  // ==========================================================================
  // Login
  // ==========================================================================
  login: async ({ email, password }) => {
    const normalizedEmail = normalizeEmail(email);
    set({ loginError: '', otpError: '' });

    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (error) {
      const unconfirmed =
        error.code === 'email_not_confirmed' ||
        /email not confirmed/i.test(error.message || '');

      if (unconfirmed) {
        const sent = await requestOtp(normalizedEmail, '/api/send-otp');
        if (!sent.ok) {
          set({ loginError: sent.error });
          return false;
        }
        set({
          otpEmail: normalizedEmail,
          _otpPassword: password,
          otpSent: true,
          authStep: 'verify-otp',
          authLoading: false,
          otpAttempts: 4,
          otpAttemptsExhausted: false,
        });
        return true;
      }

      set({
        loginError:
          error.message === 'Invalid login credentials'
            ? 'Invalid email or password.'
            : error.message,
      });
      return false;
    }

    if (!data.user) {
      set({ loginError: 'Sign in failed. Please try again.' });
      return false;
    }

    set({ user: data.user, session: data.session, otpEmail: normalizedEmail });

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      try { await supabase.auth.signOut(); } catch { /* ignore */ }
      set({
        user: null,
        session: null,
        loginError: 'Your account profile could not be found. Please contact support.',
      });
      return false;
    }

    if (profile.banned) {
      try { await supabase.auth.signOut(); } catch { /* ignore */ }
      set({
        user: null,
        session: null,
        loginError: 'Your account has been suspended.',
      });
      return false;
    }

    if (!profile.email_verified) {
      const sent = await requestOtp(normalizedEmail, '/api/send-otp');
      if (!sent.ok) {
        set({ loginError: sent.error });
        return false;
      }
      set({
        profile,
        otpEmail: normalizedEmail,
        _otpPassword: password,
        otpSent: true,
        authStep: 'verify-otp',
        authLoading: false,
        otpAttempts: 4,
        otpAttemptsExhausted: false,
      });
      return true;
    }

    set({
      profile,
      authStep: 'authenticated',
      authLoading: false,
      showWelcome: true,
      welcomeType: 'back',
    });
    get().startSessionValidation();
    await get().loadUserData();
    return true;
  },

  // ==========================================================================
  // Logout
  // ==========================================================================
  logout: async () => {
    get().stopSessionValidation();
    try { await supabase.auth.signOut(); } catch { /* ignore */ }

    set({
      user: null,
      profile: null,
      session: null,
      authStep: 'unauthenticated',
      authLoading: false,
      otpSent: false,
      otpError: '',
      loginError: '',
      otpEmail: '',
      registerName: { first: '', last: '' },
      showWelcome: false,
      otpAttempts: 4,
      otpAttemptsExhausted: false,
      _otpPassword: '',
      forgotStep: 'email',
      forgotEmail: '',
      forgotError: '',
      forgotAttempts: 4,
      forgotToken: '',
    });

    const { useChatStore } = await import('./chatStore');
    const { useSettingsStore } = await import('./settingsStore');
    useChatStore.getState().clearUserData();
    useSettingsStore.setState({ loaded: false });
  },

  // ==========================================================================
  // Profile
  // ==========================================================================
  updateProfile: async ({ first_name, last_name }) => {
    const { user } = get();
    if (!user) return false;

    const { error } = await supabase
      .from('profiles')
      .update({ first_name, last_name })
      .eq('id', user.id);

    if (error) return false;

    set((state) => ({
      profile: state.profile ? { ...state.profile, first_name, last_name } : null,
    }));
    return true;
  },

  dismissWelcome: () => set({ showWelcome: false }),

  // ==========================================================================
  // Forgot password
  // ==========================================================================
  sendForgotOtp: async (email) => {
    const normalizedEmail = normalizeEmail(email);
    set({ forgotError: '', forgotAttempts: 4, forgotToken: '' });

    const result = await postJson('/api/forgot-password/send-otp', { email: normalizedEmail });
    if (!result.ok) {
      set({ forgotError: result.data?.error || 'No account was found with this email.' });
      return false;
    }

    set({ forgotStep: 'otp', forgotEmail: normalizedEmail });
    return true;
  },

  verifyForgotOtp: async (code) => {
    const { forgotEmail } = get();
    set({ forgotError: '' });

    const result = await postJson('/api/forgot-password/verify-otp', {
      email: forgotEmail,
      code,
    });

    if (!result.ok) {
      const attempts = get().forgotAttempts - 1;
      set({
        forgotError: result.data?.error || 'Invalid or expired code.',
        forgotAttempts: attempts,
      });
      if (attempts <= 0) {
        set({ forgotStep: 'email', forgotError: 'Too many attempts. Please request a new code.' });
      }
      return false;
    }

    if (!result.data?.resetToken) {
      set({ forgotError: 'Verification failed. Please request a new code.' });
      return false;
    }

    set({
      forgotStep: 'reset',
      forgotError: '',
      forgotToken: result.data.resetToken,
    });
    return true;
  },

  forgotResetPassword: async (password) => {
    const { forgotEmail, forgotToken } = get();
    set({ forgotError: '' });

    const result = await postJson('/api/forgot-password/reset', {
      email: forgotEmail,
      password,
      resetToken: forgotToken,
    });

    if (!result.ok) {
      const message = result.data?.error || 'Failed to reset your password.';
      set({ forgotError: message });
      if (/expired|invalid/i.test(message)) {
        set({ forgotStep: 'email', forgotToken: '', forgotError: 'Your reset session expired. Please request a new code.' });
      }
      return false;
    }

    set({ forgotStep: 'success', forgotToken: '' });
    return true;
  },

  resetForgotFlow: () => set({
    forgotStep: 'email',
    forgotEmail: '',
    forgotError: '',
    forgotAttempts: 4,
    forgotToken: '',
  }),
}));

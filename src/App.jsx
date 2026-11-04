import { useEffect, useState, useCallback, useRef } from 'react';
import { BrowserRouter, Routes, Route, useParams, useNavigate, useLocation } from 'react-router-dom';
import { useSettingsStore } from './store/settingsStore';
import { useChatStore } from './store/chatStore';
import { useUiStore } from './store/uiStore';
import { useAuthStore } from './store/authStore';

import Sidebar from './components/Sidebar';

import MessageFeed from './components/MessageFeed';
import InputArea from './components/InputArea';
import HomeView from './components/HomeView';
import CommandPalette from './components/CommandPalette';
import AuthPage from './components/AuthPage';
import ForgotPasswordModal from './components/ForgotPasswordModal';
import WelcomeModal from './components/WelcomeModal';
import SettingsPage from './components/SettingsPage';
import SharedChatView from './components/SharedChatView';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<AppShell />} />
      </Routes>
    </BrowserRouter>
  );
}

function AppShell() {
  const loadSettings = useSettingsStore((s) => s.load);
  const loadInitial = useChatStore((s) => s.loadInitial);
  const authLoading = useAuthStore((s) => s.authLoading);
  const authStep = useAuthStore((s) => s.authStep);
  const init = useAuthStore((s) => s.init);

  const toggleCommandPalette = useUiStore((s) => s.toggleCommandPalette);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const openMobileSidebar = useUiStore((s) => s.openMobileSidebar);
  const closeMobileSidebar = useUiStore((s) => s.closeMobileSidebar);
  const fetchModelsForAllProviders = useChatStore((s) => s.fetchModelsForAllProviders);
  const newChat = useChatStore((s) => s.newChat);
  const location = useLocation();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const modelsDirtyRef = useRef(false);

  const pathname = location.pathname;
  const isSettings = pathname.startsWith('/settings/');
  const isAuth = pathname.startsWith('/auth/');

  useEffect(() => {
    init().then(() => {
      loadSettings();
      loadInitial().then(() => {
        setReady(true);
        fetchModelsForAllProviders();
      });
    });
  }, [init]);

  // Close auth modal when auth succeeds
  useEffect(() => {
    if (isAuth && authStep === 'authenticated') {
      const bg = location.state?.bg;
      if (bg) navigate(bg, { replace: true });
      else navigate('/', { replace: true });
    }
  }, [isAuth, authStep, navigate, location]);

  // Clear chat state on home routes to prevent stale message leakage
  useEffect(() => {
    if (!ready) return;
    if (pathname === '/' || pathname === '/new') {
      newChat();
    }
  }, [pathname, ready, newChat]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e) => {
      if (e.ctrlKey && e.key === 'k') { e.preventDefault(); toggleCommandPalette(); }
      if (e.ctrlKey && e.key === '/') { e.preventDefault(); toggleSidebar(); }
      if (e.ctrlKey && e.key === ',') {
        e.preventDefault();
        navigate('/settings/general', { state: { bg: window.location.pathname } });
      }
      if (e.key === 'Escape') {
        useUiStore.getState().closeMobileSidebar();
        useUiStore.getState().closeAll();
        if (isSettings || isAuth) {
          if (isAuth) useAuthStore.getState().resetForgotFlow();
          navigate(-1);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [navigate, isSettings, isAuth]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  // Close modals
  const closeSettings = () => {
    if (modelsDirtyRef.current) {
      if (!window.confirm('You have unsaved changes in Model Manager. Discard changes?')) return;
      modelsDirtyRef.current = false;
    }
    const bg = location.state?.bg;
    if (bg) navigate(bg, { replace: true });
    else navigate('/', { replace: true });
  };
  const closeAuth = () => {
    useAuthStore.getState().resetForgotFlow();
    const bg = location.state?.bg;
    if (bg) navigate(bg, { replace: true });
    else navigate('/', { replace: true });
  };

  if (!ready || authLoading) {
    return (
      <div className="h-full flex items-center justify-center bg-bg-primary">
        <div className="flex flex-col items-center gap-4">
          <span className="w-8 h-8 border-[3px] border-accent/20 border-t-accent rounded-full animate-spin" />
          <span className="text-sm text-text-tertiary">Loading CodeMind...</span>
        </div>
      </div>
    );
  }

  // Extract tab for settings/auth modals
  const settingsTab = isSettings ? pathname.split('/settings/')[1] || 'general' : null;
  const authTab = isAuth ? pathname.split('/auth/')[1] || 'login' : null;

  return (
    <div
      className="h-full flex bg-bg-primary overflow-hidden"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Hamburger menu for mobile - only on home routes and only when sidebar is closed */}
      {!mobileSidebarOpen && (pathname === '/' || pathname === '/new') && (
        <button
          onClick={openMobileSidebar}
          className="md:hidden fixed top-3 left-3 z-50 p-2 rounded-xl bg-bg-secondary/90 backdrop-blur-sm border border-border shadow-lg text-text-secondary hover:text-text-primary transition-colors"
          aria-label="Open sidebar"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      )}

      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={closeMobileSidebar} />
          <div className="relative w-[260px] h-full animate-slide-in-left">
            <Sidebar onMobileClose={closeMobileSidebar} />
          </div>
        </div>
      )}

      <div className="max-md:hidden">
        <Sidebar />
      </div>
      <div className="flex-1 flex flex-col min-w-0 relative">
        <Routes>
          <Route index element={<HomeView />} />
          <Route path="new" element={<HomeView />} />
          <Route path="chat/:id" element={<ChatPage />} />
          <Route path="share/:slug" element={<SharedChatView />} />
          <Route path="settings/:tab" element={<HomeView />} />
          <Route path="auth/:tab" element={<HomeView />} />
        </Routes>
      </div>

      <CommandPalette />
      <WelcomeModal />

      {/* Settings modal overlay */}
      {isSettings && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center" onClick={closeSettings}>
          <div className="absolute inset-0 bg-black/60 max-md:hidden" />
          <div
            className="relative w-full h-full md:w-[90vw] md:h-[85vh] md:max-w-6xl bg-bg-secondary md:border md:border-border md:rounded-2xl md:shadow-2xl flex animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <SettingsPage tab={settingsTab} onClose={closeSettings} onDirtyChange={(d) => { modelsDirtyRef.current = d; }} />
            <button
              onClick={closeSettings}
              className="max-md:hidden absolute -top-3 -right-3 z-10 p-2 rounded-xl bg-bg-secondary border border-border shadow-lg hover:bg-bg-secondary text-text-secondary hover:text-text-primary transition-colors"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Auth modal overlay */}
      {isAuth && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center" onClick={closeAuth}>
          <div className="absolute inset-0 bg-black/60 max-md:hidden" />
          <div
            className="relative bg-bg-primary md:rounded-2xl overflow-hidden shadow-2xl w-full h-full md:w-[900px] md:h-[600px]"
            onClick={(e) => e.stopPropagation()}
          >
            {authTab === 'forgot-password' ? (
              <ForgotPasswordModal />
            ) : (
              <AuthPage initialTab={authTab} />
            )}
            <button
              onClick={closeAuth}
              className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-bg-secondary/80 hover:bg-bg-secondary text-text-secondary hover:text-text-primary transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ChatPage() {
  const { id } = useParams();
  const selectChat = useChatStore((s) => s.selectChat);
  const currentChatId = useChatStore((s) => s.currentChatId);

  useEffect(() => {
    if (id && id !== currentChatId) selectChat(id);
  }, [id, selectChat, currentChatId]);

  return (
    <>
      <MessageFeed />
      <InputArea />
    </>
  );
}

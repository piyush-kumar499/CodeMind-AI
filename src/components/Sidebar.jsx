import { useState, useRef, useEffect, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUiStore } from '../store/uiStore';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';
import { groupByDate, truncate } from '../lib/utils';
import ProfilePopover from './ProfilePopover';

function SidebarInner({ onMobileClose }) {
  const navigate = useNavigate();
  const sidebarMode = useUiStore((s) => s.sidebarMode);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const signalNewChat = useUiStore((s) => s.signalNewChat);
  const profile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const authStep = useAuthStore((s) => s.authStep);
  const chats = useChatStore((s) => s.chats);
  const currentChatId = useChatStore((s) => s.currentChatId);
  const selectChat = useChatStore((s) => s.selectChat);
  const newChat = useChatStore((s) => s.newChat);
  const removeChat = useChatStore((s) => s.removeChat);
  const renameChat = useChatStore((s) => s.renameChat);
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [deleteChatId, setDeleteChatId] = useState(null);
  const profileBtnRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (renaming && inputRef.current) inputRef.current.focus();
  }, [renaming]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (searchOpen && searchInputRef.current) searchInputRef.current.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) setSearchQuery('');
  }, [searchOpen]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    if (profileOpen) {
      window.addEventListener('keydown', handleKey);
      return () => window.removeEventListener('keydown', handleKey);
    }
  }, [profileOpen]);

  const filteredChats = searchQuery
    ? chats.filter((c) => (c.title || '').toLowerCase().includes(searchQuery.toLowerCase()))
    : chats;
  const groups = groupByDate(filteredChats);

  const handleRename = async (id) => {
    if (renameValue.trim()) await renameChat(id, renameValue.trim());
    setRenaming(null);
  };

  const isMini = sidebarMode === 'mini' && !onMobileClose;

  // ----- Mini Sidebar (~52px, icons only) -----
  const miniSidebar = (
    <div className="w-[52px] min-w-[52px] h-full flex flex-col items-center bg-bg-secondary border-r border-border py-2 gap-1">
      {/* Logo + expand */}
      <button
        onClick={toggleSidebar}
        className="p-2 rounded-lg hover:bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors"
        title="Expand sidebar (Ctrl+/)"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3H5a2 2 0 00-2 2v14a2 2 0 002 2h4m0-18h10a2 2 0 012 2v14a2 2 0 01-2 2H9m0-18v18" /></svg>
      </button>

      <div className="w-6 h-px bg-border my-2" />

      {/* New Chat */}
      <button
        onClick={() => { newChat(); signalNewChat(); navigate('/new'); onMobileClose?.(); }}
        className="p-2 rounded-lg bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
        title="New Chat (Ctrl+N)"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
      </button>

        {/* Search */}
        <button
          onClick={() => setSearchOpen(true)}
          className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors"
          title="Search chats (Ctrl+F)"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
        </button>
        <div className="w-6 h-px bg-border my-2" />

          <div className="flex-1" />

        {/* Settings */}
      <button
        onClick={() => { navigate('/settings/general', { state: { bg: window.location.pathname } }); onMobileClose?.(); }}
        className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors"
        title="Settings"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        </svg>
      </button>

      {/* Profile / Login */}
      <div className="relative">
        <>
          <button
            ref={profileBtnRef}
            onClick={() => setProfileOpen(!profileOpen)}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors"
            title="Profile"
          >
            {authStep === 'unauthenticated' ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            ) : (
              <div className="w-7 h-7 rounded-full bg-accent/10 flex items-center justify-center text-xs font-semibold text-accent">
                {(profile?.first_name?.[0] || user?.email?.[0] || '?').toUpperCase()}
              </div>
            )}
          </button>
          {profileOpen && <ProfilePopover onClose={() => setProfileOpen(false)} />}
        </>
      </div>
    </div>
  );

  // ----- Full Sidebar (260px) -----
  const fullSidebar = (
    <div className="w-[260px] min-w-[260px] h-full flex flex-col bg-bg-secondary border-r border-border">
      {/* Top section */}
      <div className="p-3 border-b border-border space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🧠</span>
            <span className="font-semibold text-base tracking-tight">CodeMind</span>
          </div>
          <button onClick={toggleSidebar} className="max-md:hidden p-1.5 rounded-lg hover:bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3H5a2 2 0 00-2 2v14a2 2 0 002 2h4m0-18h10a2 2 0 012 2v14a2 2 0 01-2 2H9m0-18v18" /></svg>
          </button>
          {onMobileClose && (
            <button onClick={onMobileClose} className="md:hidden p-1.5 rounded-lg hover:bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          )}
        </div>
        <button
          onClick={() => { newChat(); signalNewChat(); navigate('/new'); onMobileClose?.(); }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-accent hover:bg-accent/90 text-white text-sm font-medium transition-all hover:shadow-lg hover:shadow-accent/20"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          New Chat
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pt-3 pb-1">
        <div className="relative">
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            className="w-full bg-bg-primary border border-border rounded-xl text-sm text-text-primary placeholder-text-tertiary px-3 py-2 pl-9 outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
          />
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          )}
        </div>
      </div>

      {/* Chat history */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {groups.map((group) => (
          <div key={group.label}>
            <div className="px-2 py-1.5 text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((chat) => (
                <div
                  key={chat.id}
                  onClick={() => { navigate('/chat/' + chat.id); onMobileClose?.(); }}
                  className={`group relative flex items-center px-3 py-2 rounded-lg cursor-pointer text-sm transition-all ${
                    currentChatId === chat.id
                      ? 'bg-accent/10 text-text-primary border border-accent/20'
                      : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary border border-transparent'
                  }`}
                >
                  {chat.pinned && <span className="mr-2 text-[11px]">📌</span>}
                  {renaming === chat.id ? (
                    <input
                      ref={inputRef}
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => handleRename(chat.id)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleRename(chat.id); if (e.key === 'Escape') setRenaming(null); }}
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 bg-bg-tertiary text-text-primary text-sm rounded px-1.5 py-0.5 outline-none border border-accent/50"
                    />
                  ) : (
                    <span className="flex-1 truncate text-sm leading-5">{truncate(chat.title)}</span>
                  )}
                  <div className="flex md:hidden group-hover:flex items-center gap-0.5 ml-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); setRenaming(chat.id); setRenameValue(chat.title); }}
                      className="p-1 rounded hover:bg-bg-primary text-text-tertiary hover:text-text-secondary transition-colors"
                      title="Rename"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setDeleteChatId(chat.id); }}
                      className="p-1 rounded hover:bg-bg-primary text-text-tertiary hover:text-accent-danger transition-colors"
                      title="Delete"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {chats.length === 0 && (
          <div className="px-4 py-8 text-center text-text-tertiary text-sm">
            No conversations yet
          </div>
        )}
      </div>

      {/* Settings */}
      <div className="border-t border-border">
        <button
          onClick={() => { navigate('/settings/general', { state: { bg: window.location.pathname } }); onMobileClose?.(); }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-bg-tertiary transition-colors"
        >
          <svg className="w-5 h-5 text-text-secondary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          </svg>
          <span className="text-sm font-medium text-text-secondary">Settings</span>
        </button>
      </div>

      {/* Profile / Login */}
      <div className="relative border-t border-border">
        {authStep === 'unauthenticated' ? (
          <div className="flex gap-1.5 p-2">
            <button
              onClick={() => { navigate('/auth/login', { state: { bg: window.location.pathname } }); onMobileClose?.(); }}
              className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-medium text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              Login
            </button>
            <button
              onClick={() => { navigate('/auth/register', { state: { bg: window.location.pathname } }); onMobileClose?.(); }}
              className="flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-medium text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
              </svg>
              Sign Up
            </button>
          </div>
        ) : (
          <>
            <button
              ref={profileBtnRef}
              onClick={() => setProfileOpen(!profileOpen)}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-bg-tertiary transition-colors"
            >
              <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center text-sm font-semibold text-accent shrink-0 shadow-sm shadow-accent/20">
                {(profile?.first_name?.[0] || user?.email?.[0] || '?').toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 text-left">
                <p className="text-sm font-medium text-text-primary truncate">
                  {profile?.first_name || profile?.last_name
                    ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
                    : 'User'}
                </p>
                <p className="text-xs text-text-tertiary truncate">{user?.email || profile?.email || ''}</p>
              </div>
              <svg className="w-4 h-4 text-text-tertiary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
            {profileOpen && <ProfilePopover onClose={() => setProfileOpen(false)} />}
          </>
        )}
      </div>
    </div>
  );

  // ----- Search Modal -----
  const searchModal = searchOpen && (
    <div className="fixed inset-0 z-[200] flex items-center justify-center" onClick={() => setSearchOpen(false)}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative w-[480px] max-w-[90vw] max-h-[75vh] bg-bg-secondary border border-border/80 rounded-2xl shadow-2xl shadow-black/25 flex flex-col animate-fade-in-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-border">
          <div className="relative">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setSearchOpen(false); }}
              placeholder="Search chats..."
              className="w-full bg-bg-primary border border-border rounded-xl text-sm text-text-primary placeholder-text-tertiary px-4 py-2.5 pl-11 outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
              autoFocus
            />
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            )}
          </div>
          {!searchQuery && (
            <div className="flex items-center gap-2 mt-3 px-1">
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-text-tertiary bg-bg-tertiary rounded-md border border-border">Esc</kbd>
              <span className="text-[10px] text-text-tertiary">to close</span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-0">
          {filteredChats.length === 0 && (
            <div className="px-4 py-12 text-center text-sm text-text-tertiary border-2 border-dashed border-border/50 mx-2 my-2 rounded-xl">
              {searchQuery ? 'No chats match your search.' : 'No conversations yet.'}
            </div>
          )}
          {(() => {
            const searchGroups = groupByDate(filteredChats);
            return searchGroups.map((group) => (
              <div key={group.label}>
                <div className="px-3 py-1.5 text-[10px] font-bold text-text-tertiary uppercase tracking-[0.1em]">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((chat) => (
                    <div
                      key={chat.id}
                      onClick={() => { navigate('/chat/' + chat.id); setSearchOpen(false); onMobileClose?.(); }}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl cursor-pointer text-sm transition-all ${
                        currentChatId === chat.id
                          ? 'bg-accent/10 text-text-primary shadow-sm shadow-accent/5 border border-accent/20'
                          : 'text-text-secondary hover:bg-bg-tertiary/80 hover:text-text-primary border border-transparent hover:border-border/50'
                      }`}
                    >
                      <div className="p-1 rounded-lg bg-bg-tertiary/80 text-text-tertiary shrink-0">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                      </div>
                      <span className="flex-1 truncate">{truncate(chat.title)}</span>
                      {currentChatId === chat.id && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-md bg-accent/10 text-accent border border-accent/20">Active</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ));
          })()}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {isMini ? miniSidebar : fullSidebar}
      {searchModal}
      {/* Delete confirmation modal */}
      {deleteChatId && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/40" onClick={() => setDeleteChatId(null)}>
          <div className="bg-bg-secondary rounded-2xl shadow-2xl p-6 w-80 border border-border" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-text-primary mb-2">Delete chat?</h3>
            <p className="text-xs text-text-secondary mb-5 leading-relaxed">This will permanently delete this chat and its messages. This action cannot be undone.</p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setDeleteChatId(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-text-secondary hover:bg-bg-tertiary transition-colors"
              >Cancel</button>
              <button
                onClick={() => { const wasActive = deleteChatId === currentChatId; removeChat(deleteChatId); setDeleteChatId(null); if (wasActive) navigate('/'); }}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-accent-danger text-white hover:opacity-90 transition-opacity"
              >Delete</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const Sidebar = memo(SidebarInner);
export default Sidebar;

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useChatStore } from '../store/chatStore';
import MessageFeed from './MessageFeed';

export default function SharedChatView() {
  const { slug } = useParams();
  const loadSharedChat = useChatStore((s) => s.loadSharedChat);
  const clearSharedChat = useChatStore((s) => s.clearSharedChat);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    loadSharedChat(slug)
      .then(() => setLoading(false))
      .catch((e) => { setError(e.message); setLoading(false); });
    return () => clearSharedChat();
  }, [slug, loadSharedChat, clearSharedChat]);

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3">
        <svg className="w-10 h-10" style={{ color: 'var(--color-text-tertiary)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>{error}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <span className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: 'var(--color-text-tertiary)', borderTopColor: 'var(--color-accent)' }} />
      </div>
    );
  }

  return <MessageFeed />;
}

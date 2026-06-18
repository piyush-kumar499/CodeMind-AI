import { v4 as uuidv4 } from 'uuid';
import { deleteAllUserData } from './dataService';
import { useAuthStore } from '../store/authStore';

export function formatDate(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;
  const day = 86400000;
  if (diff < day && date.getDate() === now.getDate()) return 'Today';
  if (diff < 2 * day) return 'Yesterday';
  if (diff < 7 * day) return 'This Week';
  if (diff < 30 * day) return 'This Month';
  return 'Older';
}

export function groupByDate(entries) {
  const groups = {};
  const order = ['Today', 'Yesterday', 'This Week', 'This Month', 'Older'];
  (entries || []).forEach((e) => {
    const g = formatDate(e.createdAt);
    if (!groups[g]) groups[g] = [];
    groups[g].push(e);
  });
  return order.filter((g) => groups[g]?.length).map((g) => ({ label: g, items: groups[g] }));
}

export function generateId() {
  return uuidv4().slice(0, 8);
}

export function truncate(str, len = 40) {
  if (!str) return 'New Chat';
  return str.length > len ? str.slice(0, len) + '...' : str;
}

export function estimateTokens(text) {
  if (!text) return 0;
  return Math.round(text.length / 4);
}

export async function deleteAllData() {
  const user = useAuthStore.getState().user;
  if (user) {
    try {
      await deleteAllUserData(user.id);
    } catch (e) {
      console.warn('Failed to delete user data:', e);
    }
  }
}

export function getLanguageColor(lang) {
  const colors = {
    javascript: '#f7df1e', js: '#f7df1e', typescript: '#3178c6', ts: '#3178c6',
    python: '#3572a5', py: '#3572a5', php: '#777bb4', css: '#563d7c',
    html: '#e34f26', sql: '#e38c00', bash: '#89e051', shell: '#89e051',
    rust: '#dea584', go: '#00add8', java: '#b07219', c: '#555555',
    cpp: '#f34b7d', ruby: '#701516', json: '#292929', markdown: '#083fa1',
    md: '#083fa1', yaml: '#cb171e', dockerfile: '#384d54',
  };
  return colors[lang?.toLowerCase()] || '#888';
}

export function getFileExtension(lang) {
  const map = {
    javascript: 'js', js: 'js', jsx: 'jsx', typescript: 'ts', ts: 'ts',
    tsx: 'tsx', python: 'py', py: 'py', php: 'php', css: 'css',
    html: 'html', sql: 'sql', bash: 'sh', shell: 'sh', rust: 'rs',
    go: 'go', java: 'java', c: 'c', cpp: 'cpp', ruby: 'rb',
    json: 'json', yaml: 'yml', markdown: 'md', md: 'md',
  };
  return map[lang?.toLowerCase()] || 'txt';
}

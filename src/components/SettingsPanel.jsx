import { useSettingsStore } from '../store/settingsStore';
import { useUiStore } from '../store/uiStore';
import { deleteAllData } from '../lib/utils';
import { useChatStore } from '../store/chatStore';

export default function SettingsPanel() {
  const open = useUiStore((s) => s.settingsOpen);
  const toggleSettings = useUiStore((s) => s.toggleSettings);
  const settings = useSettingsStore();
  const loadInitial = useChatStore((s) => s.loadInitial);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[110] flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={toggleSettings} />
      <div className="relative w-[400px] h-full bg-bg-secondary border-l border-border overflow-y-auto animate-slide-in">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text-primary">Settings</h2>
          <button onClick={toggleSettings} className="p-1 rounded hover:bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="p-4 space-y-6">
          {/* Chat Defaults */}
          <section>
            <h3 className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-3">Chat Defaults</h3>
            <div className="space-y-3">
              <SliderSetting label="Temperature" value={settings.temperature} min={0} max={2} step={0.1} onChange={(v) => settings.update({ temperature: v })} />
              <SliderSetting label="Max Tokens" value={settings.maxTokens} min={50} max={32768} step={1} onChange={(v) => settings.update({ maxTokens: v })} />
              <SliderSetting label="Top-P" value={settings.topP} min={0} max={1} step={0.05} onChange={(v) => settings.update({ topP: v })} />
              <SliderSetting label="Top-K" value={settings.topK} min={1} max={100} step={1} onChange={(v) => settings.update({ topK: v })} />
              <ToggleSetting label="Stream responses" value={settings.stream} onChange={(v) => settings.update({ stream: v })} />
            </div>
          </section>

          {/* Interface */}
          <section>
            <h3 className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-3">Interface</h3>
            <div className="space-y-3">
              <SelectSetting label="Font Size" value={settings.fontSize} options={[{ value: 12, label: '12px' }, { value: 14, label: '14px' }, { value: 16, label: '16px' }]} onChange={(v) => settings.update({ fontSize: v })} />
              <SelectSetting label="Message Width" value={settings.messageWidth} options={[{ value: 680, label: 'Narrow 680' }, { value: 720, label: 'Medium 720' }, { value: 800, label: 'Medium 800' }, { value: 960, label: 'Wide 960' }]} onChange={(v) => settings.update({ messageWidth: v })} />
              <ToggleSetting label="Animate streaming" value={settings.animateStreaming} onChange={(v) => settings.update({ animateStreaming: v })} />
              <ToggleSetting label="Show token count" value={settings.showTokenCount} onChange={(v) => settings.update({ showTokenCount: v })} />
            </div>
          </section>

          {/* Export */}
          <section>
            <h3 className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-3">Export</h3>
            <div className="grid grid-cols-2 gap-2">
              {['Markdown', 'PDF', 'HTML', 'JSON'].map((fmt) => (
                <button key={fmt} className="px-3 py-2 text-xs font-medium rounded-lg border border-border bg-bg-tertiary text-text-secondary hover:text-text-primary hover:bg-bg-tertiary/70 transition-colors">
                  Export as {fmt}
                </button>
              ))}
            </div>
          </section>

          {/* Danger Zone */}
          <section>
            <h3 className="text-xs font-semibold text-accent-danger uppercase tracking-wider mb-3">Danger Zone</h3>
            <button
              onClick={async () => {
                if (confirm('Are you sure you want to delete all data? This cannot be undone.')) {
                  await deleteAllData();
                  await loadInitial();
                  toggleSettings();
                }
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-accent-danger/30 text-accent-danger hover:bg-accent-danger/10 transition-colors"
            >
              Clear all data
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}

function SliderSetting({ label, value, min, max, step, onChange }) {
  const dec = () => onChange(Math.max(min, +(value - step).toFixed(2)));
  const inc = () => onChange(Math.min(max, +(value + step).toFixed(2)));
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs text-text-secondary">{label}</label>
        <div className="flex items-center gap-1">
          <button
            onClick={dec}
            disabled={value <= min}
            className="p-0.5 rounded hover:bg-bg-tertiary text-text-tertiary hover:text-text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" /></svg>
          </button>
          <span className="text-xs text-text-tertiary font-mono tabular-nums min-w-[5ch] text-center">{value}</span>
          <button
            onClick={inc}
            disabled={value >= max}
            className="p-0.5 rounded hover:bg-bg-tertiary text-text-tertiary hover:text-text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1 appearance-none bg-bg-tertiary rounded-full outline-none accent-accent cursor-pointer"
      />
    </div>
  );
}

function ToggleSetting({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <label className="text-xs text-text-secondary">{label}</label>
      <button
        onClick={() => onChange(!value)}
        className={`relative w-8 h-4 rounded-full transition-colors ${value ? 'bg-accent' : 'bg-bg-tertiary'}`}
      >
        <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${value ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );
}

function SelectSetting({ label, value, options, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <label className="text-xs text-text-secondary">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="bg-bg-tertiary border border-border text-text-primary text-xs rounded-lg px-2 py-1 outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

import { useState } from 'react';
import { Bot, Building2, ShieldCheck } from 'lucide-react';
import { AdminApp } from './InternalApp';
import { PublicWidget } from './PublicWidget';

export function App() {
  const [view, setView] = useState<'public' | 'internal'>('public');

  return (
    <main className="app-shell">
      <nav className="topbar">
        <div className="brand">
          <Building2 size={22} />
          <span>Sunaar Bot</span>
        </div>
        <div className="segmented">
          <button className={view === 'public' ? 'active' : ''} onClick={() => setView('public')}>
            <Bot size={16} /> Public
          </button>
          <button className={view === 'internal' ? 'active' : ''} onClick={() => setView('internal')}>
            <ShieldCheck size={16} /> Internal
          </button>
        </div>
      </nav>
      {view === 'public' ? <PublicWidget /> : <AdminApp />}
    </main>
  );
}

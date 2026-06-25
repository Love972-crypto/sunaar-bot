import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BadgePercent,
  CheckCircle2,
  Circle,
  Gem,
  GitBranch,
  MapPin,
  MessageCircle,
  PhoneCall,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Timer,
  X
} from 'lucide-react';
import { api } from '../api';

type Message = { role: 'user' | 'assistant'; content: string };
type BackgroundActivityStep = {
  id: string;
  label: string;
  status: 'completed' | 'active' | 'skipped';
  detail?: string;
};
type BackgroundActivity = {
  mode: 'public' | 'internal';
  route: string;
  answer_source: string;
  confidence: number;
  elapsed_ms: number;
  steps: BackgroundActivityStep[];
};
type BotSettings = {
  brandName?: string;
  quickQuestions?: string[];
  whatsappUrl?: string;
};

const fallbackQuickQuestions = [
  '0% making charges kis par hai?',
  'Chandigarh showroom details',
  'Aaj ka gold rate kya hai?',
  'Daily wear jewellery hai?',
  'Book a showroom visit'
];

export function PublicWidget() {
  const [open, setOpen] = useState(true);
  const [settings, setSettings] = useState<BotSettings>({});
  const [message, setMessage] = useState('');
  const [sessionId, setSessionId] = useState<string>();
  const [quickQuestions, setQuickQuestions] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [activity, setActivity] = useState<BackgroundActivity | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: 'Namaste. How can I help you with jewellery today?' }
  ]);
  const [lead, setLead] = useState({ name: '', phone: '', city: '', interest_category: '', consent_flag: true });
  const brandName = settings.brandName ?? 'Sunaar The Jeweller';
  const visibleQuickQuestions = (quickQuestions.length ? quickQuestions : fallbackQuickQuestions).slice(0, 5);
  const whatsappUrl = settings.whatsappUrl ?? 'https://wa.me/917028970289';
  const showroomAreas = ['Chandigarh', 'Panchkula side', 'Lajpat Nagar', 'Rajouri Garden', 'Pitampura'];

  useEffect(() => {
    api<BotSettings>('/api/public/bot-settings')
      .then((value) => {
        setSettings(value);
        setQuickQuestions(value.quickQuestions ?? []);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!message.trim() || sending) return;
    const userMessage = message;
    setMessage('');
    setSending(true);
    setActivity({
      mode: 'public',
      route: 'processing',
      answer_source: 'Sunaar Bot Brain',
      confidence: 0,
      elapsed_ms: 0,
      steps: [
        { id: 'capture', label: 'Question captured', status: 'completed', detail: userMessage.slice(0, 140) },
        { id: 'api', label: 'Running public bot pipeline', status: 'active', detail: 'Intent, KB, template, and RAG routes are being checked.' }
      ]
    });
    setMessages((items) => [
      ...items,
      { role: 'user', content: userMessage },
      { role: 'assistant', content: 'Typing...' }
    ]);
    try {
      const response = await api<any>('/api/public/chat', {
        method: 'POST',
        body: JSON.stringify({ message: userMessage, sessionId })
      });
      setSessionId(response.sessionId);
      if (response.suggested_questions?.length) setQuickQuestions(response.suggested_questions);
      setActivity(response.background_activity ?? null);
      setMessages((items) => [...items.slice(0, -1), { role: 'assistant', content: response.answer }]);
    } catch {
      setActivity({
        mode: 'public',
        route: 'connection_error',
        answer_source: 'API connection',
        confidence: 0,
        elapsed_ms: 0,
        steps: [
          { id: 'capture', label: 'Question captured', status: 'completed', detail: userMessage.slice(0, 140) },
          { id: 'api', label: 'API server did not respond', status: 'active', detail: 'Check http://127.0.0.1:4000/health.' }
        ]
      });
      setMessages((items) => [
        ...items.slice(0, -1),
        {
          role: 'assistant',
          content: 'Connection issue aa gaya. Please API server http://127.0.0.1:4000 par running hai ya nahi check karein.'
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  async function submitLead(event: FormEvent) {
    event.preventDefault();
    await api('/api/public/leads', { method: 'POST', body: JSON.stringify(lead) });
    setLead({ name: '', phone: '', city: '', interest_category: '', consent_flag: true });
    setMessages((items) => [...items, { role: 'assistant', content: 'Thank you. Your details have been shared with the Sunaar team.' }]);
  }

  if (!open) {
    return (
      <button className="chat-launcher" onClick={() => setOpen(true)} aria-label="Open chat">
        <MessageCircle />
      </button>
    );
  }

  return (
    <section className="public-stage">
      <aside className="context-panel" aria-label="Sunaar overview">
        <div className="showcase-card">
          <img src="/sunaar-hero.png" alt="Sunaar The Jeweller showroom and 0 percent making charges promise" />
          <div className="showcase-overlay">
            <span>Wholesale price jeweller</span>
            <strong>{brandName}</strong>
            <p>Gold, diamond, bridal collections and showroom support.</p>
          </div>
        </div>
        <div className="context-head">
          <div className="brand-kicker">
            <Gem size={18} />
            <span>{brandName}</span>
          </div>
          <h1>Jewellery assistant</h1>
          <p>Fast verified help for showroom details, sone ka rate, 0% making, HUID, collections, and visit planning.</p>
        </div>
        <div className="signal-grid" aria-label="Verified Sunaar facts">
          <div className="signal-card">
            <BadgePercent size={18} />
            <strong>0% making</strong>
            <span>On sone ki jewellery</span>
          </div>
          <div className="signal-card">
            <ShieldCheck size={18} />
            <strong>Hallmark/HUID</strong>
            <span>Purity support</span>
          </div>
          <div className="signal-card">
            <Sparkles size={18} />
            <strong>Gold rate</strong>
            <span>Website rate route</span>
          </div>
          <div className="signal-card">
            <Store size={18} />
            <strong>5 showrooms</strong>
            <span>Tricity and Delhi</span>
          </div>
        </div>
        <ActivityPanel activity={activity} />
        <div className="branch-panel">
          <div className="section-label">
            <MapPin size={15} />
            <span>Showroom network</span>
          </div>
          <div className="branch-list">
            {showroomAreas.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => {
                  setMessage(`${area} showroom details`);
                  inputRef.current?.focus();
                }}
              >
                {area}
              </button>
            ))}
          </div>
        </div>
      </aside>
      <aside className="chat-widget" aria-label="Sunaar public chat">
        <header className="widget-header">
          <div className="bot-identity">
            <div className="bot-mark" aria-hidden="true">
              <MessageCircle size={18} />
            </div>
            <div>
              <strong>Sunaar Bot</strong>
              <span><i aria-hidden="true" /> Verified public assistant</span>
            </div>
          </div>
          <button className="icon-button" onClick={() => setOpen(false)} aria-label="Close chat">
            <X size={18} />
          </button>
        </header>
        <div className="messages" aria-live="polite">
          {messages.map((item, index) => (
            <div key={index} className={`message-row ${item.role}`}>
              <div className={`bubble ${item.role} ${item.content === 'Typing...' ? 'is-typing' : ''}`}>
                {item.content === 'Typing...' ? (
                  <>
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </>
                ) : (
                  item.content
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
        <div className="quick-row" aria-label="Suggested questions">
          {visibleQuickQuestions.map((question: string) => (
            <button
              key={question}
              onClick={() => {
                setMessage(question);
                inputRef.current?.focus();
              }}
            >
              {question}
            </button>
          ))}
        </div>
        <form className="composer" onSubmit={send}>
          <input
            ref={inputRef}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Ask about jewellery, offers, visits..."
            aria-label="Message"
          />
          <button className="send-button" aria-label="Send message" disabled={sending || !message.trim()}>
            <Send size={18} />
          </button>
        </form>
        <form className="lead-form" onSubmit={submitLead}>
          <strong className="lead-title">Request a callback</strong>
          <div className="lead-fields">
            <label>
              <span className="sr-only">Name</span>
              <input placeholder="Name" value={lead.name} onChange={(event) => setLead({ ...lead, name: event.target.value })} autoComplete="name" />
            </label>
            <label>
              <span className="sr-only">Phone</span>
              <input
                placeholder="Phone"
                value={lead.phone}
                onChange={(event) => setLead({ ...lead, phone: event.target.value })}
                autoComplete="tel"
                inputMode="tel"
              />
            </label>
            <label>
              <span className="sr-only">City</span>
              <input placeholder="City" value={lead.city} onChange={(event) => setLead({ ...lead, city: event.target.value })} autoComplete="address-level2" />
            </label>
            <label>
              <span className="sr-only">Interest</span>
              <input placeholder="Interest" value={lead.interest_category} onChange={(event) => setLead({ ...lead, interest_category: event.target.value })} />
            </label>
          </div>
          <div className="lead-actions">
            <button type="submit">Share details</button>
            <a href={whatsappUrl} className="whatsapp" target="_blank" rel="noreferrer">
              <PhoneCall size={16} /> WhatsApp
            </a>
          </div>
        </form>
      </aside>
    </section>
  );
}

function ActivityPanel({ activity }: { activity: BackgroundActivity | null }) {
  return (
    <div className="branch-panel activity-panel public-activity-panel">
      <div className="activity-head">
        <Activity size={18} />
        <div>
          <h2>Background Process</h2>
          <span>Live route, retrieval, and answer flow</span>
        </div>
      </div>
      {activity ? (
        <>
          <div className="activity-metrics">
            <div>
              <GitBranch size={15} />
              <span>{activity.route.replace(/_/g, ' ')}</span>
            </div>
            <div>
              <Timer size={15} />
              <span>{activity.elapsed_ms ? `${activity.elapsed_ms} ms` : 'running'}</span>
            </div>
            <div>
              <CheckCircle2 size={15} />
              <span>{activity.confidence ? `${Math.round(activity.confidence * 100)}% confidence` : 'processing'}</span>
            </div>
          </div>
          <ol className="activity-steps activity-flowchart" aria-label="Background process flowchart">
            {activity.steps.slice(0, 5).map((step) => (
              <li className={`activity-step ${step.status}`} key={step.id}>
                <span className="activity-dot" aria-hidden="true">
                  {step.status === 'completed' ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                </span>
                <div>
                  <strong>{step.label}</strong>
                  {step.detail && <small>{step.detail}</small>}
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <div className="activity-empty">
          <Activity size={24} />
          <p>Ask a question to see how Sunaar Bot chooses template, KB, or RAG routes.</p>
        </div>
      )}
    </div>
  );
}

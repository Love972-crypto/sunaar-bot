import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Gem,
  Headphones,
  MessageCircle,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldCheck,
  X
} from 'lucide-react';
import { api } from '../api';
import { useChatDock } from '../site/ChatDockContext';
import { isValidPublicPhone } from '../site/leadValidation';

type Message = { role: 'user' | 'assistant'; content: string; responseLanguage?: string; pending?: boolean };
type BotSettings = {
  brandName?: string;
  quickQuestions?: string[];
  whatsappUrl?: string;
};

const fallbackQuickQuestions = [
  'Aaj ka gold rate kya hai?',
  'Nearest Sunaar showroom batao',
  'Purana sona exchange ka process',
  'Diamond jewellery offer kya hai?',
  'Showroom visit book karni hai'
];

const BOT_SETTINGS_CACHE_KEY = 'sunaar-public-bot-settings-v1';
const BOT_SETTINGS_CACHE_TTL_MS = 60 * 60 * 1000;

type CachedBotSettings = {
  value: BotSettings;
  storedAt: number;
};

function readCachedBotSettings(): BotSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const cached = JSON.parse(window.sessionStorage.getItem(BOT_SETTINGS_CACHE_KEY) ?? 'null') as CachedBotSettings | null;
    if (!cached?.value || Date.now() - cached.storedAt > BOT_SETTINGS_CACHE_TTL_MS) return null;
    return cached.value;
  } catch {
    return null;
  }
}

function cacheBotSettings(value: BotSettings) {
  try {
    window.sessionStorage.setItem(
      BOT_SETTINGS_CACHE_KEY,
      JSON.stringify({ value, storedAt: Date.now() } satisfies CachedBotSettings)
    );
  } catch {
    // The widget can use its verified local fallbacks when storage is unavailable.
  }
}

export function messageDirection(responseLanguage: string | undefined, content: string): 'ltr' | 'rtl' {
  if (responseLanguage === 'ur' || /[\u0600-\u06FF]/.test(content)) return 'rtl';
  return 'ltr';
}

export const publicConnectionError =
  'Connection issue aa gaya. Please thodi der baad dobara try karein ya call/WhatsApp par Sunaar team se contact karein.';

type CallbackLead = {
  name: string;
  phone: string;
  city: string;
  interest_category: string;
  consent_flag: boolean;
};

export function canSubmitCallbackLead(lead: Pick<CallbackLead, 'name' | 'phone' | 'consent_flag'>) {
  return Boolean(lead.name.trim() && lead.phone.trim() && lead.consent_flag);
}

export function publicChatRequestBody(message: string, sessionId?: string, sessionToken?: string) {
  return {
    message,
    ...(sessionId && sessionToken ? { sessionId, sessionToken } : {})
  };
}

const emptyCallbackLead = (): CallbackLead => ({
  name: '',
  phone: '',
  city: '',
  interest_category: '',
  consent_flag: false
});

export const initialPublicConversation = (): Message[] => [
  {
    role: 'assistant',
    content:
      'Namaste! Main Sunaar ka verified jewellery assistant hoon. Gold rate, jewellery, exchange ya nearest showroom ke baare mein poochiye.'
  }
];

export function PublicWidget() {
  const { open, openChat, closeChat, draftRequest } = useChatDock();
  const [leadOpen, setLeadOpen] = useState(false);
  const [cachedSettings] = useState(readCachedBotSettings);
  const [settings, setSettings] = useState<BotSettings>(cachedSettings ?? {});
  const [message, setMessage] = useState('');
  const [sessionId, setSessionId] = useState<string>();
  const [sessionToken, setSessionToken] = useState<string>();
  const [quickQuestions, setQuickQuestions] = useState<string[]>(cachedSettings?.quickQuestions ?? []);
  const [sending, setSending] = useState(false);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState('');
  const [leadWebsite, setLeadWebsite] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>(initialPublicConversation);
  const [lead, setLead] = useState<CallbackLead>(emptyCallbackLead);
  const visibleQuickQuestions = (quickQuestions.length ? quickQuestions : fallbackQuickQuestions).slice(0, 5);
  const whatsappUrl = settings.whatsappUrl ?? 'https://wa.me/917028970289';

  useEffect(() => {
    if (cachedSettings) return;
    api<BotSettings>('/api/public/bot-settings')
      .then((value) => {
        cacheBotSettings(value);
        setSettings(value);
        setQuickQuestions(value.quickQuestions ?? []);
      })
      .catch(() => undefined);
  }, [cachedSettings]);

  useEffect(() => {
    if (!draftRequest.id || !draftRequest.value) return;
    setMessage(draftRequest.value);
  }, [draftRequest]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('chat-dock-open');
    const focusFrame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      document.body.classList.remove('chat-dock-open');
      window.cancelAnimationFrame(focusFrame);
    };
  }, [open]);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    messagesEndRef.current?.scrollIntoView({ block: 'end', behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }, [messages]);

  async function sendMessage(rawMessage: string) {
    const userMessage = rawMessage.trim();
    if (!userMessage || sending) return;
    setMessage('');
    setSending(true);
    setMessages((items) => [
      ...items,
      { role: 'user', content: userMessage },
      { role: 'assistant', content: '', pending: true }
    ]);
    try {
      const response = await api<any>('/api/public/chat', {
        method: 'POST',
        body: JSON.stringify(publicChatRequestBody(userMessage, sessionId, sessionToken))
      });
      setSessionId(response.sessionId);
      setSessionToken(typeof response.sessionToken === 'string' ? response.sessionToken : undefined);
      if (response.suggested_questions?.length) setQuickQuestions(response.suggested_questions);
      setMessages((items) => [
        ...items.filter((item) => !item.pending),
        { role: 'assistant', content: response.answer, responseLanguage: response.response_language }
      ]);
    } catch {
      setMessages((items) => [
        ...items.filter((item) => !item.pending),
        {
          role: 'assistant',
          content: publicConnectionError
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  function send(event: FormEvent) {
    event.preventDefault();
    void sendMessage(message);
  }

  async function submitLead(event: FormEvent) {
    event.preventDefault();
    if (!canSubmitCallbackLead(lead) || leadSubmitting || sending) return;
    if (leadWebsite.trim()) return;
    if (!isValidPublicPhone(lead.phone)) {
      setLeadError('Please enter a valid 10 to 13 digit contact number.');
      return;
    }
    setLeadSubmitting(true);
    setLeadError('');
    try {
      const result = await api<{ duplicate?: boolean }>('/api/public/leads', {
        method: 'POST',
        body: JSON.stringify({ ...lead, message: lead.interest_category, source_page: window.location.pathname })
      });
      setLead(emptyCallbackLead());
      setLeadOpen(false);
      setMessages((items) => [
        ...items,
        {
          role: 'assistant',
          content: result.duplicate
            ? 'Aapki same request pehle se Sunaar team ke paas hai. Team aapse contact karegi.'
            : 'Thank you. Aapki details Sunaar team ke saath securely share ho gayi hain.'
        }
      ]);
    } catch (error) {
      setLeadError(error instanceof Error ? error.message : 'Details share nahi ho paayi. Please dobara try karein.');
    } finally {
      setLeadSubmitting(false);
    }
  }

  function closeAndReturnFocus() {
    closeChat();
    window.requestAnimationFrame(() => launcherRef.current?.focus());
  }

  function startNewConversation() {
    if (sending || leadSubmitting) return;
    setSessionId(undefined);
    setSessionToken(undefined);
    setMessage('');
    setMessages(initialPublicConversation());
    setLead(emptyCallbackLead());
    setLeadError('');
    setLeadOpen(false);
    setQuickQuestions(settings.quickQuestions ?? []);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }

  function trapDialogKeyboard(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeAndReturnFocus();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => !element.hasAttribute('hidden'));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <>
      <button
        ref={launcherRef}
        className={`chat-launcher ${open ? 'is-hidden' : ''}`}
        type="button"
        onClick={() => openChat()}
        aria-label="Open Sunaar chat"
        aria-expanded={open}
        aria-controls="sunaar-chat-dock"
      >
        <MessageCircle size={21} />
        <span>Ask Sunaar</span>
        <i aria-hidden="true" />
      </button>

      {open && (
        <>
          <button className="chat-backdrop" type="button" onClick={closeAndReturnFocus} tabIndex={-1} aria-label="Close chat" />
          <aside
            ref={dialogRef}
            id="sunaar-chat-dock"
            className={`chat-dock ${leadOpen ? 'has-open-callback' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label="Sunaar jewellery concierge"
            onKeyDown={trapDialogKeyboard}
          >
            <header className="widget-header">
              <div className="bot-identity">
                <span className="bot-mark" aria-hidden="true">
                  <Gem size={18} />
                </span>
                <span>
                  <strong>Sunaar Concierge</strong>
                  <small>
                    <i aria-hidden="true" /> Verified public assistant
                  </small>
                </span>
              </div>
              <div className="widget-tools">
                <button
                  className="icon-button"
                  type="button"
                  onClick={startNewConversation}
                  disabled={sending}
                  aria-label="Start a new conversation"
                  title="New conversation"
                >
                  <RotateCcw size={17} />
                </button>
                <a
                  href={whatsappUrl}
                  className="icon-button"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Chat with Sunaar on WhatsApp"
                  title="WhatsApp Sunaar"
                >
                  <PhoneCall size={17} />
                </a>
                <button className="icon-button" type="button" onClick={closeAndReturnFocus} aria-label="Close chat">
                  <X size={19} />
                </button>
              </div>
            </header>

            <div className="conversation-label">
              <span>Live conversation</span>
              <small>Replies adapt to your language</small>
            </div>

            <div className="messages" aria-live="polite" aria-busy={sending}>
              {messages.map((item, index) => {
                const direction = messageDirection(item.responseLanguage, item.content);
                return (
                  <div key={`${item.role}-${index}`} className={`message-row ${item.role}`}>
                    {item.role === 'assistant' && (
                      <span className="message-avatar" aria-hidden="true">
                        <Gem size={13} />
                      </span>
                    )}
                    <div
                      className={`bubble ${item.role} ${item.pending && item.role === 'assistant' ? 'is-typing' : ''} ${
                        direction === 'rtl' ? 'is-rtl' : ''
                      }`}
                      dir={direction}
                      lang={item.responseLanguage}
                    >
                      {item.pending && item.role === 'assistant' ? (
                        <span className="typing-indicator" aria-label="Sunaar is typing">
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : (
                        item.content
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            <div className="quick-row" aria-label="Suggested questions">
              {visibleQuickQuestions.map((question) => (
                <button key={question} type="button" onClick={() => void sendMessage(question)} disabled={sending}>
                  <span>{question}</span>
                  <ArrowRight size={13} />
                </button>
              ))}
            </div>

            <form className="composer" onSubmit={send}>
              <textarea
                ref={inputRef}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void sendMessage(message);
                  }
                }}
                placeholder="Ask about jewellery, rates or stores..."
                aria-label="Message Sunaar"
                dir="auto"
                rows={1}
              />
              <button className="send-button" aria-label="Send message" disabled={sending || !message.trim()}>
                <Send size={18} />
              </button>
            </form>

            <div className={`callback-drawer ${leadOpen ? 'is-open' : ''}`}>
              <button
                type="button"
                className="callback-toggle"
                onClick={() => setLeadOpen((value) => !value)}
                aria-expanded={leadOpen}
              >
                <span className="callback-icon" aria-hidden="true">
                  <Headphones size={17} />
                </span>
                <span>
                  <strong>Need personal assistance?</strong>
                  <small>Request a showroom callback</small>
                </span>
                <ChevronDown size={17} />
              </button>
              {leadOpen && (
                <form className="lead-form" onSubmit={submitLead}>
                  <input
                    className="sr-only"
                    type="text"
                    name="website"
                    value={leadWebsite}
                    onChange={(event) => setLeadWebsite(event.target.value)}
                    tabIndex={-1}
                    aria-hidden="true"
                    autoComplete="off"
                  />
                  <div className="lead-fields">
                    <label>
                      <span>Name</span>
                      <input
                        value={lead.name}
                        onChange={(event) => setLead({ ...lead, name: event.target.value })}
                        autoComplete="name"
                        dir="auto"
                        required
                      />
                    </label>
                    <label>
                      <span>Phone</span>
                      <input
                        value={lead.phone}
                        onChange={(event) => setLead({ ...lead, phone: event.target.value })}
                        autoComplete="tel"
                        inputMode="tel"
                        dir="auto"
                        required
                      />
                    </label>
                    <label>
                      <span>City</span>
                      <input
                        value={lead.city}
                        onChange={(event) => setLead({ ...lead, city: event.target.value })}
                        autoComplete="address-level2"
                        dir="auto"
                      />
                    </label>
                    <label>
                      <span>Jewellery interest</span>
                      <input
                        value={lead.interest_category}
                        onChange={(event) => setLead({ ...lead, interest_category: event.target.value })}
                        dir="auto"
                      />
                    </label>
                  </div>
                  <label className="lead-consent">
                    <input
                      type="checkbox"
                      checked={lead.consent_flag}
                      onChange={(event) => setLead({ ...lead, consent_flag: event.target.checked })}
                      required
                    />
                    <span>I agree that Sunaar may contact me about this request.</span>
                  </label>
                  {leadError && (
                    <p className="lead-error" role="alert">
                      {leadError}
                    </p>
                  )}
                  <div className="lead-actions">
                    <button type="submit" disabled={!canSubmitCallbackLead(lead) || leadSubmitting}>
                      {leadSubmitting ? 'Sharing...' : 'Request callback'}
                    </button>
                    <a href={whatsappUrl} className="whatsapp" target="_blank" rel="noreferrer">
                      <PhoneCall size={16} /> WhatsApp
                    </a>
                  </div>
                </form>
              )}
            </div>

            <footer className="widget-footer">
              <ShieldCheck size={13} />
              Verified public information. Private customer data stays protected.
            </footer>
          </aside>
        </>
      )}
    </>
  );
}

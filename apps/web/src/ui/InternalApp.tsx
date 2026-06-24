import { FormEvent, useState } from 'react';
import { BarChart3, FileUp, Lock, Send } from 'lucide-react';
import { api } from '../api';

export function AdminApp() {
  const [token, setToken] = useState(localStorage.getItem('sunaar_token') ?? '');
  const [email, setEmail] = useState('admin@sunaar.local');
  const [password, setPassword] = useState('ChangeMe123!');
  const [message, setMessage] = useState('');
  const [answer, setAnswer] = useState<any>();
  const [summary, setSummary] = useState<any>();
  const [documents, setDocuments] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionMessages, setSessionMessages] = useState<any[]>([]);
  const [businessType, setBusinessType] = useState('sales');
  const [uploadMeta, setUploadMeta] = useState({
    document_category: 'Customer FAQs',
    business_area: 'Customer Support',
    access_level: 'public',
    version: '1'
  });

  async function login(event: FormEvent) {
    event.preventDefault();
    const response = await api<any>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    setToken(response.token);
    localStorage.setItem('sunaar_token', response.token);
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    const response = await api<any>('/api/internal/chat', { method: 'POST', body: JSON.stringify({ message }) }, token);
    setAnswer(response);
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    Object.entries(uploadMeta).forEach(([key, value]) => form.set(key, value));
    await api('/api/internal/documents/upload', { method: 'POST', body: form }, token);
    await refreshDocuments();
  }

  async function uploadBusinessData(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set('dataset_type', businessType);
    await api('/api/internal/business-data/upload', { method: 'POST', body: form }, token);
    await refreshOps();
  }

  async function refreshDocuments() {
    setDocuments(await api<any[]>('/api/internal/documents', {}, token));
  }

  async function refreshOps() {
    setSummary(await api('/api/internal/analytics/summary', {}, token));
    setLeads(await api<any[]>('/api/internal/leads', {}, token));
  }

  async function refreshChatHistory() {
    setSessions(await api<any[]>('/api/internal/chat-sessions', {}, token));
  }

  async function openSession(sessionId: string) {
    setSessionMessages(await api<any[]>(`/api/internal/chat-sessions/${sessionId}`, {}, token));
  }

  if (!token) {
    return (
      <section className="internal-grid single">
        <form className="panel login" onSubmit={login}>
          <Lock size={28} />
          <h2>Internal Login</h2>
          <input value={email} onChange={(event) => setEmail(event.target.value)} />
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <button>Login</button>
        </form>
      </section>
    );
  }

  return (
    <section className="internal-grid">
      <div className="panel chat-panel">
        <h2>Internal Intelligence</h2>
        <form className="composer wide" onSubmit={ask}>
          <input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask about SOPs, offers, leads, stock notes..." />
          <button aria-label="Ask">
            <Send size={18} />
          </button>
        </form>
        {answer && (
          <div className="answer">
            <p>{answer.answer}</p>
            <strong>Confidence: {Math.round(answer.confidence * 100)}%</strong>
            <ul>
              {(answer.source_documents ?? []).map((source: any) => (
                <li key={source.chunk_id}>{source.source_file_name}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <form className="panel" onSubmit={upload}>
        <FileUp />
        <h2>Document Ingestion</h2>
        <input type="file" name="file" />
        <input value={uploadMeta.document_category} onChange={(e) => setUploadMeta({ ...uploadMeta, document_category: e.target.value })} />
        <input value={uploadMeta.business_area} onChange={(e) => setUploadMeta({ ...uploadMeta, business_area: e.target.value })} />
        <select value={uploadMeta.access_level} onChange={(e) => setUploadMeta({ ...uploadMeta, access_level: e.target.value })}>
          <option value="public">public</option>
          <option value="staff">staff</option>
          <option value="manager">manager</option>
          <option value="owner">owner</option>
          <option value="admin_only">admin_only</option>
        </select>
        <button>Upload and Ingest</button>
        <button type="button" onClick={refreshDocuments}>Refresh Documents</button>
        <div className="compact-list">
          {documents.map((document) => (
            <span key={document.id}>{document.source_file_name} · {document.embedding_status} · {document.chunk_count} chunks</span>
          ))}
        </div>
      </form>

      <div className="panel">
        <BarChart3 />
        <h2>Operations</h2>
        <button onClick={refreshOps}>Refresh Summary</button>
        {summary && <pre>{JSON.stringify(summary, null, 2)}</pre>}
        <div className="compact-list">
          {leads.slice(0, 8).map((lead) => (
            <span key={lead.id}>{lead.name} · {lead.phone} · {lead.interest_category ?? 'general'}</span>
          ))}
        </div>
      </div>

      <form className="panel" onSubmit={uploadBusinessData}>
        <BarChart3 />
        <h2>Business Data</h2>
        <input type="file" name="file" />
        <select value={businessType} onChange={(event) => setBusinessType(event.target.value)}>
          <option value="sales">sales</option>
          <option value="stock">stock</option>
          <option value="kitty">kitty</option>
          <option value="customers">customers</option>
        </select>
        <button>Import Business Data</button>
        <button type="button" onClick={refreshOps}>Refresh Metrics</button>
      </form>

      <div className="panel chat-history-panel">
        <h2>Chat History</h2>
        <button onClick={refreshChatHistory}>Refresh Chats</button>
        <div className="compact-list">
          {sessions.slice(0, 20).map((session) => (
            <button className="history-row" key={session.id} onClick={() => openSession(session.id)}>
              <strong>{session.mode}</strong>
              <span>{session.user_email ?? 'public customer'}</span>
              <small>{session.title ?? session.last_message ?? session.id}</small>
            </button>
          ))}
        </div>
        {sessionMessages.length > 0 && (
          <div className="history-messages">
            {sessionMessages.map((item) => (
              <div className={`bubble ${item.role}`} key={item.id}>
                {item.content}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

import { FormEvent, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  Check,
  CheckCircle2,
  Circle,
  Coins,
  FileUp,
  Gauge,
  GitBranch,
  Lock,
  PencilLine,
  PhoneCall,
  RefreshCw,
  Send,
  ShieldCheck,
  Timer,
  Users,
  X
} from 'lucide-react';
import { api, AUTH_EXPIRED_EVENT } from '../api';
import { invalidateSiteContextCache } from '../site/SiteContext';
import { WebsiteAdmin } from './WebsiteAdmin';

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
  started_at: string;
  finished_at: string;
  elapsed_ms: number;
  steps: BackgroundActivityStep[];
};

type LearningFilter = 'pending' | 'review' | 'trusted' | 'disagree' | 'reviewed' | 'all';
type LearningReviewAction = 'approve' | 'correct' | 'reject';

type LearningTraceStep = {
  id: string;
  label: string;
  detail: string;
};

type LearningReviewItem = {
  id: string;
  assistantMessageId: string | null;
  createdAt: string;
  question: string;
  answer: string;
  questionHash: string;
  redactions: string[];
  status: 'pending' | 'trusted' | 'disagree' | 'reviewed';
  bot: {
    route: string | null;
    answerSource: string;
    confidence: number | null;
    customerLanguage: string;
    responseLanguage: string;
    fallbackReason: string | null;
    trace: LearningTraceStep[];
  };
  ml: {
    modelId: string;
    evidenceRound: string;
    modelStatus: string;
    modelMacroF1: number | null;
    predictedRoute: string;
    currentRoute: string | null;
    disposition: 'candidate' | 'review';
    comparison: 'agree' | 'disagree' | 'review' | 'unknown';
    confidence: number | null;
    decisionScore: number | null;
    nearestSimilarity: number | null;
    outOfDistribution: boolean;
    trustedForRetraining: boolean;
    trace: LearningTraceStep[];
  };
  review: {
    id: string;
    decision: 'correct' | 'incorrect' | 'needs_update';
    correctedRoute: string | null;
    note: string | null;
    reviewerName: string | null;
    createdAt: string | null;
  } | null;
};

type LearningReviewDashboard = {
  filter: LearningFilter;
  limit: number;
  offset: number;
  counts: {
    total: number;
    pending: number;
    review: number;
    trusted: number;
    disagree: number;
    reviewed: number;
  };
  routeOptions: string[];
  items: LearningReviewItem[];
};

type LearningRuntimeStatus = {
  registry: {
    mode: string;
    productionRoutingEnabled: false;
    activeModel: {
      id: string;
      evidence_round: string;
      macro_f1: number;
      activated_at: string | null;
    } | null;
    last24Hours: {
      total: number;
      agree_count: number;
      disagree_count: number;
      review_count: number;
      trusted_count: number;
    };
  };
  queue: {
    enabled: boolean;
    productionRoutingEnabled: false;
    queued: number;
    processing: boolean;
    processed: number;
    dropped: number;
    failures: number;
    activeModelId: string | null;
  };
};

type GoldRatePurity = '24kt' | '22kt' | '18kt';

type InternalGoldRateStatus = {
  configured: boolean;
  stale: boolean;
  ratesPer10g: Record<GoldRatePurity, number | null>;
  verifiedAt: string | null;
  expiresAt: string | null;
  updatedBy: { id: string; email: string; fullName: string } | null;
  source: 'internal_admin';
  canEdit: boolean;
};

const goldRatePurities: GoldRatePurity[] = ['24kt', '22kt', '18kt'];
const emptyGoldRateForm: Record<GoldRatePurity, string> = { '24kt': '', '22kt': '', '18kt': '' };

export function AdminApp() {
  const [authState, setAuthState] = useState<'checking' | 'authenticated' | 'anonymous'>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [message, setMessage] = useState('');
  const [answer, setAnswer] = useState<any>();
  const [activity, setActivity] = useState<BackgroundActivity | null>(null);
  const [summary, setSummary] = useState<any>();
  const [documents, setDocuments] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [leadStatus, setLeadStatus] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionMessages, setSessionMessages] = useState<any[]>([]);
  const [businessType, setBusinessType] = useState('sales');
  const [learningDashboard, setLearningDashboard] = useState<LearningReviewDashboard | null>(null);
  const [learningRuntime, setLearningRuntime] = useState<LearningRuntimeStatus | null>(null);
  const [learningFilter, setLearningFilter] = useState<LearningFilter>('pending');
  const [selectedLearningId, setSelectedLearningId] = useState<string | null>(null);
  const [correctedRoute, setCorrectedRoute] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [learningStatus, setLearningStatus] = useState('');
  const [learningLoading, setLearningLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [goldRates, setGoldRates] = useState<InternalGoldRateStatus | null>(null);
  const [goldRateForm, setGoldRateForm] = useState<Record<GoldRatePurity, string>>(emptyGoldRateForm);
  const [goldRateMessage, setGoldRateMessage] = useState('');
  const [goldRateLoading, setGoldRateLoading] = useState(false);
  const [uploadMeta, setUploadMeta] = useState({
    document_category: 'Customer FAQs',
    business_area: 'Customer Support',
    access_level: 'public',
    version: '1'
  });

  function clearPrivateState() {
    setMessage('');
    setAnswer(undefined);
    setActivity(null);
    setSummary(undefined);
    setDocuments([]);
    setLeads([]);
    setLeadStatus('');
    setSessions([]);
    setSessionMessages([]);
    setLearningDashboard(null);
    setLearningRuntime(null);
    setLearningFilter('pending');
    setSelectedLearningId(null);
    setCorrectedRoute('');
    setReviewNote('');
    setLearningStatus('');
    setLearningLoading(false);
    setBusy(false);
    setGoldRates(null);
    setGoldRateForm(emptyGoldRateForm);
    setGoldRateMessage('');
    setGoldRateLoading(false);
  }

  async function login(event: FormEvent) {
    event.preventDefault();
    setLoginError('');
    try {
      const response = await api<any>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      if (!response?.user) throw new Error('Invalid login response');
      clearPrivateState();
      setPassword('');
      setAuthState('authenticated');
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Login failed');
    }
  }

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      clearPrivateState();
      setAuthState('anonymous');
    }
  }

  useEffect(() => {
    let active = true;
    const expireSession = () => {
      if (active) {
        clearPrivateState();
        setAuthState('anonymous');
      }
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, expireSession);
    api('/api/auth/session')
      .then(() => {
        if (active) setAuthState('authenticated');
      })
      .catch(() => {
        if (active) {
          clearPrivateState();
          setAuthState('anonymous');
        }
      });
    return () => {
      active = false;
      window.removeEventListener(AUTH_EXPIRED_EVENT, expireSession);
    };
  }, []);

  useEffect(() => {
    if (authState !== 'authenticated') return;
    refreshLeads().catch(() => {
      setLeads([]);
      setLeadStatus('Unable to load leads. Check API server.');
    });
    refreshLearning().catch((error) => {
      setLearningDashboard(null);
      setLearningStatus(error instanceof Error ? error.message : 'Unable to load learning review queue.');
    });
    refreshGoldRates().catch((error) => {
      setGoldRates(null);
      setGoldRateMessage(error instanceof Error ? error.message : 'Unable to load verified gold rates.');
    });
  }, [authState]);

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) return;
    setActivity({
      mode: 'internal',
      route: 'processing',
      answer_source: 'API Brain',
      confidence: 0,
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      elapsed_ms: 0,
      steps: [
        { id: 'capture', label: 'Question captured', status: 'completed', detail: message.slice(0, 140) },
        { id: 'api', label: 'Calling Sunaar API brain', status: 'active', detail: 'Waiting for route, retrieval, and answer formatting.' }
      ]
    });
    try {
      const response = await api<any>('/api/internal/chat', { method: 'POST', body: JSON.stringify({ message }) });
      setAnswer(response);
      setActivity(response.background_activity ?? null);
    } catch (error) {
      setActivity(null);
      showOperationError(error, 'Internal question could not be answered.');
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      Object.entries(uploadMeta).forEach(([key, value]) => form.set(key, value));
      await api('/api/internal/documents/upload', { method: 'POST', body: form });
      await refreshDocuments();
    } catch (error) {
      showOperationError(error, 'Document upload failed.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadBusinessData(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      form.set('dataset_type', businessType);
      await api('/api/internal/business-data/upload', { method: 'POST', body: form });
      await refreshOps();
    } catch (error) {
      showOperationError(error, 'Business data import failed.');
    } finally {
      setBusy(false);
    }
  }

  async function refreshDocuments() {
    try {
      setDocuments(await api<any[]>('/api/internal/documents'));
    } catch (error) {
      showOperationError(error, 'Documents could not be refreshed.');
    }
  }

  async function refreshOps() {
    try {
      setSummary(await api('/api/internal/analytics/summary'));
      await refreshLeads();
    } catch (error) {
      showOperationError(error, 'Operations summary could not be refreshed.');
    }
  }

  async function refreshLeads() {
    setLeadStatus('Loading leads...');
    const rows = await api<any[]>('/api/internal/leads');
    setLeads(rows);
    setLeadStatus(rows.length ? `${rows.length} leads loaded` : 'No leads yet');
  }

  async function refreshGoldRates() {
    setGoldRateLoading(true);
    try {
      const current = await api<InternalGoldRateStatus>('/api/internal/gold-rates');
      setGoldRates(current);
      if (current.configured) {
        setGoldRateForm({
          '24kt': String(current.ratesPer10g['24kt'] ?? ''),
          '22kt': String(current.ratesPer10g['22kt'] ?? ''),
          '18kt': String(current.ratesPer10g['18kt'] ?? '')
        });
      }
    } finally {
      setGoldRateLoading(false);
    }
  }

  async function saveGoldRates(event: FormEvent) {
    event.preventDefault();
    if (!goldRates?.canEdit) return;

    const ratesPer10g = Object.fromEntries(
      goldRatePurities.map((purity) => [purity, Number(goldRateForm[purity])])
    ) as Record<GoldRatePurity, number>;
    if (Object.values(ratesPer10g).some((rate) => !Number.isInteger(rate) || rate <= 0)) {
      setGoldRateMessage('Enter all three 10g rates as whole rupee amounts.');
      return;
    }
    if (!(ratesPer10g['24kt'] > ratesPer10g['22kt'] && ratesPer10g['22kt'] > ratesPer10g['18kt'])) {
      setGoldRateMessage('Check the order: 24kt must be higher than 22kt, and 22kt higher than 18kt.');
      return;
    }

    setGoldRateLoading(true);
    setGoldRateMessage('Verifying and publishing rates...');
    try {
      const saved = await api<InternalGoldRateStatus>('/api/internal/gold-rates', {
        method: 'PUT',
        body: JSON.stringify({ ratesPer10g })
      });
      setGoldRates(saved);
      setGoldRateForm({
        '24kt': String(saved.ratesPer10g['24kt'] ?? ''),
        '22kt': String(saved.ratesPer10g['22kt'] ?? ''),
        '18kt': String(saved.ratesPer10g['18kt'] ?? '')
      });
      invalidateSiteContextCache();
      setGoldRateMessage('Published. Website and bot now use this same verified rate record.');
    } catch (error) {
      setGoldRateMessage(error instanceof Error ? error.message : 'Unable to publish rates.');
    } finally {
      setGoldRateLoading(false);
    }
  }

  async function refreshChatHistory() {
    try {
      setSessions(await api<any[]>('/api/internal/chat-sessions'));
    } catch (error) {
      showOperationError(error, 'Chat history could not be refreshed.');
    }
  }

  async function openSession(sessionId: string) {
    try {
      setSessionMessages(await api<any[]>(`/api/internal/chat-sessions/${sessionId}`));
    } catch (error) {
      showOperationError(error, 'Chat session could not be opened.');
    }
  }

  function showOperationError(error: unknown, fallback: string) {
    setAnswer({
      answer: error instanceof Error ? error.message : fallback,
      confidence: 0,
      source_documents: []
    });
  }

  async function refreshLearning(filter: LearningFilter = learningFilter, preferredId = selectedLearningId) {
    setLearningLoading(true);
    setLearningStatus('Loading learning signals...');
    try {
      const [dashboard, runtime] = await Promise.all([
        api<LearningReviewDashboard>(`/api/internal/learning/reviews?filter=${encodeURIComponent(filter)}&limit=50`),
        api<LearningRuntimeStatus>('/api/internal/learning/status')
      ]);
      setLearningDashboard(dashboard);
      setLearningRuntime(runtime);
      const nextId = dashboard.items.some((item) => item.id === preferredId)
        ? preferredId
        : dashboard.items[0]?.id ?? null;
      const nextItem = dashboard.items.find((item) => item.id === nextId) ?? null;
      setSelectedLearningId(nextId);
      setCorrectedRoute(nextItem?.bot.route ?? '');
      setReviewNote('');
      setLearningStatus(dashboard.items.length ? `${dashboard.items.length} signals loaded` : 'No signals in this view');
    } catch (error) {
      setLearningStatus(error instanceof Error ? error.message : 'Unable to load learning review queue.');
    } finally {
      setLearningLoading(false);
    }
  }

  async function changeLearningFilter(filter: LearningFilter) {
    setLearningFilter(filter);
    await refreshLearning(filter, null);
  }

  function selectLearningItem(item: LearningReviewItem) {
    setSelectedLearningId(item.id);
    setCorrectedRoute(item.bot.route ?? '');
    setReviewNote(item.review?.note ?? '');
    setLearningStatus('');
  }

  async function submitLearningReview(action: LearningReviewAction) {
    const item = learningDashboard?.items.find((candidate) => candidate.id === selectedLearningId);
    if (!item?.assistantMessageId) {
      setLearningStatus('This signal is not linked to a reviewable public answer.');
      return;
    }
    try {
      const payload = buildLearningReviewPayload(item.assistantMessageId, action, correctedRoute, reviewNote);
      setLearningLoading(true);
      setLearningStatus('Saving audited review...');
      await api('/api/internal/learning/reviews', { method: 'POST', body: JSON.stringify(payload) });
      setLearningStatus('Review saved');
      await refreshLearning(learningFilter, null);
    } catch (error) {
      setLearningStatus(error instanceof Error ? error.message : 'Unable to save review.');
      setLearningLoading(false);
    }
  }

  function leadMetaLine(lead: any) {
    return [
      lead.source_channel ?? 'unknown source',
      lead.language ?? 'lang n/a',
      lead.normalized_intent ?? lead.interest_category ?? 'general',
      lead.lead_status ?? 'new'
    ].join(' | ');
  }

  const selectedLearningItem =
    learningDashboard?.items.find((item) => item.id === selectedLearningId) ?? null;

  if (authState === 'checking') {
    return (
      <section className="internal-grid single">
        <div className="panel login" role="status">Checking session...</div>
      </section>
    );
  }

  if (authState === 'anonymous') {
    return (
      <section className="internal-grid single">
        <form className="panel login" onSubmit={login}>
          <Lock size={28} />
          <h2>Internal Login</h2>
          <label className="login-field">
            Email
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="login-field">
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {loginError && <p className="error">{loginError}</p>}
          <button>Login</button>
        </form>
      </section>
    );
  }

  return (
    <section className="internal-grid">
      <WebsiteAdmin />
      <div className="panel chat-panel">
        <div className="activity-head">
          <h2 id="internal-intelligence-title">Internal Intelligence</h2>
          <button type="button" onClick={logout}>Logout</button>
        </div>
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

      <div className="panel activity-panel">
        <div className="activity-head">
          <Activity size={20} />
          <div>
            <h2>Background Activity</h2>
            <span>Live bot-brain process for the latest question</span>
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
            <ol className="activity-steps activity-flowchart" aria-label="Background activity flowchart">
              {activity.steps.map((step) => (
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
            <Activity size={28} />
            <p>Ask a question from Internal Intelligence to see route selection, retrieval, confidence, and answer formatting here.</p>
          </div>
        )}
      </div>

      <section className="panel gold-rate-admin-panel" aria-labelledby="gold-rate-admin-title">
        <header className="gold-rate-admin-head">
          <div className="activity-head">
            <Coins size={21} />
            <div>
              <h2 id="gold-rate-admin-title">Verified Gold Rates</h2>
              <span>One owner-controlled source for the website, Trust Lab, and Sunaar Bot.</span>
            </div>
          </div>
          <div className={`gold-rate-state ${goldRates?.configured && !goldRates.stale ? 'is-live' : 'is-stale'}`}>
            <span aria-hidden="true" />
            {goldRates?.configured && !goldRates.stale ? 'Live and verified' : goldRates?.stale ? 'Expired or not published' : 'Not configured'}
          </div>
        </header>

        <form className="gold-rate-form" onSubmit={saveGoldRates}>
          <div className="gold-rate-fields">
            {goldRatePurities.map((purity) => {
              const numericRate = Number(goldRateForm[purity]);
              return (
                <label key={purity}>
                  <span>{purity} gold</span>
                  <div className="gold-rate-input-shell">
                    <b aria-hidden="true">Rs.</b>
                    <input
                      aria-label={`${purity} gold rate per 10 grams`}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="Enter rate"
                      readOnly={!goldRates?.canEdit}
                      value={goldRateForm[purity]}
                      onChange={(event) => setGoldRateForm((current) => ({
                        ...current,
                        [purity]: event.target.value.replace(/\D/g, '').slice(0, 6)
                      }))}
                    />
                    <small>/ 10g</small>
                  </div>
                  <em>{Number.isFinite(numericRate) && numericRate > 0 ? formatGoldRate(numericRate) : 'Whole rupee amount'}</em>
                </label>
              );
            })}
          </div>

          <div className="gold-rate-admin-foot">
            <div className="gold-rate-proof">
              <strong>{goldRates?.verifiedAt ? `Last verified ${formatInternalDate(goldRates.verifiedAt)}` : 'No verified rate has been published yet.'}</strong>
              <span>
                {goldRates?.updatedBy
                  ? `By ${goldRates.updatedBy.fullName} (${goldRates.updatedBy.email})`
                  : 'Only owner/admin accounts can publish. Rates expire after 24 hours.'}
              </span>
              {goldRates?.expiresAt && <small>Public expiry: {formatInternalDate(goldRates.expiresAt)}</small>}
            </div>
            <div className="gold-rate-actions">
              <button type="button" onClick={() => refreshGoldRates()} disabled={goldRateLoading} aria-label="Refresh verified gold rates">
                <RefreshCw size={16} className={goldRateLoading ? 'spin' : ''} /> Refresh
              </button>
              <button type="submit" disabled={goldRateLoading || !goldRates?.canEdit}>
                <ShieldCheck size={16} /> Verify and publish
              </button>
            </div>
          </div>
          {!goldRates?.canEdit && goldRates && <p className="gold-rate-readonly">Read-only access. An owner or administrator must publish rate changes.</p>}
          {goldRateMessage && <p className="gold-rate-message" role="status">{goldRateMessage}</p>}
        </form>
      </section>

      <section className="learning-review-panel" aria-labelledby="learning-review-title" data-testid="learning-review-panel">
        <header className="learning-review-head">
          <div className="learning-title">
            <BrainCircuit size={22} />
            <div>
              <h2 id="learning-review-title">Learning Review</h2>
              <span>Bot decision trace and ML shadow signals</span>
            </div>
          </div>
          <div className="learning-head-actions">
            <span className="shadow-mode-badge">
              <ShieldCheck size={14} />
              Shadow only
            </span>
            <button
              className="learning-icon-button"
              type="button"
              title="Refresh learning signals"
              aria-label="Refresh learning signals"
              disabled={learningLoading}
              onClick={() => refreshLearning()}
            >
              <RefreshCw size={17} className={learningLoading ? 'spin' : ''} />
            </button>
          </div>
        </header>

        <div className="learning-metrics" aria-label="Learning runtime status">
          <div>
            <span>Active model</span>
            <strong>{shortModelId(learningRuntime?.registry.activeModel?.id)}</strong>
            <small>{formatPercent(learningRuntime?.registry.activeModel?.macro_f1)} macro-F1</small>
          </div>
          <div>
            <span>Pending review</span>
            <strong>{learningDashboard?.counts.pending ?? 0}</strong>
            <small>{learningRuntime?.registry.last24Hours.review_count ?? 0} model reviews today</small>
          </div>
          <div>
            <span>Trusted today</span>
            <strong>{learningRuntime?.registry.last24Hours.trusted_count ?? 0}</strong>
            <small>{learningRuntime?.registry.last24Hours.agree_count ?? 0} agreements</small>
          </div>
          <div>
            <span>Queue health</span>
            <strong>{learningRuntime?.queue.failures ? `${learningRuntime.queue.failures} failed` : 'Healthy'}</strong>
            <small>{learningRuntime?.queue.queued ?? 0} queued, {learningRuntime?.queue.dropped ?? 0} dropped</small>
          </div>
        </div>

        <div className="learning-filter-bar" role="tablist" aria-label="Learning signal filters">
          {learningFilterOptions.map((filter) => (
            <button
              type="button"
              role="tab"
              aria-selected={learningFilter === filter.id}
              className={learningFilter === filter.id ? 'active' : ''}
              key={filter.id}
              disabled={learningLoading}
              onClick={() => changeLearningFilter(filter.id)}
            >
              {filter.label}
              <span>{learningFilterCount(learningDashboard, filter.id)}</span>
            </button>
          ))}
        </div>

        <div className="learning-workspace">
          <div className="learning-queue" role="list" aria-label="Learning signals">
            {(learningDashboard?.items ?? []).map((item) => (
              <button
                className={`learning-row ${selectedLearningId === item.id ? 'selected' : ''}`}
                type="button"
                role="listitem"
                aria-pressed={selectedLearningId === item.id}
                data-testid={`learning-row-${item.id}`}
                key={item.id}
                onClick={() => selectLearningItem(item)}
              >
                <span className={`learning-status status-${item.status}`}>{learningStatusLabel(item)}</span>
                <time>{formatLearningDate(item.createdAt)}</time>
                <strong>{item.question}</strong>
                <span className="learning-route-line">
                  <code>{item.bot.route ?? 'no route'}</code>
                  <span aria-hidden="true">/</span>
                  <code>{item.ml.predictedRoute}</code>
                </span>
              </button>
            ))}
            {!learningDashboard?.items.length && (
              <div className="learning-empty">
                <CheckCircle2 size={24} />
                <span>No signals in this view</span>
              </div>
            )}
          </div>

          <div className="learning-detail">
            {selectedLearningItem ? (
              <>
                <header className="learning-detail-head">
                  <div>
                    <span>Customer question</span>
                    <h3>{selectedLearningItem.question}</h3>
                  </div>
                  <time>{formatLearningDate(selectedLearningItem.createdAt)}</time>
                </header>

                <div className="learning-answer">
                  <span>Customer received</span>
                  <p>{selectedLearningItem.answer}</p>
                </div>

                <div className="learning-comparison">
                  <section className="decision-trace bot-trace" data-testid="bot-decision-trace">
                    <header>
                      <GitBranch size={17} />
                      <div>
                        <h3>Bot Decision Trace</h3>
                        <span>{selectedLearningItem.bot.route ?? 'No route stored'}</span>
                      </div>
                    </header>
                    <div className="trace-score">
                      <span>Answer confidence</span>
                      <strong>{formatPercent(selectedLearningItem.bot.confidence)}</strong>
                      <meter min="0" max="1" value={meterValue(selectedLearningItem.bot.confidence)} />
                    </div>
                    <ol>
                      {selectedLearningItem.bot.trace.map((step) => (
                        <li key={step.id}>
                          <CheckCircle2 size={15} />
                          <div>
                            <strong>{step.label}</strong>
                            <span>{step.detail}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>

                  <section className="decision-trace ml-trace" data-testid="ml-shadow-trace">
                    <header>
                      <BrainCircuit size={17} />
                      <div>
                        <h3>ML Shadow Trace</h3>
                        <span>{selectedLearningItem.ml.predictedRoute}</span>
                      </div>
                    </header>
                    <div className="trace-score">
                      <span>Model confidence</span>
                      <strong>{formatPercent(selectedLearningItem.ml.confidence)}</strong>
                      <meter min="0" max="1" value={meterValue(selectedLearningItem.ml.confidence)} />
                    </div>
                    <div className="ml-score-grid">
                      <span>
                        Similarity
                        <strong>{formatPercent(selectedLearningItem.ml.nearestSimilarity)}</strong>
                      </span>
                      <span>
                        Decision score
                        <strong>{formatPercent(selectedLearningItem.ml.decisionScore)}</strong>
                      </span>
                      <span>
                        Distribution
                        <strong>{selectedLearningItem.ml.outOfDistribution ? 'Outside' : 'Known'}</strong>
                      </span>
                    </div>
                    <ol>
                      {selectedLearningItem.ml.trace.map((step) => (
                        <li key={step.id}>
                          {step.id === 'gate' && !selectedLearningItem.ml.trustedForRetraining ? (
                            <AlertTriangle size={15} />
                          ) : (
                            <Circle size={15} />
                          )}
                          <div>
                            <strong>{step.label}</strong>
                            <span>{step.detail}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                </div>

                {selectedLearningItem.review && (
                  <div className="review-history">
                    <CheckCircle2 size={16} />
                    <div>
                      <strong>{reviewDecisionLabel(selectedLearningItem.review.decision)}</strong>
                      <span>
                        {selectedLearningItem.review.correctedRoute ?? selectedLearningItem.bot.route ?? 'route not set'}
                        {selectedLearningItem.review.reviewerName
                          ? ` by ${selectedLearningItem.review.reviewerName}`
                          : ''}
                      </span>
                      {selectedLearningItem.review.note && <small>{selectedLearningItem.review.note}</small>}
                    </div>
                  </div>
                )}

                <div className="learning-review-form">
                  <label>
                    Correct route
                    <input
                      list="learning-route-options"
                      value={correctedRoute}
                      onChange={(event) => setCorrectedRoute(event.target.value)}
                      placeholder="gold_weight_estimate"
                    />
                  </label>
                  <datalist id="learning-route-options">
                    {(learningDashboard?.routeOptions ?? []).map((route) => (
                      <option value={route} key={route} />
                    ))}
                  </datalist>
                  <label>
                    Review note
                    <textarea
                      maxLength={1000}
                      value={reviewNote}
                      onChange={(event) => setReviewNote(event.target.value)}
                      placeholder="Evidence or correction note"
                    />
                  </label>
                  <div className="learning-review-actions">
                    <button
                      className="approve"
                      type="button"
                      data-testid="learning-approve"
                      disabled={learningLoading || !selectedLearningItem.assistantMessageId}
                      onClick={() => submitLearningReview('approve')}
                    >
                      <Check size={16} />
                      Approve bot route
                    </button>
                    <button
                      className="correct"
                      type="button"
                      data-testid="learning-correct"
                      disabled={learningLoading || !selectedLearningItem.assistantMessageId}
                      onClick={() => submitLearningReview('correct')}
                    >
                      <PencilLine size={16} />
                      Correct route
                    </button>
                    <button
                      className="reject"
                      type="button"
                      data-testid="learning-reject"
                      disabled={learningLoading || !selectedLearningItem.assistantMessageId}
                      onClick={() => submitLearningReview('reject')}
                    >
                      <X size={16} />
                      Reject auto-learning
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="learning-detail-empty">
                <Gauge size={30} />
                <span>Select a learning signal</span>
              </div>
            )}
          </div>
        </div>
        {learningStatus && <div className="learning-message" role="status">{learningStatus}</div>}
      </section>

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
        <button disabled={busy}>Upload and Ingest</button>
        <button type="button" onClick={refreshDocuments}>Refresh Documents</button>
        <div className="compact-list">
          {documents.map((document) => (
            <span key={document.id}>{document.source_file_name} | {document.embedding_status} | {document.chunk_count} chunks</span>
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
            <span key={lead.id}>{lead.name} | {lead.phone} | {lead.normalized_intent ?? lead.interest_category ?? 'general'}</span>
          ))}
        </div>
      </div>

      <div className="panel leads-panel">
        <div className="activity-head">
          <Users size={20} />
          <div>
            <h2>Recent Leads</h2>
            <span>Source, language, intent, and status</span>
          </div>
        </div>
        <button type="button" onClick={refreshLeads}>Refresh Leads</button>
        {leadStatus && <small className="lead-status">{leadStatus}</small>}
        <div className="lead-table">
          {leads.slice(0, 12).map((lead) => (
            <article className="lead-card" key={lead.id}>
              <div>
                <strong>{lead.name || 'Unnamed lead'}</strong>
                <span>{lead.city || 'city not set'} | {lead.interest_category || 'general interest'}</span>
                <small>{leadMetaLine(lead)}</small>
              </div>
              <a href={`tel:${lead.phone}`} aria-label={`Call ${lead.phone}`}>
                <PhoneCall size={14} />
                {lead.phone}
              </a>
              <small>{lead.created_at ? new Date(lead.created_at).toLocaleString() : 'just now'}</small>
            </article>
          ))}
          {!leads.length && <p className="muted-note">No callback leads loaded yet.</p>}
        </div>
      </div>

      <form className="panel" onSubmit={uploadBusinessData}>
        <BarChart3 />
        <h2>Business Data</h2>
        <input type="file" name="file" />
        <select value={businessType} onChange={(event) => setBusinessType(event.target.value)}>
          <option value="sales">sales</option>
          <option value="stock">stock</option>
          <option value="kitty">savings scheme</option>
          <option value="customers">customers</option>
        </select>
        <button disabled={busy}>Import Business Data</button>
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

const learningFilterOptions: Array<{ id: LearningFilter; label: string }> = [
  { id: 'pending', label: 'Pending' },
  { id: 'review', label: 'Model review' },
  { id: 'disagree', label: 'Disagreements' },
  { id: 'trusted', label: 'Trusted' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'all', label: 'All' }
];

export function buildLearningReviewPayload(
  messageId: string,
  action: LearningReviewAction,
  correctedRoute: string,
  note: string
) {
  const cleanNote = note.trim();
  if (action === 'correct') {
    const route = correctedRoute.trim();
    if (!/^[a-z][a-z0-9_]{1,79}$/.test(route)) {
      throw new Error('Enter a valid corrected route such as gold_weight_estimate.');
    }
    return {
      messageId,
      decision: 'incorrect' as const,
      correctedRoute: route,
      ...(cleanNote ? { note: cleanNote } : {})
    };
  }
  return {
    messageId,
    decision: action === 'approve' ? ('correct' as const) : ('needs_update' as const),
    ...(cleanNote ? { note: cleanNote } : {})
  };
}

export function formatLearningPercent(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value * 100)}%` : 'n/a';
}

function formatPercent(value: number | null | undefined) {
  return formatLearningPercent(value);
}

function meterValue(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function shortModelId(value: string | null | undefined) {
  return value ? value.slice(0, 8) : 'None';
}

function learningFilterCount(dashboard: LearningReviewDashboard | null, filter: LearningFilter) {
  if (!dashboard) return 0;
  return filter === 'all' ? dashboard.counts.total : dashboard.counts[filter];
}

function learningStatusLabel(item: LearningReviewItem) {
  if (item.review) return 'Reviewed';
  if (item.ml.trustedForRetraining) return 'Trusted';
  if (item.ml.comparison === 'disagree') return 'Disagree';
  return 'Review';
}

function reviewDecisionLabel(decision: 'correct' | 'incorrect' | 'needs_update') {
  if (decision === 'correct') return 'Bot route approved';
  if (decision === 'incorrect') return 'Route corrected';
  return 'Excluded from auto-learning';
}

function formatLearningDate(value: string) {
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatGoldRate(value: number) {
  return `${new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(value)} per 10g`;
}

function formatInternalDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

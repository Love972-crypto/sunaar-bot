import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Coins,
  Eye,
  FileText,
  Gauge,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  LoaderCircle,
  Monitor,
  PackageOpen,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Smartphone,
  Store,
  Upload,
  X
} from 'lucide-react';
import { api } from '../api';
import { invalidateSiteContextCache } from '../site/SiteContext';

type MediaReference = {
  assetId?: string | null;
  src?: string | null;
  alt: string;
  width?: number | null;
  height?: number | null;
  focalX: number;
  focalY: number;
  focalMobileX?: number;
  focalMobileY?: number;
};

type PageContent = {
  title: string;
  isVisible: boolean;
  seo: {
    title: string;
    description: string;
    shareImage?: MediaReference | null;
    noIndex?: boolean;
    author?: string;
    reviewedAt?: string | null;
  };
  sections: Record<string, unknown>;
};

type CollectionContent = {
  slug: string;
  title: string;
  eyebrow: string;
  shortDescription: string;
  story: string;
  enquiryText: string;
  heroMode: 'wide' | 'portrait';
  hero: MediaReference;
  heroMobile?: MediaReference | null;
  gallery: Array<{
    id: string;
    name: string;
    category: string;
    description?: string;
    enquiryText: string;
    isVisible?: boolean;
    media: MediaReference;
    mobileMedia?: MediaReference | null;
  }>;
};

type StoreContent = {
  key: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  timing: string;
  email?: string | null;
  pincode?: string | null;
  directionsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

type AdminPage = {
  id: string;
  slug: string;
  title: string;
  draft: PageContent;
  published: PageContent;
  draftVersion: number;
  publishedVersion: number;
  changed: boolean;
  updatedAt: string;
};

type AdminCollection = {
  id: string;
  slug: string;
  title: string;
  displayOrder: number;
  isVisible: boolean;
  draft: CollectionContent;
  published: CollectionContent | null;
  draftVersion: number;
  publishedVersion: number;
  changed: boolean;
  updatedAt: string;
};

type AdminFact = {
  id: string;
  key: string;
  category: string;
  label: string;
  isPublic: boolean;
  sharedWithBot: boolean;
  draft: Record<string, unknown>;
  published: Record<string, unknown>;
  changed: boolean;
  updatedAt: string;
};

type AdminStore = {
  id: string;
  key: string;
  displayOrder: number;
  isVisible: boolean;
  draft: StoreContent;
  published: StoreContent | null;
  changed: boolean;
  updatedAt: string;
};

type AdminMedia = {
  id: string;
  originalName: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  altText: string;
  focalX: number;
  focalY: number;
  focalMobileX: number;
  focalMobileY: number;
  posterAssetId: string | null;
  url: string;
  thumbnailUrl: string | null;
  createdAt: string;
};

type ValidationReport = {
  valid: boolean;
  errors: number;
  warnings: number;
  checkedAt: string;
  issues: Array<{
    level: 'error' | 'warning';
    resourceType: string;
    resourceKey: string;
    field: string;
    message: string;
  }>;
};

type Publication = {
  id: string;
  version: number;
  kind: 'seed' | 'publish' | 'rollback';
  publishedAt: string;
  publisher: { name: string; email: string } | null;
  changeSummary: Record<string, unknown>;
  validation: ValidationReport;
  sourcePublicationId: string | null;
};

type AuditEntry = {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor: { name: string; email: string | null } | null;
};

type WebsiteAdminData = {
  capabilities: {
    canRead: boolean;
    canEditDrafts: boolean;
    canUploadMedia: boolean;
    canPublish: boolean;
    canRollback: boolean;
  };
  activePublicationId: string | null;
  hasUnpublishedChanges: boolean;
  pages: AdminPage[];
  collections: AdminCollection[];
  businessFacts: AdminFact[];
  stores: AdminStore[];
  media: AdminMedia[];
  publications: Publication[];
  auditTrail: AuditEntry[];
};

type DraftPreview = {
  snapshot: {
    version: number;
    publishedAt: string;
    pages: Record<string, PageContent>;
    collections: CollectionContent[];
    businessFacts: Record<string, Record<string, unknown>>;
    stores: StoreContent[];
  };
  validation: ValidationReport;
};

type AdminView =
  | 'dashboard'
  | 'pages'
  | 'collections'
  | 'media'
  | 'facts'
  | 'stores'
  | 'gold-rates'
  | 'publish'
  | 'history'
  | 'workspace';

const adminViews: Array<{ id: AdminView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pages', label: 'Website Pages', icon: FileText },
  { id: 'collections', label: 'Collections', icon: PackageOpen },
  { id: 'media', label: 'Media Library', icon: ImageIcon },
  { id: 'facts', label: 'Offers & Facts', icon: ShieldCheck },
  { id: 'stores', label: 'Stores & Contact', icon: Store },
  { id: 'gold-rates', label: 'Gold Rates', icon: Coins },
  { id: 'publish', label: 'Preview & Publish', icon: Eye },
  { id: 'history', label: 'Version History', icon: History },
  { id: 'workspace', label: 'Bot, Leads & Docs', icon: BookOpen }
];

export function WebsiteAdmin() {
  const [data, setData] = useState<WebsiteAdminData | null>(null);
  const [view, setView] = useState<AdminView>('dashboard');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [validation, setValidation] = useState<ValidationReport | null>(null);
  const [preview, setPreview] = useState<DraftPreview | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');

  async function refresh(nextMessage?: string) {
    setLoading(true);
    try {
      const value = await api<WebsiteAdminData>('/api/internal/website-admin');
      setData(value);
      if (nextMessage) setMessage(nextMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load Website Admin.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  function selectView(nextView: AdminView) {
    setView(nextView);
    setMessage('');
    if (nextView === 'gold-rates') scrollToInternalSection('gold-rate-admin-title');
    if (nextView === 'workspace') scrollToInternalSection('internal-intelligence-title');
  }

  async function validateDraft() {
    setMessage('Validating every draft and protected business fact...');
    try {
      const report = await api<ValidationReport>('/api/internal/website-admin/validate', { method: 'POST' });
      setValidation(report);
      setMessage(report.valid ? 'Validation passed. Draft is ready for owner publish.' : `${report.errors} blocking issue(s) found.`);
      return report;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Validation could not finish.');
      return null;
    }
  }

  async function loadPreview() {
    setMessage('Preparing draft preview...');
    try {
      const value = await api<DraftPreview>('/api/internal/website-admin/preview');
      setPreview(value);
      setValidation(value.validation);
      setMessage(value.validation.valid ? 'Draft preview is ready.' : 'Preview opened with blocking validation issues.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Draft preview could not load.');
    }
  }

  async function publish() {
    const report = await validateDraft();
    if (!report?.valid) return;
    if (!window.confirm('Publish all validated website drafts now? This will create a new rollback point.')) return;
    setLoading(true);
    setMessage('Publishing one atomic website version...');
    try {
      const result = await api<{ published: boolean; version: number }>('/api/internal/website-admin/publish', {
        method: 'POST'
      });
      invalidateSiteContextCache();
      await refresh(`Version ${result.version} published. The public website now reads this complete snapshot.`);
      setValidation(null);
      setPreview(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Publish failed. Public website was not changed.');
      setLoading(false);
    }
  }

  async function rollback(publication: Publication) {
    if (!window.confirm(`Restore version ${publication.version} as a new audited publication?`)) return;
    setLoading(true);
    try {
      const result = await api<{ rolledBack: boolean; version: number }>(
        `/api/internal/website-admin/publications/${publication.id}/rollback`,
        { method: 'POST' }
      );
      invalidateSiteContextCache();
      await refresh(`Version ${publication.version} restored as new version ${result.version}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Rollback failed.');
      setLoading(false);
    }
  }

  return (
    <section className="website-admin" aria-labelledby="website-admin-heading">
      <aside className="website-admin-nav">
        <header>
          <span><PanelLeft size={18} /></span>
          <div>
            <strong>Website Admin</strong>
            <small>Draft, preview, publish</small>
          </div>
        </header>
        <nav aria-label="Website Admin sections">
          {adminViews.map((item) => {
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                className={view === item.id ? 'active' : ''}
                onClick={() => selectView(item.id)}
              >
                <Icon size={17} /> <span>{item.label}</span> <ChevronRight size={14} />
              </button>
            );
          })}
        </nav>
        <div className={`website-admin-state ${data?.hasUnpublishedChanges ? 'is-draft' : 'is-live'}`}>
          <span aria-hidden="true" />
          <div>
            <strong>{data?.hasUnpublishedChanges ? 'Draft changes waiting' : 'Published content synced'}</strong>
            <small>{data?.capabilities.canPublish ? 'Owner publishing enabled' : data?.capabilities.canEditDrafts ? 'Draft editor access' : 'Read-only access'}</small>
          </div>
        </div>
      </aside>

      <div className="website-admin-main">
        <header className="website-admin-toolbar">
          <div>
            <p>Sunaar content control</p>
            <h2 id="website-admin-heading">{adminViews.find((item) => item.id === view)?.label}</h2>
          </div>
          <button type="button" className="icon-command" title="Refresh Website Admin" aria-label="Refresh Website Admin" onClick={() => refresh()} disabled={loading}>
            <RefreshCw size={17} className={loading ? 'spin' : ''} />
          </button>
        </header>

        {loading && !data ? (
          <div className="website-admin-loading"><LoaderCircle className="spin" size={24} /> Loading protected website content...</div>
        ) : null}

        {data && view === 'dashboard' ? <DashboardView data={data} setView={selectView} /> : null}
        {data && view === 'pages' ? <PagesView data={data} refresh={refresh} setMessage={setMessage} /> : null}
        {data && view === 'collections' ? <CollectionsView data={data} refresh={refresh} setMessage={setMessage} /> : null}
        {data && view === 'media' ? <MediaView data={data} refresh={refresh} setMessage={setMessage} /> : null}
        {data && view === 'facts' ? <FactsView data={data} refresh={refresh} setMessage={setMessage} /> : null}
        {data && view === 'stores' ? <StoresView data={data} refresh={refresh} setMessage={setMessage} /> : null}
        {data && view === 'gold-rates' ? (
          <JumpView
            icon={<Coins size={25} />}
            title="Verified gold-rate control stays in its audited editor"
            body="24kt, 22kt and 18kt rates already use the owner-only publisher shared by the website, Trust Lab and Sunaar Bot."
            button="Open gold-rate editor"
            onClick={() => scrollToInternalSection('gold-rate-admin-title')}
          />
        ) : null}
        {data && view === 'workspace' ? (
          <JumpView
            icon={<BookOpen size={25} />}
            title="Existing operations workspace remains available"
            body="Internal Intelligence, Learning Review, Leads, Documents and chat history stay intact below Website Admin."
            button="Open operations workspace"
            onClick={() => scrollToInternalSection('internal-intelligence-title')}
          />
        ) : null}
        {data && view === 'publish' ? (
          <PublishView
            data={data}
            validation={validation}
            preview={preview}
            previewViewport={previewViewport}
            setPreviewViewport={setPreviewViewport}
            loadPreview={loadPreview}
            validateDraft={validateDraft}
            publish={publish}
          />
        ) : null}
        {data && view === 'history' ? <HistoryView data={data} rollback={rollback} /> : null}

        {message ? <div className="website-admin-message" role="status">{message}</div> : null}
      </div>
    </section>
  );
}

function DashboardView({ data, setView }: { data: WebsiteAdminData; setView: (view: AdminView) => void }) {
  const changed = [
    ...data.pages.filter((item) => item.changed).map((item) => `Page: ${item.title}`),
    ...data.collections.filter((item) => item.changed).map((item) => `Collection: ${item.title}`),
    ...data.businessFacts.filter((item) => item.changed).map((item) => `Fact: ${item.label}`),
    ...data.stores.filter((item) => item.changed).map((item) => `Store: ${item.draft.name}`)
  ];
  const latest = data.publications[0];
  return (
    <div className="website-admin-dashboard">
      <div className="website-admin-metrics">
        <Metric label="Published version" value={latest ? `v${latest.version}` : 'None'} detail={latest ? formatDate(latest.publishedAt) : 'No release yet'} />
        <Metric label="Draft changes" value={String(changed.length)} detail={changed.length ? 'Waiting for validation' : 'Everything is synced'} />
        <Metric label="Media assets" value={String(data.media.length)} detail="Persistent library" />
        <Metric label="Visible showrooms" value={String(data.stores.filter((store) => store.isVisible).length)} detail="Shared canonical records" />
      </div>
      <section className="website-admin-band">
        <div>
          <p className="admin-kicker">Release control</p>
          <h3>{changed.length ? 'Review the pending website changes.' : 'The public website matches its published snapshot.'}</h3>
          <p>Draft edits stay private until an owner validates and publishes one complete version.</p>
        </div>
        <button type="button" onClick={() => setView(changed.length ? 'publish' : 'pages')}>
          {changed.length ? <Eye size={17} /> : <Settings2 size={17} />}
          {changed.length ? 'Review draft' : 'Edit content'}
        </button>
      </section>
      <section className="website-admin-change-list">
        <header><h3>Pending changes</h3><span>{changed.length}</span></header>
        {changed.length ? changed.map((item) => <p key={item}><span aria-hidden="true" />{item}</p>) : <div className="empty-admin-state"><CheckCircle2 size={24} /> No unpublished changes.</div>}
      </section>
    </div>
  );
}

function PagesView({ data, refresh, setMessage }: { data: WebsiteAdminData; refresh: (message?: string) => Promise<void>; setMessage: (message: string) => void }) {
  const [selectedSlug, setSelectedSlug] = useState(data.pages[0]?.slug ?? 'home');
  const selected = data.pages.find((page) => page.slug === selectedSlug) ?? data.pages[0];
  const [draft, setDraft] = useState<PageContent | null>(() => clone(selected?.draft ?? null));
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(clone(selected?.draft ?? null)), [selected?.id, selected?.draftVersion]);
  useBeforeUnload(Boolean(selected && draft && !sameDraft(draft, selected.draft)));
  if (!selected || !draft) return <EmptyView label="No website pages are configured." />;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || !selected) return;
    const pageDraft = draft;
    setSaving(true);
    try {
      await api(`/api/internal/website-admin/pages/${selected.slug}`, { method: 'PUT', body: JSON.stringify(pageDraft) });
      await refresh(`${pageDraft.title} saved as a private draft.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Page draft could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="website-admin-editor-layout">
      <ResourceList
        items={data.pages.map((page) => ({ id: page.slug, label: page.title, changed: page.changed, meta: `v${page.draftVersion}` }))}
        selectedId={selected.slug}
        onSelect={setSelectedSlug}
      />
      <form className="website-admin-form" onSubmit={save}>
        <EditorHead title={selected.title} changed={selected.changed} version={selected.draftVersion} />
        <div className="admin-form-grid">
          <Field label="Page title"><input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <ToggleField label="Visible on website" checked={draft.isVisible} onChange={(checked) => setDraft({ ...draft, isVisible: checked })} disabled={!data.capabilities.canEditDrafts} />
          <Field label="SEO title"><input value={draft.seo.title} maxLength={160} onChange={(event) => setDraft({ ...draft, seo: { ...draft.seo, title: event.target.value } })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="SEO description" wide><textarea value={draft.seo.description} maxLength={500} onChange={(event) => setDraft({ ...draft, seo: { ...draft.seo, description: event.target.value } })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Content author"><input value={draft.seo.author ?? ''} maxLength={160} placeholder="Sunaar The Jeweller" onChange={(event) => setDraft({ ...draft, seo: { ...draft.seo, author: event.target.value || undefined } })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Last reviewed"><input type="date" value={draft.seo.reviewedAt ?? ''} onChange={(event) => setDraft({ ...draft, seo: { ...draft.seo, reviewedAt: event.target.value || null } })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <ToggleField label="Exclude from search indexing" checked={draft.seo.noIndex ?? false} onChange={(checked) => setDraft({ ...draft, seo: { ...draft.seo, noIndex: checked } })} disabled={!data.capabilities.canEditDrafts} />
        </div>
        {draft.seo.shareImage ? (
          <MediaReferenceEditor
            label="Search and social share image"
            value={draft.seo.shareImage}
            media={data.media.filter((asset) => asset.mediaType === 'image')}
            disabled={!data.capabilities.canEditDrafts}
            onChange={(shareImage) => setDraft({ ...draft, seo: { ...draft.seo, shareImage } })}
          />
        ) : (
          <section className="media-reference-editor is-empty-reference">
            <header>
              <div><p className="admin-kicker">Search and social share image</p><h4>No dedicated share image</h4></div>
              <button
                type="button"
                onClick={() => {
                  const asset = data.media.find((item) => item.mediaType === 'image');
                  if (asset) setDraft({ ...draft, seo: { ...draft.seo, shareImage: mediaReference(asset) } });
                }}
                disabled={!data.capabilities.canEditDrafts || !data.media.some((item) => item.mediaType === 'image')}
              >
                <Plus size={15} /> Select image
              </button>
            </header>
          </section>
        )}
        <section className="admin-content-fields">
          <header><div><p className="admin-kicker">Page content</p><h3>Text, links and media</h3></div><small>Layout and animation code remain protected.</small></header>
          <RecursiveFields
            value={draft.sections}
            media={data.media}
            disabled={!data.capabilities.canEditDrafts}
            onChange={(sections) => setDraft({ ...draft, sections: sections as Record<string, unknown> })}
          />
        </section>
        <FormActions canSave={data.capabilities.canEditDrafts} saving={saving} />
      </form>
    </div>
  );
}

function CollectionsView({ data, refresh, setMessage }: { data: WebsiteAdminData; refresh: (message?: string) => Promise<void>; setMessage: (message: string) => void }) {
  const [selectedSlug, setSelectedSlug] = useState(data.collections[0]?.slug ?? '');
  const [creating, setCreating] = useState(false);
  const selected = creating ? null : data.collections.find((collection) => collection.slug === selectedSlug) ?? data.collections[0];
  const [draft, setDraft] = useState<CollectionContent | null>(() => clone(selected?.draft ?? null));
  const [displayOrder, setDisplayOrder] = useState(selected?.displayOrder ?? 0);
  const [displayOrderDraft, setDisplayOrderDraft] = useState(String(selected?.displayOrder ?? 0));
  const [isVisible, setIsVisible] = useState(selected?.isVisible ?? true);
  const [saving, setSaving] = useState(false);
  const [selectedPieceId, setSelectedPieceId] = useState(selected?.draft.gallery[0]?.id ?? '');

  useEffect(() => {
    if (creating) return;
    setDraft(clone(selected?.draft ?? null));
    setDisplayOrder(selected?.displayOrder ?? 0);
    setDisplayOrderDraft(String(selected?.displayOrder ?? 0));
    setIsVisible(selected?.isVisible ?? true);
    setSelectedPieceId(selected?.draft.gallery[0]?.id ?? '');
  }, [creating, selected?.id, selected?.draftVersion]);
  useBeforeUnload(Boolean(
    creating
    || (selected && (
      !sameDraft(draft, selected.draft)
      || displayOrderDraft !== String(selected.displayOrder)
      || isVisible !== selected.isVisible
    ))
  ));
  if (!draft) return <EmptyView label="No collections are configured." />;

  function startCreate() {
    const template = newCollectionTemplate(data);
    if (!template) return;
    setCreating(true);
    setDraft(template);
    const nextDisplayOrder = Math.max(-1, ...data.collections.map((item) => item.displayOrder)) + 1;
    setDisplayOrder(nextDisplayOrder);
    setDisplayOrderDraft(String(nextDisplayOrder));
    setIsVisible(false);
    setSelectedPieceId('');
  }

  function selectCollection(slug: string) {
    setCreating(false);
    setSelectedSlug(slug);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const collectionDraft = normalizeCollectionDeviceMedia(draft);
    setDraft(collectionDraft);
    const nextDisplayOrder = normalizeIntegerDraft(displayOrderDraft, displayOrder);
    setDisplayOrder(nextDisplayOrder);
    setDisplayOrderDraft(String(nextDisplayOrder));
    setSaving(true);
    try {
      if (!creating && !selected) return;
      await api(creating ? '/api/internal/website-admin/collections' : `/api/internal/website-admin/collections/${selected!.slug}`, {
        method: creating ? 'POST' : 'PUT',
        body: JSON.stringify({ content: collectionDraft, displayOrder: nextDisplayOrder, isVisible })
      });
      await refresh(`${collectionDraft.title} saved as a private draft.`);
      setSelectedSlug(collectionDraft.slug);
      setCreating(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Collection draft could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  function movePiece(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= draft!.gallery.length) return;
    const gallery = [...draft!.gallery];
    const currentPiece = gallery[index];
    const nextPiece = gallery[nextIndex];
    if (!currentPiece || !nextPiece) return;
    gallery[index] = nextPiece;
    gallery[nextIndex] = currentPiece;
    setDraft({ ...draft!, gallery });
  }

  function addPiece() {
    if (!draft) return;
    const collectionDraft = draft;
    const pieceId = `${collectionDraft.slug}-${Date.now()}`;
    setDraft({
      ...collectionDraft,
      gallery: [
        ...collectionDraft.gallery,
        {
          id: pieceId,
          name: 'New jewellery product',
          category: collectionDraft.title,
          description: '',
          enquiryText: `${collectionDraft.title} collection ka yeh design showroom me dekhna hai`,
          isVisible: true,
          media: clone(collectionDraft.hero),
          mobileMedia: clone(collectionDraft.heroMobile ?? null)
        }
      ]
    });
    setSelectedPieceId(pieceId);
  }

  function updatePiece(index: number, change: Partial<CollectionContent['gallery'][number]>) {
    if (!draft) return;
    setDraft({
      ...draft,
      gallery: draft.gallery.map((item, itemIndex) => itemIndex === index ? { ...item, ...change } : item)
    });
  }

  function removePiece(index: number) {
    if (!draft) return;
    const piece = draft.gallery[index];
    if (!piece || !window.confirm(`Remove ${piece.name} from this collection draft?`)) return;
    const gallery = draft.gallery.filter((_, itemIndex) => itemIndex !== index);
    setDraft({ ...draft, gallery });
    if (selectedPieceId === piece.id) setSelectedPieceId(gallery[Math.min(index, gallery.length - 1)]?.id ?? '');
  }

  const selectedPieceIndex = draft.gallery.findIndex((piece) => piece.id === selectedPieceId);
  const selectedPiece = selectedPieceIndex >= 0 ? draft.gallery[selectedPieceIndex] : null;

  return (
    <div className="website-admin-editor-layout">
      <div className="website-resource-stack">
        <button type="button" className="website-admin-add-button" onClick={startCreate} disabled={!data.capabilities.canEditDrafts}><Plus size={15} /> New collection</button>
        <ResourceList
          items={data.collections.map((collection) => ({ id: collection.slug, label: collection.title, changed: collection.changed, meta: collection.isVisible ? 'Visible' : 'Hidden' }))}
          selectedId={creating ? '' : selected?.slug ?? ''}
          onSelect={selectCollection}
        />
      </div>
      <form className="website-admin-form" onSubmit={save}>
        <EditorHead title={creating ? 'New collection' : selected?.title ?? draft.title} changed={creating || Boolean(selected?.changed)} version={selected?.draftVersion} />
        <div className="admin-form-grid">
          {creating ? <Field label="URL slug"><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: slugify(event.target.value) })} disabled={!data.capabilities.canEditDrafts} /></Field> : null}
          <Field label="Collection name"><input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Eyebrow"><input value={draft.eyebrow} onChange={(event) => setDraft({ ...draft, eyebrow: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Short description" wide><textarea value={draft.shortDescription} onChange={(event) => setDraft({ ...draft, shortDescription: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Collection story" wide><textarea rows={5} value={draft.story} onChange={(event) => setDraft({ ...draft, story: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Bot enquiry text" wide><input value={draft.enquiryText} onChange={(event) => setDraft({ ...draft, enquiryText: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Display order"><input type="number" min={0} value={displayOrderDraft} onChange={(event) => setDisplayOrderDraft(event.target.value)} onBlur={() => { const next = normalizeIntegerDraft(displayOrderDraft, displayOrder); setDisplayOrder(next); setDisplayOrderDraft(String(next)); }} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Hero shape"><select value={draft.heroMode} onChange={(event) => setDraft({ ...draft, heroMode: event.target.value as 'wide' | 'portrait' })} disabled={!data.capabilities.canEditDrafts}><option value="wide">Wide editorial</option><option value="portrait">Portrait editorial</option></select></Field>
          <ToggleField label="Visible on website" checked={isVisible} onChange={setIsVisible} disabled={!data.capabilities.canEditDrafts} />
        </div>
        <DeviceMediaPairEditor
          label="Collection cover"
          help="Upload the wide PC image and a separate phone image. The collection text stays shared on every device."
          desktop={draft.hero}
          mobile={draft.heroMobile ?? null}
          media={data.media}
          disabled={!data.capabilities.canEditDrafts}
          refresh={refresh}
          setMessage={setMessage}
          onChange={({ desktop, mobile }) => setDraft({ ...draft, hero: desktop, heroMobile: mobile })}
        />
        <section className="collection-gallery-editor">
          <header>
            <div><p className="admin-kicker">Products</p><h3>{draft.gallery.length} products in this collection</h3><small>Add product details once, then choose a PC and phone image.</small></div>
            <button type="button" onClick={addPiece} disabled={!data.capabilities.canEditDrafts}><Plus size={16} /> Add product</button>
          </header>
          <div className="collection-product-workspace">
            <div className="collection-product-list" aria-label="Collection products">
              {draft.gallery.map((piece, index) => (
                <article key={piece.id} className={piece.id === selectedPieceId ? 'active' : ''}>
                  <button type="button" className="collection-product-select" onClick={() => setSelectedPieceId(piece.id)}>
                    <img src={resolveMediaUrl(piece.media, data.media)} alt="" style={{ objectPosition: `${piece.media.focalX * 100}% ${piece.media.focalY * 100}%` }} />
                    <span><strong>{piece.name}</strong><small>{piece.category} | {piece.isVisible === false ? 'Hidden' : 'Visible'}</small></span>
                    <ChevronRight size={15} />
                  </button>
                  <div className="gallery-order-actions">
                    <button type="button" title="Move product up" aria-label={`Move ${piece.name} up`} onClick={() => movePiece(index, -1)} disabled={!data.capabilities.canEditDrafts || index === 0}><ArrowUp size={15} /></button>
                    <button type="button" title="Move product down" aria-label={`Move ${piece.name} down`} onClick={() => movePiece(index, 1)} disabled={!data.capabilities.canEditDrafts || index === draft.gallery.length - 1}><ArrowDown size={15} /></button>
                    <button type="button" title="Remove product" aria-label={`Remove ${piece.name}`} onClick={() => removePiece(index)} disabled={!data.capabilities.canEditDrafts}><X size={15} /></button>
                  </div>
                </article>
              ))}
              {!draft.gallery.length ? <EmptyView label="No products yet. Select Add product to create the first one." /> : null}
            </div>
            {selectedPiece ? (
              <div className="collection-product-editor">
                <header><div><p className="admin-kicker">Product details</p><h4>{selectedPiece.name}</h4></div><span>Product {selectedPieceIndex + 1} of {draft.gallery.length}</span></header>
                <div className="admin-form-grid">
                  <Field label="Product name"><input required value={selectedPiece.name} onChange={(event) => updatePiece(selectedPieceIndex, { name: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
                  <Field label="Category"><input required value={selectedPiece.category} onChange={(event) => updatePiece(selectedPieceIndex, { category: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
                  <Field label="Product description (same on PC and phone)" wide><textarea rows={3} value={selectedPiece.description ?? ''} onChange={(event) => updatePiece(selectedPieceIndex, { description: event.target.value })} placeholder="Describe the design, finish and occasion without claiming live stock or price." disabled={!data.capabilities.canEditDrafts} /></Field>
                  <Field label="Bot enquiry message" wide><input required value={selectedPiece.enquiryText} onChange={(event) => updatePiece(selectedPieceIndex, { enquiryText: event.target.value })} disabled={!data.capabilities.canEditDrafts} /></Field>
                  <ToggleField label="Show this product on website" checked={selectedPiece.isVisible !== false} onChange={(checked) => updatePiece(selectedPieceIndex, { isVisible: checked })} disabled={!data.capabilities.canEditDrafts} />
                </div>
                <DeviceMediaPairEditor
                  label="Product photography"
                  help="PC and phone images may be framed differently. Product name, category, description and enquiry stay the same."
                  desktop={selectedPiece.media}
                  mobile={selectedPiece.mobileMedia ?? null}
                  media={data.media}
                  disabled={!data.capabilities.canEditDrafts}
                  refresh={refresh}
                  setMessage={setMessage}
                  onChange={({ desktop, mobile }) => updatePiece(selectedPieceIndex, { media: desktop, mobileMedia: mobile })}
                />
              </div>
            ) : null}
          </div>
        </section>
        <FormActions canSave={data.capabilities.canEditDrafts} saving={saving} />
      </form>
    </div>
  );
}

function MediaView({ data, refresh, setMessage }: { data: WebsiteAdminData; refresh: (message?: string) => Promise<void>; setMessage: (message: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [altText, setAltText] = useState('');
  const [focalX, setFocalX] = useState(0.5);
  const [focalY, setFocalY] = useState(0.5);
  const [focalMobileX, setFocalMobileX] = useState(0.5);
  const [focalMobileY, setFocalMobileY] = useState(0.5);
  const [posterAssetId, setPosterAssetId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedMediaId, setSelectedMediaId] = useState(data.media[0]?.id ?? '');
  const selectedMedia = data.media.find((asset) => asset.id === selectedMediaId) ?? null;
  const [editAltText, setEditAltText] = useState(selectedMedia?.altText ?? '');
  const [editFocalX, setEditFocalX] = useState(selectedMedia?.focalX ?? 0.5);
  const [editFocalY, setEditFocalY] = useState(selectedMedia?.focalY ?? 0.5);
  const [editFocalMobileX, setEditFocalMobileX] = useState(selectedMedia?.focalMobileX ?? selectedMedia?.focalX ?? 0.5);
  const [editFocalMobileY, setEditFocalMobileY] = useState(selectedMedia?.focalMobileY ?? selectedMedia?.focalY ?? 0.5);
  const [editPosterAssetId, setEditPosterAssetId] = useState(selectedMedia?.posterAssetId ?? '');
  const [savingMetadata, setSavingMetadata] = useState(false);

  useEffect(() => {
    setEditAltText(selectedMedia?.altText ?? '');
    setEditFocalX(selectedMedia?.focalX ?? 0.5);
    setEditFocalY(selectedMedia?.focalY ?? 0.5);
    setEditFocalMobileX(selectedMedia?.focalMobileX ?? selectedMedia?.focalX ?? 0.5);
    setEditFocalMobileY(selectedMedia?.focalMobileY ?? selectedMedia?.focalY ?? 0.5);
    setEditPosterAssetId(selectedMedia?.posterAssetId ?? '');
  }, [selectedMedia?.id, selectedMedia?.altText, selectedMedia?.focalX, selectedMedia?.focalY, selectedMedia?.focalMobileX, selectedMedia?.focalMobileY, selectedMedia?.posterAssetId]);
  useBeforeUnload(Boolean(
    file
    || altText
    || posterAssetId
    || focalX !== 0.5
    || focalY !== 0.5
    || focalMobileX !== 0.5
    || focalMobileY !== 0.5
    || (selectedMedia && (
      editAltText !== selectedMedia.altText
      || editFocalX !== selectedMedia.focalX
      || editFocalY !== selectedMedia.focalY
      || editFocalMobileX !== selectedMedia.focalMobileX
      || editFocalMobileY !== selectedMedia.focalMobileY
      || editPosterAssetId !== (selectedMedia.posterAssetId ?? '')
    ))
  ));

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.set('file', file);
      body.set('altText', altText);
      body.set('focalX', String(focalX));
      body.set('focalY', String(focalY));
      body.set('focalMobileX', String(focalMobileX));
      body.set('focalMobileY', String(focalMobileY));
      if (file.type.startsWith('video/') && posterAssetId) body.set('posterAssetId', posterAssetId);
      const result = await api<{ duplicate: boolean }>('/api/internal/website-admin/media', { method: 'POST', body });
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setAltText('');
      setPosterAssetId('');
      await refresh(result.duplicate ? 'This media already existed; the existing safe asset was reused.' : 'Media uploaded and optimized. It remains private until referenced and published.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Media upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function deactivate(asset: AdminMedia) {
    if (!window.confirm(`Remove ${asset.originalName} from the active media library?`)) return;
    try {
      await api(`/api/internal/website-admin/media/${asset.id}`, { method: 'DELETE' });
      await refresh('Unused media was deactivated. Published files were not touched.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Media could not be deactivated.');
    }
  }

  async function saveMetadata(event: FormEvent) {
    event.preventDefault();
    if (!selectedMedia) return;
    setSavingMetadata(true);
    try {
      await api(`/api/internal/website-admin/media/${selectedMedia.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          altText: editAltText,
          focalX: editFocalX,
          focalY: editFocalY,
          focalMobileX: editFocalMobileX,
          focalMobileY: editFocalMobileY,
          posterAssetId: selectedMedia.mediaType === 'video' ? editPosterAssetId || null : null
        })
      });
      await refresh(`${selectedMedia.originalName} metadata saved.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Media details could not be saved.');
    } finally {
      setSavingMetadata(false);
    }
  }

  return (
    <div className="media-admin-view">
      <form className="media-upload-panel" onSubmit={upload}>
        <div><p className="admin-kicker">Secure upload</p><h3>Add an image or video</h3><p>JPEG, PNG, WebP, MP4 or WebM. Images receive optimized WebP and thumbnail versions automatically.</p></div>
        <Field label="Choose media" wide><input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} disabled={!data.capabilities.canUploadMedia} /></Field>
        <Field label="Accessible description" wide><textarea value={altText} onChange={(event) => setAltText(event.target.value)} placeholder="Describe what the customer can see" disabled={!data.capabilities.canUploadMedia} /></Field>
        {file?.type.startsWith('video/') ? <Field label="Video poster"><select required value={posterAssetId} onChange={(event) => setPosterAssetId(event.target.value)} disabled={!data.capabilities.canUploadMedia}><option value="">Select an image poster</option>{data.media.filter((asset) => asset.mediaType === 'image').map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></Field> : null}
        <div className="focal-control"><label>Desktop horizontal focus <span>{Math.round(focalX * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={focalX} onChange={(event) => setFocalX(Number(event.target.value))} /></div>
        <div className="focal-control"><label>Desktop vertical focus <span>{Math.round(focalY * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={focalY} onChange={(event) => setFocalY(Number(event.target.value))} /></div>
        <div className="focal-control"><label>Mobile horizontal focus <span>{Math.round(focalMobileX * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={focalMobileX} onChange={(event) => setFocalMobileX(Number(event.target.value))} /></div>
        <div className="focal-control"><label>Mobile vertical focus <span>{Math.round(focalMobileY * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={focalMobileY} onChange={(event) => setFocalMobileY(Number(event.target.value))} /></div>
        <button type="submit" disabled={!file || uploading || !data.capabilities.canUploadMedia}>{uploading ? <LoaderCircle className="spin" size={17} /> : <Upload size={17} />} Upload safely</button>
      </form>
      {selectedMedia ? (
        <form className="media-metadata-panel" onSubmit={saveMetadata}>
          <div className="media-metadata-preview">{selectedMedia.mediaType === 'image' ? <img src={selectedMedia.thumbnailUrl ?? selectedMedia.url} alt={selectedMedia.altText} style={{ objectPosition: `${editFocalX * 100}% ${editFocalY * 100}%` }} /> : <video src={selectedMedia.url} muted controls preload="metadata" />}</div>
          <div className="media-metadata-fields">
            <div><p className="admin-kicker">Edit media</p><h3>{selectedMedia.originalName}</h3></div>
            <Field label="Accessible description" wide><textarea required={selectedMedia.mediaType === 'image'} value={editAltText} onChange={(event) => setEditAltText(event.target.value)} disabled={!data.capabilities.canUploadMedia} /></Field>
            {selectedMedia.mediaType === 'video' ? <Field label="Video poster" wide><select required value={editPosterAssetId} onChange={(event) => setEditPosterAssetId(event.target.value)} disabled={!data.capabilities.canUploadMedia}><option value="">Select an image poster</option>{data.media.filter((asset) => asset.mediaType === 'image').map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></Field> : null}
            <div className="focal-control"><label>Desktop horizontal focus <span>{Math.round(editFocalX * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={editFocalX} onChange={(event) => setEditFocalX(Number(event.target.value))} disabled={!data.capabilities.canUploadMedia} /></div>
            <div className="focal-control"><label>Desktop vertical focus <span>{Math.round(editFocalY * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={editFocalY} onChange={(event) => setEditFocalY(Number(event.target.value))} disabled={!data.capabilities.canUploadMedia} /></div>
            <div className="focal-control"><label>Mobile horizontal focus <span>{Math.round(editFocalMobileX * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={editFocalMobileX} onChange={(event) => setEditFocalMobileX(Number(event.target.value))} disabled={!data.capabilities.canUploadMedia} /></div>
            <div className="focal-control"><label>Mobile vertical focus <span>{Math.round(editFocalMobileY * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={editFocalMobileY} onChange={(event) => setEditFocalMobileY(Number(event.target.value))} disabled={!data.capabilities.canUploadMedia} /></div>
            <button type="submit" disabled={!data.capabilities.canUploadMedia || savingMetadata}>{savingMetadata ? <LoaderCircle className="spin" size={17} /> : <Save size={17} />} Save media details</button>
          </div>
        </form>
      ) : null}
      <section className="media-library-grid" aria-label="Website media library">
        {data.media.map((asset) => (
          <article key={asset.id}>
            <div className="media-library-preview">
              {asset.mediaType === 'image' ? <img src={asset.thumbnailUrl ?? asset.url} alt={asset.altText} style={{ objectPosition: `${asset.focalX * 100}% ${asset.focalY * 100}%` }} /> : <video src={asset.url} muted preload="metadata" />}
              <span>{asset.mediaType}</span>
            </div>
            <div><strong>{asset.originalName}</strong><small>{formatBytes(asset.byteSize)}{asset.width && asset.height ? ` | ${asset.width} x ${asset.height}` : ''}</small><p>{asset.altText || 'No description'}</p></div>
            <div className="media-library-actions"><button type="button" title="Edit media" aria-label={`Edit ${asset.originalName}`} onClick={() => setSelectedMediaId(asset.id)}><Pencil size={15} /></button><button type="button" title="Deactivate media" aria-label={`Deactivate ${asset.originalName}`} onClick={() => deactivate(asset)} disabled={!data.capabilities.canUploadMedia}><X size={15} /></button></div>
          </article>
        ))}
        {!data.media.length ? <EmptyView label="Upload the first persistent website asset." /> : null}
      </section>
    </div>
  );
}

function FactsView({ data, refresh, setMessage }: { data: WebsiteAdminData; refresh: (message?: string) => Promise<void>; setMessage: (message: string) => void }) {
  const [selectedKey, setSelectedKey] = useState(data.businessFacts[0]?.key ?? '');
  const selected = data.businessFacts.find((fact) => fact.key === selectedKey) ?? data.businessFacts[0];
  const [draft, setDraft] = useState<Record<string, unknown>>(() => clone(selected?.draft ?? {}));
  const [label, setLabel] = useState(selected?.label ?? '');
  const [isPublic, setIsPublic] = useState(selected?.isPublic ?? true);
  const [sharedWithBot, setSharedWithBot] = useState(selected?.sharedWithBot ?? false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft(clone(selected?.draft ?? {}));
    setLabel(selected?.label ?? '');
    setIsPublic(selected?.isPublic ?? true);
    setSharedWithBot(selected?.sharedWithBot ?? false);
  }, [selected?.id, selected?.updatedAt]);
  useBeforeUnload(Boolean(selected && (
    !sameDraft(draft, selected.draft)
    || label !== selected.label
    || isPublic !== selected.isPublic
    || sharedWithBot !== selected.sharedWithBot
  )));
  if (!selected) return <EmptyView label="No business facts are configured." />;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await api(`/api/internal/website-admin/business-facts/${encodeURIComponent(selected.key)}`, {
        method: 'PUT',
        body: JSON.stringify({ label, category: selected.category, value: draft, isPublic, sharedWithBot })
      });
      await refresh(`${label} saved as a private draft. Protected facts will be checked before publish.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Business fact draft could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="website-admin-editor-layout">
      <ResourceList items={data.businessFacts.map((fact) => ({ id: fact.key, label: fact.label, changed: fact.changed, meta: fact.sharedWithBot ? 'Website + bot' : 'Website' }))} selectedId={selected.key} onSelect={setSelectedKey} />
      <form className="website-admin-form" onSubmit={save}>
        <EditorHead title={selected.label} changed={selected.changed} />
        <div className="admin-form-grid">
          <Field label="Display label"><input value={label} onChange={(event) => setLabel(event.target.value)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <ToggleField label="Public fact" checked={isPublic} onChange={setIsPublic} disabled={!data.capabilities.canEditDrafts} />
          <ToggleField label="Share with Sunaar Bot" checked={sharedWithBot} onChange={setSharedWithBot} disabled={!data.capabilities.canEditDrafts} />
        </div>
        <section className="admin-content-fields"><header><div><p className="admin-kicker">Verified value</p><h3>{selected.key}</h3></div><small>Critical rates, policies and contacts are locked by publish validation.</small></header><RecursiveFields value={draft} media={data.media} disabled={!data.capabilities.canEditDrafts} onChange={(value) => setDraft(value as Record<string, unknown>)} /></section>
        <FormActions canSave={data.capabilities.canEditDrafts} saving={saving} />
      </form>
    </div>
  );
}

function StoresView({ data, refresh, setMessage }: { data: WebsiteAdminData; refresh: (message?: string) => Promise<void>; setMessage: (message: string) => void }) {
  const [selectedKey, setSelectedKey] = useState(data.stores[0]?.key ?? '');
  const [creating, setCreating] = useState(false);
  const selected = creating ? null : data.stores.find((store) => store.key === selectedKey) ?? data.stores[0];
  const [draft, setDraft] = useState<StoreContent | null>(() => clone(selected?.draft ?? null));
  const [displayOrder, setDisplayOrder] = useState(selected?.displayOrder ?? 0);
  const [displayOrderDraft, setDisplayOrderDraft] = useState(String(selected?.displayOrder ?? 0));
  const [isVisible, setIsVisible] = useState(selected?.isVisible ?? true);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (creating) return;
    setDraft(clone(selected?.draft ?? null));
    setDisplayOrder(selected?.displayOrder ?? 0);
    setDisplayOrderDraft(String(selected?.displayOrder ?? 0));
    setIsVisible(selected?.isVisible ?? true);
  }, [creating, selected?.id, selected?.updatedAt]);
  useBeforeUnload(Boolean(
    creating
    || (selected && (
      !sameDraft(draft, selected.draft)
      || displayOrderDraft !== String(selected.displayOrder)
      || isVisible !== selected.isVisible
    ))
  ));
  if (!draft) return <EmptyView label="No showrooms are configured." />;

  function startCreate() {
    setCreating(true);
    setDraft(newStoreTemplate());
    const nextDisplayOrder = Math.max(-1, ...data.stores.map((item) => item.displayOrder)) + 1;
    setDisplayOrder(nextDisplayOrder);
    setDisplayOrderDraft(String(nextDisplayOrder));
    setIsVisible(false);
  }

  function selectStore(key: string) {
    setCreating(false);
    setSelectedKey(key);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const storeDraft = draft;
    const nextDisplayOrder = normalizeIntegerDraft(displayOrderDraft, displayOrder);
    setDisplayOrder(nextDisplayOrder);
    setDisplayOrderDraft(String(nextDisplayOrder));
    setSaving(true);
    try {
      if (!creating && !selected) return;
      await api(creating ? '/api/internal/website-admin/stores' : `/api/internal/website-admin/stores/${selected!.key}`, {
        method: creating ? 'POST' : 'PUT',
        body: JSON.stringify({ content: storeDraft, displayOrder: nextDisplayOrder, isVisible })
      });
      await refresh(`${storeDraft.name} saved as a private draft. Bot routing checks will run before publish.`);
      setSelectedKey(storeDraft.key);
      setCreating(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Showroom draft could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const set = <K extends keyof StoreContent>(key: K, value: StoreContent[K]) => setDraft({ ...draft, [key]: value });
  return (
    <div className="website-admin-editor-layout">
      <div className="website-resource-stack">
        <button type="button" className="website-admin-add-button" onClick={startCreate} disabled={!data.capabilities.canEditDrafts}><Plus size={15} /> New showroom</button>
        <ResourceList items={data.stores.map((store) => ({ id: store.key, label: store.draft.name, changed: store.changed, meta: store.isVisible ? store.draft.city : 'Hidden' }))} selectedId={creating ? '' : selected?.key ?? ''} onSelect={selectStore} />
      </div>
      <form className="website-admin-form" onSubmit={save}>
        <EditorHead title={creating ? 'New showroom' : selected?.draft.name ?? draft.name} changed={creating || Boolean(selected?.changed)} />
        <div className="admin-form-grid">
          {creating ? <Field label="Store key"><input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={draft.key} onChange={(event) => set('key', slugify(event.target.value))} disabled={!data.capabilities.canEditDrafts} /></Field> : null}
          <Field label="Showroom name"><input required value={draft.name} onChange={(event) => set('name', event.target.value)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="City"><input required value={draft.city} onChange={(event) => set('city', event.target.value)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Address" wide><textarea required rows={4} value={draft.address} onChange={(event) => set('address', event.target.value)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Phone"><input required value={draft.phone} onChange={(event) => set('phone', event.target.value)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Email"><input type="email" value={draft.email ?? ''} onChange={(event) => set('email', event.target.value || null)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Timing"><input required value={draft.timing} onChange={(event) => set('timing', event.target.value)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Pincode"><input inputMode="numeric" maxLength={6} value={draft.pincode ?? ''} onChange={(event) => set('pincode', event.target.value.replace(/\D/g, '').slice(0, 6) || null)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Directions link"><input value={draft.directionsUrl ?? ''} onChange={(event) => set('directionsUrl', event.target.value || null)} disabled={!data.capabilities.canEditDrafts} /></Field>
          <Field label="Display order"><input type="number" min={0} value={displayOrderDraft} onChange={(event) => setDisplayOrderDraft(event.target.value)} onBlur={() => { const next = normalizeIntegerDraft(displayOrderDraft, displayOrder); setDisplayOrder(next); setDisplayOrderDraft(String(next)); }} disabled={!data.capabilities.canEditDrafts} /></Field>
          <ToggleField label="Visible on website and bot" checked={isVisible} onChange={setIsVisible} disabled={!data.capabilities.canEditDrafts} />
        </div>
        <FormActions canSave={data.capabilities.canEditDrafts} saving={saving} />
      </form>
    </div>
  );
}

function PublishView({
  data,
  validation,
  preview,
  previewViewport,
  setPreviewViewport,
  loadPreview,
  validateDraft,
  publish
}: {
  data: WebsiteAdminData;
  validation: ValidationReport | null;
  preview: DraftPreview | null;
  previewViewport: 'desktop' | 'mobile';
  setPreviewViewport: (value: 'desktop' | 'mobile') => void;
  loadPreview: () => Promise<void>;
  validateDraft: () => Promise<ValidationReport | null>;
  publish: () => Promise<void>;
}) {
  const previewUrl = preview
    ? `/?sitePreview=draft&previewAt=${encodeURIComponent(preview.snapshot.publishedAt)}`
    : '';
  return (
    <div className="publish-admin-view">
      <section className="publish-controls">
        <div><p className="admin-kicker">Release gate</p><h3>Preview and publish one complete version</h3><p>No draft is public until validation passes and an owner publishes this snapshot.</p></div>
        <div className="publish-command-row">
          <button type="button" onClick={loadPreview}><Eye size={17} /> Refresh preview</button>
          <button type="button" onClick={validateDraft}><ShieldCheck size={17} /> Validate</button>
          <button type="button" className="primary" onClick={publish} disabled={!data.capabilities.canPublish || !data.hasUnpublishedChanges}><CheckCircle2 size={17} /> Publish website</button>
        </div>
        {!data.capabilities.canPublish ? <p className="permission-note">Only an owner or super admin can publish or roll back.</p> : null}
      </section>
      <section className="preview-workbench">
        <header><div><p className="admin-kicker">Private draft preview</p><h3>Exact website, before publishing</h3></div><div className="viewport-switch" role="group" aria-label="Preview size"><button type="button" className={previewViewport === 'desktop' ? 'active' : ''} title="Desktop preview" aria-label="Desktop preview" onClick={() => setPreviewViewport('desktop')}><Monitor size={17} /></button><button type="button" className={previewViewport === 'mobile' ? 'active' : ''} title="Mobile preview" aria-label="Mobile preview" onClick={() => setPreviewViewport('mobile')}><Smartphone size={17} /></button></div></header>
        <div className={`draft-preview-frame is-${previewViewport}`}>
          {previewUrl ? <iframe key={previewUrl} src={previewUrl} title="Private website draft preview" /> : <EmptyView label="Refresh the preview to inspect the current draft." />}
        </div>
        {previewUrl ? <a className="open-full-preview" href={previewUrl} target="_blank" rel="noreferrer"><Eye size={16} /> Open full preview</a> : null}
      </section>
      {validation ? <ValidationPanel report={validation} /> : null}
    </div>
  );
}

function HistoryView({ data, rollback }: { data: WebsiteAdminData; rollback: (publication: Publication) => Promise<void> }) {
  return (
    <div className="history-admin-view">
      <section className="version-history-list">
        <header><div><p className="admin-kicker">Immutable releases</p><h3>Version history</h3></div><span>{data.publications.length} retained</span></header>
        {data.publications.map((publication) => (
          <article key={publication.id} className={publication.id === data.activePublicationId ? 'active' : ''}>
            <div className="version-marker"><strong>v{publication.version}</strong><span>{publication.kind}</span></div>
            <div><h4>{publication.id === data.activePublicationId ? 'Current public version' : 'Previous website version'}</h4><p>{formatDate(publication.publishedAt)}{publication.publisher ? ` by ${publication.publisher.name}` : ' initial migration'}</p><small>{summarizePublication(publication.changeSummary)}</small></div>
            <button type="button" onClick={() => rollback(publication)} disabled={!data.capabilities.canRollback || publication.id === data.activePublicationId}><ArchiveRestore size={16} /> Restore</button>
          </article>
        ))}
      </section>

      <section className="website-audit-list">
        <header><div><p className="admin-kicker">Protected activity</p><h3>Website audit trail</h3></div><span>{data.auditTrail.length} recent actions</span></header>
        {data.auditTrail.length ? data.auditTrail.map((entry) => (
          <article key={entry.id}>
            <div className="audit-action-marker"><History size={15} /><span>{auditActionLabel(entry.action)}</span></div>
            <div><h4>{entry.actor?.name ?? 'System migration'}</h4><p>{formatDate(entry.createdAt)} · {entry.resourceType.replace(/_/g, ' ')}</p><AuditChanges metadata={entry.metadata} /></div>
          </article>
        )) : <EmptyView label="No Website Admin activity has been recorded yet." />}
      </section>
    </div>
  );
}

function AuditChanges({ metadata }: { metadata: Record<string, unknown> }) {
  const changes = Array.isArray(metadata.changes)
    ? metadata.changes.filter((change): change is { path: string; before: unknown; after: unknown } => Boolean(change) && typeof change === 'object' && typeof (change as { path?: unknown }).path === 'string')
    : [];
  if (!changes.length) return <small>{summarizePublication(metadata)}</small>;
  return (
    <div className="audit-change-values">
      {changes.slice(0, 4).map((change, index) => <small key={`${change.path}-${index}`}><strong>{change.path}</strong><span>{formatAuditValue(change.before)}</span><ChevronRight size={11} /><span>{formatAuditValue(change.after)}</span></small>)}
      {changes.length > 4 ? <em>+{changes.length - 4} more changed fields</em> : null}
    </div>
  );
}

function auditActionLabel(action: string) {
  return action.replace(/^website\./, '').replace(/[._]/g, ' ');
}

function formatAuditValue(value: unknown) {
  if (value === null || value === undefined || value === '') return 'empty';
  const rendered = typeof value === 'string' ? value : JSON.stringify(value);
  return rendered.length > 62 ? `${rendered.slice(0, 59)}...` : rendered;
}

function RecursiveFields({ value, onChange, media, disabled, path = [] }: { value: unknown; onChange: (value: unknown) => void; media: AdminMedia[]; disabled: boolean; path?: string[] }) {
  if (isMediaReference(value)) {
    return <MediaReferenceEditor label={prettyLabel(path.at(-1) ?? 'Media')} value={value} media={media} disabled={disabled} onChange={onChange} />;
  }
  if (Array.isArray(value)) {
    return <div className="admin-array-note"><PackageOpen size={17} /> {value.length} structured items are managed in their dedicated section.</div>;
  }
  if (value && typeof value === 'object') {
    return (
      <div className="recursive-field-group">
        {Object.entries(value as Record<string, unknown>).map(([key, nested]) => (
          <section key={key} className={nested && typeof nested === 'object' && !isMediaReference(nested) ? 'recursive-object' : 'recursive-leaf'}>
            {nested && typeof nested === 'object' && !isMediaReference(nested) ? <h4>{prettyLabel(key)}</h4> : null}
            <RecursiveFields value={nested} media={media} disabled={disabled} path={[...path, key]} onChange={(next) => onChange({ ...(value as Record<string, unknown>), [key]: next })} />
          </section>
        ))}
      </div>
    );
  }
  const label = prettyLabel(path.at(-1) ?? 'Value');
  if (typeof value === 'boolean') return <ToggleField label={label} checked={value} onChange={onChange} disabled={disabled} />;
  if (typeof value === 'number') return <NumericField label={label} value={value} onChange={onChange} disabled={disabled} />;
  const text = value === null || value === undefined ? '' : String(value);
  return <Field label={label} wide={text.length > 80}>{text.length > 80 ? <textarea rows={3} value={text} onChange={(event) => onChange(event.target.value)} disabled={disabled} /> : <input value={text} onChange={(event) => onChange(event.target.value)} disabled={disabled} />}</Field>;
}

function NumericField({ label, value, onChange, disabled }: { label: string; value: number; onChange: (value: unknown) => void; disabled: boolean }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return <Field label={label}><input type="number" value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={() => { const parsed = Number(draft); if (draft.trim() && Number.isFinite(parsed)) { onChange(parsed); setDraft(String(parsed)); } else { setDraft(String(value)); } }} disabled={disabled} /></Field>;
}

type DeviceMediaPair = {
  desktop: MediaReference;
  mobile: MediaReference | null;
};

function DeviceMediaPairEditor({
  label,
  help,
  desktop,
  mobile,
  media,
  disabled,
  refresh,
  setMessage,
  onChange
}: {
  label: string;
  help: string;
  desktop: MediaReference;
  mobile: MediaReference | null;
  media: AdminMedia[];
  disabled: boolean;
  refresh: (message?: string) => Promise<void>;
  setMessage: (message: string) => void;
  onChange: (pair: DeviceMediaPair) => void;
}) {
  const sharedAlt = desktop.alt;

  function setSharedAlt(alt: string) {
    onChange({
      desktop: { ...desktop, alt },
      mobile: mobile ? { ...mobile, alt } : null
    });
  }

  return (
    <section className="device-media-pair-editor">
      <header>
        <div><p className="admin-kicker">{label}</p><h4>Device-specific images</h4><p>{help}</p></div>
        <div className="device-media-status"><span><Monitor size={15} /> PC ready</span><span className={mobile ? 'ready' : 'fallback'}><Smartphone size={15} /> {mobile ? 'Phone ready' : 'PC fallback'}</span></div>
      </header>
      <Field label="Shared image description" wide>
        <input required value={sharedAlt} onChange={(event) => setSharedAlt(event.target.value)} placeholder="Describe the jewellery shown in both images" disabled={disabled} />
      </Field>
      <div className="device-media-grid">
        <DeviceMediaSlot
          device="desktop"
          label="PC / laptop image"
          guidance="Best: wide landscape image, at least 1600px wide."
          value={desktop}
          fallback={desktop}
          sharedAlt={sharedAlt}
          media={media}
          disabled={disabled}
          refresh={refresh}
          setMessage={setMessage}
          onChange={(next) => next && onChange({ desktop: { ...next, alt: sharedAlt }, mobile })}
        />
        <DeviceMediaSlot
          device="mobile"
          label="Phone image (Android / iPhone)"
          guidance="Best: portrait or square image. Leave empty to reuse the PC image."
          value={mobile}
          fallback={desktop}
          sharedAlt={sharedAlt}
          media={media}
          disabled={disabled}
          refresh={refresh}
          setMessage={setMessage}
          onChange={(next) => onChange({ desktop, mobile: next ? { ...next, alt: sharedAlt } : null })}
        />
      </div>
    </section>
  );
}

function DeviceMediaSlot({
  device,
  label,
  guidance,
  value,
  fallback,
  sharedAlt,
  media,
  disabled,
  refresh,
  setMessage,
  onChange
}: {
  device: 'desktop' | 'mobile';
  label: string;
  guidance: string;
  value: MediaReference | null;
  fallback: MediaReference;
  sharedAlt: string;
  media: AdminMedia[];
  disabled: boolean;
  refresh: (message?: string) => Promise<void>;
  setMessage: (message: string) => void;
  onChange: (value: MediaReference | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageMedia = media.filter((asset) => asset.mediaType === 'image');
  const previewReference = value ?? fallback;
  const previewUrl = resolveMediaUrl(previewReference, media);
  const selectedAsset = value?.assetId ? media.find((asset) => asset.id === value.assetId) : null;
  const horizontalFocus = value?.focalX ?? 0.5;
  const verticalFocus = value?.focalY ?? 0.5;

  async function uploadFile(file: File | null) {
    if (!file) return;
    if (!sharedAlt.trim()) {
      setMessage('Upload se pehle shared image description likhiye.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.set('file', file);
      body.set('altText', sharedAlt.trim());
      body.set('focalX', '0.5');
      body.set('focalY', '0.5');
      body.set('focalMobileX', '0.5');
      body.set('focalMobileY', '0.5');
      const result = await api<{ asset: AdminMedia; duplicate: boolean }>('/api/internal/website-admin/media', { method: 'POST', body });
      onChange({ ...mediaReference(result.asset), alt: sharedAlt.trim() });
      await refresh(result.duplicate ? `${label}: existing image reused.` : `${label}: image uploaded and selected.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `${label} upload failed.`);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function selectAsset(assetId: string) {
    if (!assetId) {
      if (device === 'mobile') onChange(null);
      return;
    }
    const asset = imageMedia.find((item) => item.id === assetId);
    if (asset) onChange({ ...mediaReference(asset), alt: sharedAlt || asset.altText });
  }

  function updateFocus(key: 'focalX' | 'focalY', next: number) {
    if (!value) return;
    onChange({ ...value, [key]: next });
  }

  return (
    <article className={`device-media-slot device-media-slot--${device}`}>
      <header><span>{device === 'desktop' ? <Monitor size={18} /> : <Smartphone size={18} />}</span><div><strong>{label}</strong><small>{guidance}</small></div></header>
      <div className="device-media-preview">
        {previewUrl ? <img src={previewUrl} alt={sharedAlt} style={{ objectPosition: `${horizontalFocus * 100}% ${verticalFocus * 100}%` }} /> : <div><ImageIcon size={24} /> No image selected</div>}
        {device === 'mobile' && !value ? <em>Using PC image</em> : null}
      </div>
      <Field label="Choose from Media Library" wide>
        <select value={value?.assetId ?? ''} onChange={(event) => selectAsset(event.target.value)} disabled={disabled}>
          <option value="">{device === 'mobile' ? 'Use PC image automatically' : value?.src ? 'Current bundled image' : 'Select an image'}</option>
          {imageMedia.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}
        </select>
      </Field>
      <div className="device-media-actions">
        <label className={disabled || uploading ? 'disabled' : ''}>
          {uploading ? <LoaderCircle className="spin" size={16} /> : <Upload size={16} />} {uploading ? 'Uploading...' : `Upload ${device === 'desktop' ? 'PC' : 'phone'} image`}
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadFile(event.target.files?.[0] ?? null)} disabled={disabled || uploading} />
        </label>
        {device === 'mobile' && value ? <button type="button" onClick={() => onChange(null)} disabled={disabled}><X size={15} /> Use PC image</button> : null}
      </div>
      {value ? (
        <details className="device-crop-controls">
          <summary>Adjust visible area</summary>
          <div className="focal-control"><label>Horizontal focus <span>{Math.round(horizontalFocus * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={horizontalFocus} onChange={(event) => updateFocus('focalX', Number(event.target.value))} disabled={disabled} /></div>
          <div className="focal-control"><label>Vertical focus <span>{Math.round(verticalFocus * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={verticalFocus} onChange={(event) => updateFocus('focalY', Number(event.target.value))} disabled={disabled} /></div>
        </details>
      ) : null}
      <small className="device-media-file-name">{selectedAsset?.originalName ?? (value?.src ? 'Bundled website image' : 'No separate file')}</small>
    </article>
  );
}

function MediaReferenceEditor({ label, value, onChange, media, disabled }: { label: string; value: MediaReference; onChange: (value: MediaReference) => void; media: AdminMedia[]; disabled: boolean }) {
  const selected = value.assetId ? media.find((asset) => asset.id === value.assetId) : null;
  const previewUrl = resolveMediaUrl(value, media);
  return (
    <section className="media-reference-editor">
      <header><div><p className="admin-kicker">{label}</p><h4>{selected?.originalName ?? 'Current website asset'}</h4></div>{previewUrl ? (selected?.mediaType === 'video' ? <video src={previewUrl} muted controls preload="metadata" /> : <img src={previewUrl} alt="" style={{ objectPosition: `${value.focalX * 100}% ${value.focalY * 100}%` }} />) : null}</header>
      <div className="admin-form-grid">
        <Field label="Media library"><select value={value.assetId ?? ''} onChange={(event) => { const asset = media.find((item) => item.id === event.target.value); onChange(asset ? mediaReference(asset) : { ...value, assetId: null }); }} disabled={disabled}><option value="">Keep current bundled asset</option>{media.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></Field>
        <Field label="Fallback source"><input value={value.src ?? ''} onChange={(event) => onChange({ ...value, src: event.target.value || null })} disabled={disabled || Boolean(value.assetId)} /></Field>
        <Field label="Image description" wide><input value={value.alt} onChange={(event) => onChange({ ...value, alt: event.target.value })} disabled={disabled} /></Field>
      </div>
      <div className="focal-control"><label>Desktop horizontal crop <span>{Math.round(value.focalX * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={value.focalX} onChange={(event) => onChange({ ...value, focalX: Number(event.target.value) })} disabled={disabled} /></div>
      <div className="focal-control"><label>Desktop vertical crop <span>{Math.round(value.focalY * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={value.focalY} onChange={(event) => onChange({ ...value, focalY: Number(event.target.value) })} disabled={disabled} /></div>
      <div className="focal-control"><label>Mobile horizontal crop <span>{Math.round((value.focalMobileX ?? value.focalX) * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={value.focalMobileX ?? value.focalX} onChange={(event) => onChange({ ...value, focalMobileX: Number(event.target.value) })} disabled={disabled} /></div>
      <div className="focal-control"><label>Mobile vertical crop <span>{Math.round((value.focalMobileY ?? value.focalY) * 100)}%</span></label><input type="range" min="0" max="1" step="0.01" value={value.focalMobileY ?? value.focalY} onChange={(event) => onChange({ ...value, focalMobileY: Number(event.target.value) })} disabled={disabled} /></div>
    </section>
  );
}

function ValidationPanel({ report }: { report: ValidationReport }) {
  return (
    <section className={`validation-panel ${report.valid ? 'valid' : 'invalid'}`}>
      <header>{report.valid ? <CheckCircle2 size={22} /> : <CircleAlert size={22} />}<div><h3>{report.valid ? 'Validation passed' : `${report.errors} blocking issue(s)`}</h3><p>{report.warnings} warning(s) | checked {formatDate(report.checkedAt)}</p></div></header>
      {report.issues.map((issue, index) => <article key={`${issue.resourceKey}-${issue.field}-${index}`}><span>{issue.level}</span><div><strong>{issue.resourceKey} / {issue.field}</strong><p>{issue.message}</p></div></article>)}
    </section>
  );
}

function ResourceList({ items, selectedId, onSelect }: { items: Array<{ id: string; label: string; changed: boolean; meta: string }>; selectedId: string; onSelect: (id: string) => void }) {
  return <aside className="website-resource-list">{items.map((item) => <button type="button" key={item.id} className={selectedId === item.id ? 'active' : ''} onClick={() => onSelect(item.id)}><span>{item.changed ? <i aria-label="Unpublished change" /> : null}<strong>{item.label}</strong><small>{item.meta}</small></span><ChevronRight size={15} /></button>)}</aside>;
}

function EditorHead({ title, changed, version }: { title: string; changed: boolean; version?: number }) {
  return <header className="website-editor-head"><div><p className="admin-kicker">Private draft{version ? ` v${version}` : ''}</p><h3>{title}</h3></div><span className={changed ? 'changed' : 'synced'}>{changed ? 'Unpublished' : 'Published sync'}</span></header>;
}

function FormActions({ canSave, saving }: { canSave: boolean; saving: boolean }) {
  return <footer className="website-admin-form-actions"><p>{canSave ? 'Saving keeps this private. Publish is a separate owner action.' : 'Your role has read-only access.'}</p><button type="submit" disabled={!canSave || saving}>{saving ? <LoaderCircle className="spin" size={17} /> : <Save size={17} />} Save draft</button></footer>;
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={`admin-field ${wide ? 'is-wide' : ''}`}><span>{label}</span>{children}</label>;
}

function ToggleField({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return <label className="admin-toggle"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled} /><span aria-hidden="true" /><strong>{label}</strong></label>;
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function EmptyView({ label }: { label: string }) {
  return <div className="empty-admin-state"><ArchiveRestore size={24} /> {label}</div>;
}

function JumpView({ icon, title, body, button, onClick }: { icon: ReactNode; title: string; body: string; button: string; onClick: () => void }) {
  return <section className="admin-jump-view"><span>{icon}</span><h3>{title}</h3><p>{body}</p><button type="button" onClick={onClick}>{button} <ChevronRight size={16} /></button></section>;
}

function isMediaReference(value: unknown): value is MediaReference {
  return Boolean(value && typeof value === 'object' && 'alt' in value && 'focalX' in value && 'focalY' in value && ('src' in value || 'assetId' in value));
}

function mediaReference(asset: AdminMedia): MediaReference {
  return {
    assetId: asset.id,
    src: null,
    alt: asset.altText,
    width: asset.width,
    height: asset.height,
    focalX: asset.focalX,
    focalY: asset.focalY,
    focalMobileX: asset.focalMobileX,
    focalMobileY: asset.focalMobileY
  };
}

function normalizeCollectionDeviceMedia(collection: CollectionContent): CollectionContent {
  return {
    ...collection,
    heroMobile: collection.heroMobile
      ? { ...collection.heroMobile, alt: collection.hero.alt }
      : null,
    gallery: collection.gallery.map((piece) => ({
      ...piece,
      mobileMedia: piece.mobileMedia
        ? { ...piece.mobileMedia, alt: piece.media.alt }
        : null
    }))
  };
}

function newCollectionTemplate(data: WebsiteAdminData): CollectionContent | null {
  const uploadedHero = data.media.find((asset) => asset.mediaType === 'image');
  const existingHero = data.collections[0]?.draft.hero;
  const hero = uploadedHero ? mediaReference(uploadedHero) : clone(existingHero ?? null);
  if (!hero) return null;
  const suffix = Date.now().toString(36);
  return {
    slug: `new-collection-${suffix}`,
    title: 'New Collection',
    eyebrow: 'Sunaar collection',
    shortDescription: 'Add the verified collection description.',
    story: 'Add the verified collection story.',
    enquiryText: 'I want to know more about this Sunaar collection',
    heroMode: 'wide',
    hero,
    heroMobile: null,
    gallery: []
  };
}

function newStoreTemplate(): StoreContent {
  const suffix = Date.now().toString(36);
  return {
    key: `new-showroom-${suffix}`,
    name: '',
    city: '',
    address: '',
    phone: '',
    timing: '',
    email: null,
    pincode: null,
    directionsUrl: null,
    latitude: null,
    longitude: null
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function resolveMediaUrl(reference: MediaReference, media: AdminMedia[]) {
  return reference.assetId ? media.find((asset) => asset.id === reference.assetId)?.url ?? '' : reference.src ?? '';
}

function clone<T>(value: T): T {
  return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value)) as T;
}

function sameDraft(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function normalizeIntegerDraft(value: string, fallback: number) {
  if (!value.trim()) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : fallback;
}

function useBeforeUnload(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);
}

function prettyLabel(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').replace(/^./, (letter) => letter.toUpperCase());
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : value;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function summarizePublication(summary: Record<string, unknown>) {
  if (summary.seeded) return 'Initial content migration';
  const count = Object.values(summary).reduce<number>((total, value) => total + (Array.isArray(value) ? value.length : 0), 0);
  return count ? `${count} resource change(s)` : 'Validated publication';
}

function scrollToInternalSection(id: string) {
  window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
}

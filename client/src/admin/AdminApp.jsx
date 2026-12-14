import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Activity, ArrowDown, ArrowLeft, ArrowUp, BookOpen, Check, ChevronRight, CircleHelp, ClipboardList, FileText, Gauge, Image, LayoutDashboard, LogOut, Menu, Plus, Save, Search, Settings, Shield, Trash2, Upload, Users, X } from 'lucide-react';
import { api, setCsrfToken } from './api.js';
import { ServiceCard, ServiceIcon } from '../public/ServiceCard.jsx';
import { BrandMark } from '../public/BrandMark.jsx';
import { ModelViewer } from '../public/ModelViewer.jsx';
import Enquiries from './Enquiries.jsx';
import { editorContent, moveItem, setAtPath, slugFrom } from './utils.js';
import './admin.css';
import './homepageCardBackgrounds.css';

const navItems = [
  ['Dashboard', '/admin/dashboard', Gauge], ['Enquiries', '/admin/enquiries', ClipboardList], ['Homepage', '/admin/homepage', LayoutDashboard], ['Pages', '/admin/pages', FileText],
  ['Services', '/admin/services', Shield], ['Landing pages', '/admin/landing-pages', FileText], ['Events', '/admin/events', ClipboardList], ['Training', '/admin/training', BookOpen],
  ['Team', '/admin/team', Users], ['Media library', '/admin/media', Image], ['FAQs', '/admin/faqs', CircleHelp],
  ['Contact & settings', '/admin/settings', Settings], ['SEO', '/admin/seo', Search], ['Admin accounts', '/admin/users', Users], ['Activity logs', '/admin/activity-logs', Activity],
];
const types = { services: 'Services', 'landing-pages': 'Landing pages', events: 'Events', training: 'Training modules', team: 'Team profiles', faqs: 'FAQs' };
const editorFields = {
  services: { title: '', shortDescription: '', description: '', cardStyle: 'icon', iconMediaId: null, coverImage: null, gallery: [], inclusions: [], useCases: [], planning: '', faqs: [], seo: {} },
  'landing-pages': { title: '', intro: '\n\n', sections: [], areasCovered: [], serviceIds: [], faqIds: [], callToAction: '', seo: { title: '', description: '', shareImage: null, canonicalUrl: '', noIndex: false } },
  events: { title: '', categoryId: null, city: '', date: null, description: '', serviceIds: [], requirements: '', coverImage: null, gallery: [], featured: false, seo: { title: '', description: '', shareImage: null, canonicalUrl: '', noIndex: false } },
  training: { title: '', description: '', image: null, category: '', trainer: '', trainerDetails: '' },
  team: { displayName: '', role: '', introduction: '', photo: null, responsibilities: [], category: '' },
  faqs: { question: '', answer: '' },
};

function ErrorBox({ error }) { if (!error) return null; const details = error.details; return <div className="notice error" role="alert"><strong>{error.message || error}</strong>{details?.fields && <ul>{details.fields.map(field => <li key={field}>{field}</li>)}</ul>}{details?.usedIn && <ul>{details.usedIn.map((entry, index) => <li key={entry.id || index}>{entry.type || entry.targetType || 'Record'} {entry.slug ? `/${entry.slug}` : entry.id || ''}{entry.status ? ` · ${entry.status}` : ''}</li>)}</ul>}{details?.usedBy && <ul>{details.usedBy.map((entry, index) => <li key={entry.id || index}>{entry.slug || entry.id} · {entry.status}</li>)}</ul>}</div>; }
function StatusBadge({ record }) {
  return <span className={`status status-${(record.status || 'published').toLowerCase()}`}>{record.status || 'Published'}</span>;
}
const homepageDefaults={
  serviceCardBackgrounds:{},
  hero:{modelMediaId:null,backgroundMediaId:null,details:'',modelSettings:{scale:1,rotationX:0,rotationY:0,rotationZ:0}},
  media:{type:'image',mediaId:null,videoUrl:'',heading:'',description:''}
};
function withHomepageDefaults(content={}){
  return {...content,serviceCardBackgrounds:content.serviceCardBackgrounds&&typeof content.serviceCardBackgrounds==='object'&&!Array.isArray(content.serviceCardBackgrounds)?content.serviceCardBackgrounds:{},hero:{...homepageDefaults.hero,...content.hero,modelSettings:{...homepageDefaults.hero.modelSettings,...content.hero?.modelSettings}},media:{...homepageDefaults.media,...content.media}};
}
function isImageAsset(asset){return asset?.type?.startsWith('image/');}
function MediaAssetPreview({asset,className=''}){
  if(isImageAsset(asset))return <img className={className} src={asset.url} alt={asset.altText||asset.name||'Media preview'} width="800" height="600" loading="lazy"/>;
  if(asset?.type==='video/mp4')return <video className={className} src={asset.url} muted playsInline preload="metadata"/>;
  return <div className={`asset-kind-preview ${className}`}><Shield size={22}/><span>{asset?.type?.startsWith('model/')?'3D model':'Media'}</span></div>;
}
function useDirtyGuard(dirty) {
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state === 'blocked' && window.confirm('You have unsaved edits. Leave this screen and discard them?')) blocker.proceed();
    else if (blocker.state === 'blocked') blocker.reset();
  }, [blocker]);
  useEffect(() => {
    const warn = (event) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
function useToast() {
  const [toast, setToast] = useState('');
  useEffect(() => { if (!toast) return undefined; const id = window.setTimeout(() => setToast(''), 3200); return () => window.clearTimeout(id); }, [toast]);
  return [toast, setToast];
}
function useMediaItems() {
  const [items, setItems] = useState([]);
  useEffect(() => { api('/admin/media?limit=100').then(data => setItems(data.items || [])).catch(() => {}); }, []);
  return items;
}

function Login({ onLogin }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [code, setCode] = useState(''); const [twoFactorRequired, setTwoFactorRequired] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { const data = await api('/admin/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); if (data.twoFactorRequired) { setTwoFactorRequired(true); setPassword(''); return; } setCsrfToken(data.csrfToken); onLogin(data.admin); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function verify(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { const data = await api('/admin/auth/login/verify', { method: 'POST', body: JSON.stringify({ code }) }); setCsrfToken(data.csrfToken); onLogin(data.admin); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <main className="login-shell"><section className="login-card"><div className="brand-mark"><BrandMark /></div><p className="eyebrow">R.G. BOUNCER & BODYGUARD</p><h1>Admin sign in</h1><p className="muted">{twoFactorRequired?'Enter an authenticator code or an unused recovery code.':'Use your administrator account to manage website content.'}</p><ErrorBox error={error} />
    {twoFactorRequired?<form onSubmit={verify} className="stack"><label>Verification code<input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} required /></label><button className="button primary full" disabled={busy}>{busy?'Verifying…':'Verify and sign in'}</button></form>:<form onSubmit={submit} className="stack"><label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label><button className="button primary full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form>}
  </section></main>;
}

function Shell({ admin, onLogout, onTotpEnabled }) {
  const location = useLocation(); const [navOpen, setNavOpen] = useState(false);
  const title = navItems.find(([, href]) => href === location.pathname)?.[0] || 'Content editor';
  return <div className="admin-shell">
    <aside className={`sidebar ${navOpen ? 'sidebar-open' : ''}`}>
      <Link to="/admin/dashboard" className="side-brand" onClick={() => setNavOpen(false)}><span className="brand-mark small"><BrandMark /></span><span><strong>R.G. Bouncer</strong><small>Admin workspace</small></span></Link>
      <nav aria-label="Admin navigation">{navItems.map(([label, href, Icon]) => <NavLink key={href} to={href} onClick={() => setNavOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>{React.createElement(Icon, { size: 18 })}<span>{label}</span></NavLink>)}</nav>
      <div className="sidebar-bottom"><div className="admin-ident"><span className="avatar">{admin.name?.slice(0, 1).toUpperCase()}</span><span><strong>{admin.name}</strong><small>{admin.email}</small></span></div><button className="nav-link logout" onClick={onLogout}><LogOut size={18} /><span>Sign out</span></button></div>
    </aside>
    {navOpen && <button aria-label="Close menu" className="nav-scrim" onClick={() => setNavOpen(false)} />}
    <div className="workspace"><header className="topbar"><button className="icon-button menu-toggle" aria-label="Open menu" onClick={() => setNavOpen(!navOpen)}><Menu /></button><div><span className="top-crumb">Admin /</span> <strong>{title}</strong></div><span className="top-user">{admin.name}</span></header>
      <main className="screen">{!admin.totpEnabled&&<div className="notice" role="status">Two-factor sign-in is off</div>}<Routes>
        <Route path="" element={<Dashboard />} /><Route path="dashboard" element={<Dashboard />} />
        <Route path="enquiries" element={<Enquiries />} />
        <Route path="homepage" element={<FixedEditor kind="homepage" />} />
        <Route path="pages" element={<PagesScreen />} /><Route path="pages/:slug" element={<FixedEditor kind="pages" />} />
        <Route path="services" element={<ContentManager type="services" />} /><Route path="services/:id" element={<ContentManager type="services" />} />
        <Route path="landing-pages" element={<ContentManager type="landing-pages" />} /><Route path="landing-pages/:id" element={<ContentManager type="landing-pages" />} />
        <Route path="events" element={<EventsScreen />} /><Route path="events/:id" element={<ContentManager type="events" />} />
        <Route path="training" element={<TrainingScreen />} /><Route path="training/:id" element={<ContentManager type="training" />} />
        <Route path="team" element={<TeamScreen />} /><Route path="team/:id" element={<ContentManager type="team" />} />
        <Route path="media" element={<MediaScreen />} /><Route path="faqs" element={<ContentManager type="faqs" />} /><Route path="faqs/:id" element={<ContentManager type="faqs" />} />
        <Route path="settings" element={<SettingsScreen onTotpEnabled={onTotpEnabled} totpEnabled={admin.totpEnabled} />} /><Route path="seo" element={<SeoScreen />} /><Route path="users" element={<UsersScreen currentAdminId={admin.id} />} /><Route path="activity-logs" element={<LogsScreen />} />
        <Route path="*" element={<section className="panel"><h1>Page not found</h1><Link to="/admin/dashboard">Return to dashboard</Link></section>} />
      </Routes></main>
    </div>
  </div>;
}

export default function AdminApp() {
  const [admin, setAdmin] = useState(null); const [checking, setChecking] = useState(true); const [authError, setAuthError] = useState(''); const navigate = useNavigate();
  useEffect(() => { let live = true; api('/admin/auth/me').then(data => { if (!live) return; setCsrfToken(data.csrfToken); setAdmin(data.admin); }).catch(err => { if (live && err.status !== 401) setAuthError(err.message); }).finally(() => live && setChecking(false)); return () => { live = false; }; }, []);
  async function logout() { try { await api('/admin/auth/logout', { method: 'POST' }); } catch (error) { setAuthError(error.message); } setCsrfToken(null); setAdmin(null); navigate('/admin', { replace: true }); }
  if (checking) return <div className="auth-loading"><div className="spinner" />Checking admin session…</div>;
  if (!admin) return <><Login onLogin={setAdmin} />{authError && <div className="floating-error"><ErrorBox error={authError} /></div>}</>;
  return <Shell admin={admin} onLogout={logout} onTotpEnabled={()=>setAdmin(current=>({...current,totpEnabled:true}))} />;
}

function Heading({ eyebrow, title, description, actions }) { return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</div>; }
function PageState({ loading, error, empty, children }) { if (loading) return <div className="panel state"><div className="spinner" />Loading…</div>; if (error) return <div className="panel"><ErrorBox error={error} /></div>; if (empty) return <div className="panel empty-state">{empty}</div>; return children; }

function Dashboard() {
  const [data, setData] = useState(null); const [error, setError] = useState(null);
  useEffect(() => { api('/admin/dashboard').then(setData).catch(setError); }, []);
  return <><Heading eyebrow="Overview" title="Dashboard" description="A snapshot of website content and recent activity." />
    <PageState loading={!data && !error} error={error}>{data && <><div className="stat-grid"><Stat label="Total enquiries" value={data.leads?.total} /><Stat label="New enquiries" value={data.leads?.new} /><Stat label="Follow-up" value={data.leads?.followUp} /><Stat label="Published services" value={data.content?.publishedServices} /><Stat label="Published events" value={data.content?.publishedEvents} /><Stat label="Drafts" value={data.content?.drafts} /></div><div className="dashboard-grid"><section className="panel"><div className="panel-title"><h2>Latest enquiries</h2><span>Most recent</span></div>{data.leads?.latest?.length ? <div className="table-wrap"><table><thead><tr><th>Lead</th><th>Name</th><th>Service</th><th>Status</th><th>Received</th></tr></thead><tbody>{data.leads.latest.map(lead => <tr key={lead._id}><td>{lead.leadNumber}</td><td>{lead.name}</td><td>{lead.serviceName}</td><td><span className="status">{lead.status}</span></td><td>{formatDate(lead.createdAt)}</td></tr>)}</tbody></table></div> : <p className="muted">No enquiries yet.</p>}</section><section className="panel"><div className="panel-title"><h2>Recent activity</h2><Link to="/admin/activity-logs">View all <ChevronRight size={15} /></Link></div><ActivityList items={data.activity || []} /></section></div></>}</PageState></>;
}
function Stat({ label, value }) { return <div className="stat-card"><span>{label}</span><strong>{value ?? '—'}</strong></div>; }
function formatDate(value) { return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—'; }
function ActivityList({ items }) { return items.length ? <ul className="activity-list">{items.map((item, i) => <li key={item._id || i}><span className="activity-dot" /><div><strong>{item.action.replaceAll('_', ' ')}</strong><small>{item.adminId?.name || 'Admin'} · {formatDate(item.time)}</small></div></li>)}</ul> : <p className="muted">No activity recorded.</p>; }

function PagesScreen() {
  const [pages, setPages] = useState(null); const [error, setError] = useState(null);
  useEffect(() => { api('/admin/pages').then(setPages).catch(setError); }, []);
  const editable = ['about', 'services', 'events', 'privacy'];
  return <><Heading eyebrow="Site content" title="Pages" description="Edit the fixed page introductions and supporting content." /><PageState loading={!pages && !error} error={error}>{pages && <div className="page-card-grid">{pages.filter(page => editable.includes(page.slug)).map(page => <Link className="page-card" key={page.slug} to={`/admin/pages/${page.slug}`}><span className="page-card-icon"><FileText size={19} /></span><div><h2>{pageLabel(page.slug)}</h2><p>{page.draft ? 'Draft edits waiting to publish' : page.published?.heading || 'No heading yet'}</p></div><ChevronRight size={18} /></Link>)}</div>}</PageState></>;
}
function pageLabel(slug) { return ({ 'get-a-quote': 'Get a quote', about: 'About', services: 'Services introduction', events: 'Events introduction', privacy: 'Privacy policy' })[slug] || slug[0]?.toUpperCase() + slug.slice(1); }

function EventsScreen() {
  const [tab, setTab] = useState('events'); const navigate = useNavigate();
  return <><Heading eyebrow="Content" title="Events" description="Manage event stories, categories and homepage gallery images." actions={<button className="button primary" onClick={() => navigate('/admin/events/new')}><Plus size={17} /> Add event</button>} />
    <div className="tabs" role="tablist"><button className={tab === 'events' ? 'selected' : ''} onClick={() => setTab('events')}>Events</button><button className={tab === 'categories' ? 'selected' : ''} onClick={() => setTab('categories')}>Categories</button></div>
    {tab === 'events' ? <ContentManager type="events" embedded /> : <CategoriesScreen />}
  </>;
}
function CategoriesScreen() {
  const [items, setItems] = useState([]); const [error, setError] = useState(null); const [name, setName] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/admin/events/categories').then(setItems).catch(setError), []); useEffect(() => { load(); }, [load]);
  async function add(event) { event.preventDefault(); setBusy(true); try { await api('/admin/events/categories', { method: 'POST', body: JSON.stringify({ name, order: items.length }) }); setName(''); await load(); } catch (e) { setError(e); } finally { setBusy(false); } }
  async function rename(item) { const next = window.prompt('Category name', item.name); if (!next || next === item.name) return; try { await api(`/admin/events/categories/${item._id}`, { method: 'PATCH', body: JSON.stringify({ name: next }) }); await load(); } catch (e) { setError(e); } }
  async function remove(item) { if (!window.confirm(`Delete “${item.name}”? Categories used by an event cannot be deleted.`)) return; try { await api(`/admin/events/categories/${item._id}`, { method: 'DELETE' }); await load(); } catch (e) { setError(e); } }
  async function reorder(from, to) { const next = moveItem(items, from, to); setItems(next); try { await api('/admin/events/categories/reorder', { method: 'PATCH', body: JSON.stringify({ items: next.map((item, order) => ({ id: item._id, order })) }) }); } catch (e) { setError(e); load(); } }
  return <div className="split-layout"><section className="panel"><div className="panel-title"><h2>Event categories</h2><span>{items.length} categories</span></div><ErrorBox error={error} /><div className="order-list">{items.map((item, index) => <div className="order-row" key={item._id} draggable onDragStart={e => e.dataTransfer.setData('text/plain', String(index))} onDragOver={e => e.preventDefault()} onDrop={e => reorder(Number(e.dataTransfer.getData('text/plain')), index)}><span className="drag-handle" aria-hidden="true">⠿</span><span className="order-number">{index + 1}</span><strong>{item.name}</strong><small>/{item.slug}</small><button className="icon-button" aria-label={`Move ${item.name} up`} disabled={!index} onClick={() => reorder(index, index - 1)}><ArrowUp size={16} /></button><button className="icon-button" aria-label={`Move ${item.name} down`} disabled={index === items.length - 1} onClick={() => reorder(index, index + 1)}><ArrowDown size={16} /></button><button className="button text" onClick={() => rename(item)}>Rename</button><button className="icon-button danger" aria-label={`Delete ${item.name}`} onClick={() => remove(item)}><Trash2 size={16} /></button></div>)}</div></section><section className="panel"><h2>Add a category</h2><p className="muted">Categories stay available as long as any event references them.</p><form className="stack" onSubmit={add}><label>Category name<input value={name} onChange={e => setName(e.target.value)} maxLength={100} required /></label><button className="button primary" disabled={busy}><Plus size={16} /> Add category</button></form></section></div>;
}

function TrainingScreen() { return <CollectionWithPage type="training" title="Training" pageSlug="training" />; }
function TeamScreen() { return <CollectionWithPage type="team" title="Team" pageSlug="team" />; }
function CollectionWithPage({ type, title, pageSlug }) {
  const [tab, setTab] = useState('items');
  return <><Heading eyebrow="Content" title={title} description={type === 'team' ? 'Edit the team introduction and public profiles.' : 'Edit the training introduction and modules.'} />
    <div className="tabs"><button className={tab === 'items' ? 'selected' : ''} onClick={() => setTab('items')}>{type === 'team' ? 'Profiles' : 'Modules'}</button><button className={tab === 'page' ? 'selected' : ''} onClick={() => setTab('page')}>Page introduction</button></div>
    {tab === 'items' ? <ContentManager type={type} embedded /> : <FixedEditor kind="pages" slug={pageSlug} compact />}
  </>;
}

function FixedEditor({ kind, slug: slugProp, compact = false }) {
  const params = useParams(); const slug = slugProp || params.slug || 'home'; const path = kind === 'homepage' ? '/homepage' : `/pages/${slug}`;
  const [record, setRecord] = useState(null); const [value, setValue] = useState({}); const [baseline, setBaseline] = useState(''); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [toast, setToast] = useToast(); const mediaItems = useMediaItems();
  const dirty = Boolean(record && JSON.stringify(value) !== baseline); useDirtyGuard(dirty);
  const load = useCallback(async () => { setError(null); try { const data = await api(`/admin${path}`); setRecord(data); const content = kind==='homepage'?withHomepageDefaults(editorContent(data)):editorContent(data); if (kind === 'pages' && ['about', 'services', 'events'].includes(slug) && !content.button) content.button = { label: '', url: '' }; setValue(content); setBaseline(JSON.stringify(content)); } catch (e) { setError(e); } }, [path, kind, slug]);
  useEffect(() => { load(); }, [load]);
  async function action(name) {
    setBusy(true); setError(null);
    try {
      if (name === 'save') { const data = await api(`/admin${path}`, { method: 'PUT', body: JSON.stringify({ draft: value }) }); setRecord(data); const content = kind==='homepage'?withHomepageDefaults(editorContent(data)):editorContent(data); setValue(content); setBaseline(JSON.stringify(content)); setToast('Draft saved.'); }
      if (name === 'publish' || name === 'discard') { const data = await api(`/admin${path}/${name}`, { method: 'POST' }); setRecord(data); const content = kind==='homepage'?withHomepageDefaults(editorContent(data)):editorContent(data); setValue(content); setBaseline(JSON.stringify(content)); setToast(name === 'publish' ? 'Changes published.' : 'Draft changes discarded.'); }
      if (name === 'preview') { const tab = window.open('about:blank', '_blank'); if (tab) tab.opener = null; if (dirty) { const saved = await api(`/admin${path}`, { method: 'PUT', body: JSON.stringify({ draft: value }) }); setRecord(saved); const content = editorContent(saved); setValue(content); setBaseline(JSON.stringify(content)); } await api(`/admin${path}/preview`); if (tab) tab.location.href = kind === 'homepage' ? '/?preview=true' : `/${slug}?preview=true`; else throw new Error('Allow pop-ups to open the preview.'); }
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  const heading = kind === 'homepage' ? 'Homepage content' : `${pageLabel(slug)} page`;
  return <>{!compact && <Heading eyebrow="Content editor" title={heading} description="Fixed page fields are edited as a complete draft. SEO is managed separately." actions={<Link className="button secondary" to={kind === 'homepage' ? '/admin/dashboard' : '/admin/pages'}><ArrowLeft size={16} /> Back</Link>} />}
    <PageState loading={!record && !error} error={error}>{record && <><div className="editor-meta"><div><StatusBadge record={record} />{record.hasUnpublishedChanges && <span className="unpublished"><span />Unpublished changes</span>}{dirty && <span className="unsaved-note">Unsaved edits</span>}</div><div className="editor-actions"><button className="button secondary" onClick={() => action('preview')} disabled={busy}>Preview</button>{record.draft && <button className="button secondary" onClick={() => action('discard')} disabled={busy}>Discard changes</button>}<button className="button secondary" onClick={() => action('save')} disabled={busy || !dirty}><Save size={16} /> Save draft</button><button className="button primary" onClick={() => action('publish')} disabled={busy || !record.draft && !dirty}><Check size={16} /> Publish</button></div></div>
      <section className="panel form-panel"><ObjectEditor value={value} onChange={setValue} mediaItems={mediaItems} fixedArrays={kind === 'homepage'} />{kind==='homepage'&&<HomepageServiceCardBackgrounds backgrounds={value.serviceCardBackgrounds||{}} mediaItems={mediaItems} onChange={serviceCardBackgrounds=>setValue(current=>({...current,serviceCardBackgrounds}))}/>}</section><ErrorBox error={error} /></>}</PageState>{toast && <div className="toast" role="status">{toast}</div>}</>;
}

function ContentManager({ type, embedded = false }) {
  const params = useParams(); const navigate = useNavigate(); const activeId = params.id; const [items, setItems] = useState([]); const [record, setRecord] = useState(null); const [value, setValue] = useState({}); const [slug, setSlug] = useState(''); const [order, setOrder] = useState(0); const [baseline, setBaseline] = useState(''); const [search, setSearch] = useState(''); const [filter, setFilter] = useState(''); const [error, setError] = useState(null); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [toast, setToast] = useToast(); const [creating, setCreating] = useState(false);
  const [mediaItems, setMediaItems] = useState([]); const [categories, setCategories] = useState([]); const [services, setServices] = useState([]); const [faqs, setFaqs] = useState([]);
  const base = `/admin/${type}`; const dirty = Boolean(record && JSON.stringify({ value, slug, order }) !== baseline); useDirtyGuard(dirty);
  const loadList = useCallback(async () => { setLoading(true); setError(null); try { const query = new URLSearchParams({ limit: '100' }); if (filter) query.set('status', filter); if (search) query.set('search', search); const data = await api(`${base}?${query}`); setItems(data.items || []); } catch (e) { setError(e); } finally { setLoading(false); } }, [base, filter, search]);
  const loadRecord = useCallback(async (id) => { setError(null); setLoading(true); try { const data = id === 'new' ? null : await api(`${base}/${id}`); const content = data ? editorContent(data) : structuredClone(editorFields[type]); if (['services', 'events', 'landing-pages'].includes(type) && !content.seo) content.seo = { title: '', description: '', shareImage: null, canonicalUrl: '', noIndex: false }; if (type === 'events' && !content.categoryId) content.categoryId = null; setRecord(data || { status: 'Draft', draft: content, published: null, hasUnpublishedChanges: false }); setValue(content); setSlug(data?.slug || ''); setOrder(data?.order ?? 0); setBaseline(JSON.stringify({ value: content, slug: data?.slug || '', order: data?.order ?? 0 })); } catch (e) { setError(e); } finally { setLoading(false); } }, [base, type]);
  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { if (activeId) { setCreating(activeId === 'new'); loadRecord(activeId); } else { setRecord(null); setCreating(false); } }, [activeId, loadRecord]);
  useEffect(() => { if (type === 'events') api('/admin/events/categories').then(setCategories).catch(setError); if (['events','landing-pages'].includes(type)) api('/admin/services?limit=100').then(r => setServices(r.items || [])).catch(setError); if (type === 'landing-pages') api('/admin/faqs?limit=100').then(r => setFaqs((r.items || []).filter(item => item.status === 'Published'))).catch(setError); api('/admin/media?limit=100').then(r => setMediaItems(r.items || [])).catch(() => {}); }, [type]);
  function startNew() { navigate(`${base}/new`); }
  async function save() { setBusy(true); setError(null); try {
    let data;
    if (creating) { const selectedSlug = slug || slugFrom(value.title || value.displayName || value.question || `${type}-${Date.now()}`); data = await api(base, { method: 'POST', body: JSON.stringify({ slug: selectedSlug, order: Number(order) || 0, draft: value }) }); setToast('Draft created.'); navigate(`${base}/${data._id}`, { replace: true }); }
    else { data = await api(`${base}/${activeId}`, { method: 'PUT', body: JSON.stringify({ slug, order: Number(order), draft: value }) }); setRecord(data); setValue(editorContent(data)); setSlug(data.slug); setOrder(data.order); setBaseline(JSON.stringify({ value: editorContent(data), slug: data.slug, order: data.order })); setToast('Draft saved.'); }
    await loadList();
  } catch (e) { setError(e); } finally { setBusy(false); } }
  async function action(name) { setBusy(true); setError(null); try {
    if (name === 'preview') { const tab = window.open('about:blank', '_blank'); if (tab) tab.opener = null; if (dirty) { const saved = await api(`${base}/${activeId}`, { method: 'PUT', body: JSON.stringify({ slug, order: Number(order), draft: value }) }); setRecord(saved); setBaseline(JSON.stringify({ value: editorContent(saved), slug: saved.slug, order: saved.order })); await loadList(); } const preview = await api(`${base}/${activeId}/preview`); const url = type === 'services' ? `/services/${preview.slug}?preview=true` : type === 'landing-pages' ? `/${preview.slug}?preview=true` : type === 'events' ? `/events/${preview.slug}?preview=true` : type === 'training' ? `/training?preview=true` : type === 'team' ? `/team?preview=true` : `/faq?preview=true`; if (tab) tab.location.href = url; else throw new Error('Allow pop-ups to open the preview.'); }
    else if (name === 'archive' || name === 'delete') { if (!window.confirm(`${name === 'archive' ? 'Archive' : 'Delete'} this ${type.slice(0, -1)}?`)) return; const data = await api(`${base}/${activeId}${name === 'archive' ? '/archive' : ''}`, { method: name === 'archive' ? 'POST' : 'DELETE' }); if (data) setRecord(data); setToast(name === 'archive' ? 'Item archived.' : 'Item deleted.'); await loadList(); if (name === 'delete') navigate(base); }
    else { const data = await api(`${base}/${activeId}/${name}`, { method: 'POST' }); setRecord(data); const content = editorContent(data); setValue(content); setBaseline(JSON.stringify({ value: content, slug: data.slug, order: data.order })); setToast(name === 'publish' ? 'Changes published.' : 'Draft changes discarded.'); await loadList(); }
  } catch (e) { setError(e); } finally { setBusy(false); } }
  async function reorder(from, to) { const next = moveItem(items, from, to); setItems(next); try { await api(`${base}/reorder`, { method: 'PATCH', body: JSON.stringify({ items: next.map((item, i) => ({ id: item._id, order: i })) }) }); } catch (e) { setError(e); loadList(); } }
  const newItemLabel=type==='landing-pages'?'landing page':type==='faqs'?'FAQ':type==='team'?'profile':type==='training'?'module':type.slice(0,-1);
  const listView = <><div className="list-toolbar"><div className="searchbox"><Search size={16} /><input placeholder={`Search ${types[type].toLowerCase()}`} value={search} onChange={e => setSearch(e.target.value)} /></div><select aria-label="Filter by status" value={filter} onChange={e => setFilter(e.target.value)}><option value="">All statuses</option><option>Draft</option><option>Published</option><option>Archived</option></select><button className="button primary" onClick={startNew}><Plus size={17} /> Add {newItemLabel}</button></div>
    {error && <ErrorBox error={error} />}{loading ? <div className="panel state"><div className="spinner" />Loading {types[type].toLowerCase()}…</div> : !items.length ? <div className="panel empty-state"><div className="empty-icon"><FileText /></div><h2>No {types[type].toLowerCase()} found</h2><p>Create an item to begin managing this content.</p><button className="button primary" onClick={startNew}><Plus size={16} /> Add first item</button></div> : <div className="panel content-list">{items.map((item, index) => <div key={item._id} className="content-row" draggable onDragStart={e => e.dataTransfer.setData('text/plain', String(index))} onDragOver={e => e.preventDefault()} onDrop={e => reorder(Number(e.dataTransfer.getData('text/plain')), index)}><span className="drag-handle" aria-hidden="true">⠿</span><div className="row-order-controls"><button aria-label={`Move ${recordTitle(item, type)} up`} disabled={!index} onClick={() => reorder(index, index - 1)}><ArrowUp size={14} /></button><button aria-label={`Move ${recordTitle(item, type)} down`} disabled={index === items.length - 1} onClick={() => reorder(index, index + 1)}><ArrowDown size={14} /></button></div><Link className="row-main" to={`${base}/${item._id}`}><strong>{recordTitle(item, type)}</strong><small>/{item.slug}</small></Link><StatusBadge record={item} />{item.hasUnpublishedChanges && <span className="unpublished"><span />Unpublished changes</span>}<Link className="button secondary small-button" to={`${base}/${item._id}`}>Edit</Link></div>)}</div>}</>;
  if (!activeId) return <>{!embedded && <Heading eyebrow="Content" title={types[type]} description={`Create, order and publish ${types[type].toLowerCase()}.`} />}{listView}</>;
  const currentTitle = record ? recordTitle(record, type) : creating ? `New ${newItemLabel}` : 'Loading editor';
  return <>{!embedded && <Heading eyebrow={types[type]} title={currentTitle} actions={<button className="button secondary" onClick={() => navigate(base)}><ArrowLeft size={16} /> Back to list</button>} />}{embedded && <div className="embedded-heading"><h2>{types[type]}</h2><p className="muted">Drag to order. Use the arrow buttons for keyboard access.</p></div>}{listView}{activeId && <div className="editor-drawer"><div className="drawer-scrim" onClick={() => dirty ? window.confirm('Discard unsaved edits?') && navigate(base) : navigate(base)} /><section className="editor-panel"><div className="drawer-head"><div><p className="eyebrow">{types[type]}</p><h2>{currentTitle}</h2></div><button className="icon-button" aria-label="Close editor" onClick={() => { if (!dirty || window.confirm('Discard unsaved edits?')) navigate(base); }}><X /></button></div>
    <PageState loading={loading} error={error}>{record && <><div className="editor-meta"><div><StatusBadge record={record} />{record.hasUnpublishedChanges && <span className="unpublished"><span />Unpublished changes</span>}{dirty && <span className="unsaved-note">Unsaved edits</span>}</div><div className="editor-actions"><button className="button secondary" onClick={() => action('preview')} disabled={busy || creating}>Preview</button>{record.draft && !creating && <button className="button secondary" onClick={() => action('discard')} disabled={busy}>Discard</button>}<button className="button secondary" onClick={save} disabled={busy || !dirty}><Save size={16} /> Save draft</button>{!creating && <button className="button primary" onClick={() => action('publish')} disabled={busy || !record.draft && !dirty}><Check size={16} /> Publish</button>}</div></div>
      <div className="form-grid"><label>URL slug<input value={slug} onChange={e => setSlug(e.target.value)} disabled={!creating && Boolean(record.firstPublishedAt)} /><small>{!creating && record.firstPublishedAt ? 'Locked after first publish.' : 'Lowercase letters, numbers and hyphens.'}</small></label><label>Display order<input type="number" value={order} onChange={e => setOrder(Number(e.target.value))} /></label></div>
      {type==='services'&&<ServiceCardPreview content={value} slug={slug} mediaItems={mediaItems}/>}
      <section className="panel form-panel"><ObjectEditor value={value} onChange={setValue} mediaItems={mediaItems} categories={categories} services={services} faqs={faqs} type={type} /></section>
      <div className="editor-danger">{record.status === 'Published' && <button className="button danger-outline" onClick={() => action('archive')} disabled={busy}>Archive</button>}<button className="button danger-outline" onClick={() => action('delete')} disabled={busy}>Delete</button></div>
    </>}</PageState>{toast && <div className="toast" role="status">{toast}</div>}</section></div>}</>;
}
function recordTitle(item, type) { const data = item.draft || item.published || {}; return data.title || data.displayName || data.question || item.slug || types[type]; }

function ObjectEditor({ value, onChange, mediaItems = [], categories = [], services = [], faqs = [], type, fixedArrays = false, dynamicObjects = false }) {
  const setter = (path, next) => onChange(setAtPath(value, path, next));
  return <div className="object-editor">{Object.entries(value || {}).map(([key, item]) => <ValueField key={key} name={key} path={key} value={item} onChange={setter} rootValue={value} mediaItems={mediaItems} categories={categories} services={services} faqs={faqs} type={type} fixedArrays={fixedArrays} dynamicObjects={dynamicObjects} />)}</div>;
}
function labelFor(value) { return value.replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ').replace(/^./, s => s.toUpperCase()); }
function ValueField({ name, path, value, onChange, rootValue, mediaItems, categories, services, faqs, type, fixedArrays, dynamicObjects }) {
  const label = name==='iconMediaId'?'Card icon (transparent PNG or WebP)':name==='modelMediaId'?'Hero 3D model (.glb or .gltf)':name==='backgroundMediaId'?'Hero expanded background':labelFor(name); const [showPicker, setShowPicker] = useState(false); const mediaField = name!=='imageAltText'&&(/image|photo|backgroundMediaId|favicon|logo/i.test(name) || ['shareImage', 'mediaId','iconMediaId'].includes(name));
  if(path==='serviceCardBackgrounds')return null;
  if(name==='modelMediaId')return <ModelMediaField path={path} value={value} onChange={onChange} mediaItems={mediaItems} hero={rootValue?.hero||{}}/>;
  if(path==='media.mediaId'&&rootValue?.media?.type==='video')return <HomepageVideoField path={path} value={value} onChange={onChange} mediaItems={mediaItems} media={rootValue.media}/>;
  if(path==='media.videoUrl')return <label>{label}<input type="url" value={value||''} onChange={event=>onChange(path,event.target.value)} placeholder="HTTPS MP4, YouTube or Vimeo URL"/><small>Use an HTTPS MP4 link or a YouTube/Vimeo video URL.</small></label>;
  if(path==='media.type')return <label>Media format<select value={value||'image'} onChange={event=>onChange(path,event.target.value)}><option value="image">Image</option><option value="video">Video</option></select><small>Only one media type is shown at a time.</small></label>;
  if (mediaField) return <div className="field media-field"><span className="field-label">{label}</span><div className="media-value">{value && mediaItems.find(item => item._id === value) ? <img src={mediaItems.find(item => item._id === value).url} alt={mediaItems.find(item => item._id === value).altText||mediaItems.find(item => item._id === value).name||'Selected media'} width="160" height="120" loading="lazy" /> : <div className="media-empty"><Image size={19} /></div>}<div><strong>{value ? 'Image selected' : 'No image selected'}</strong><small>{value || 'Choose an image from the library.'}</small></div><button type="button" className="button secondary" onClick={() => setShowPicker(true)}>Choose image</button>{value && <button type="button" className="button text" onClick={() => onChange(path, null)}>Remove</button>}</div>{showPicker && <MediaModal onClose={() => setShowPicker(false)} onSelect={id => { onChange(path, id); setShowPicker(false); }} />}</div>;
  if(name==='cardStyle')return <label>Card style<select value={value||'icon'} onChange={e=>onChange(path,e.target.value)}><option value="icon">3D icon</option><option value="photo">Photo</option></select><small>Photo style requires a cover photo. Icon style has a built-in fallback.</small></label>;
  if(name==='photoStyle')return <label>Hero photo style<select value={value||'framed'} onChange={e=>onChange(path,e.target.value)}><option value="framed">Framed</option><option value="cutout">Cutout</option></select></label>;
  if (name === 'categoryId' && categories.length) return <label>{label}<select value={value || ''} onChange={e => onChange(path, e.target.value || null)}><option value="">Select a category</option>{categories.map(item => <option value={item._id} key={item._id}>{item.name}</option>)}</select></label>;
  if (name === 'serviceIds' && type === 'landing-pages') return <fieldset className="field-set"><legend>Published services to show</legend><div className="check-grid">{services.filter(item => item.status === 'Published').map(item => <label className="check-option" key={item._id}><input type="checkbox" checked={(value || []).includes(item._id)} onChange={e => onChange(path, e.target.checked ? [...(value || []), item._id] : value.filter(id => id !== item._id))} />{recordTitle(item, 'services')}</label>)}</div>{!services.some(item => item.status === 'Published')&&<small>Publish services before selecting them here.</small>}</fieldset>;
  if (name === 'faqIds' && type === 'landing-pages') return <fieldset className="field-set"><legend>Published FAQs to show</legend><div className="check-grid">{faqs.map(item => <label className="check-option" key={item._id}><input type="checkbox" checked={(value || []).includes(item._id)} onChange={e => onChange(path, e.target.checked ? [...(value || []), item._id] : value.filter(id => id !== item._id))} />{recordTitle(item, 'faqs')}</label>)}</div>{!faqs.length&&<small>Publish FAQs before selecting them here.</small>}</fieldset>;
  if (name === 'serviceIds' && services.length) return <fieldset className="field-set"><legend>Related services</legend><div className="check-grid">{services.filter(item => item.status === 'Published').map(item => <label className="check-option" key={item._id}><input type="checkbox" checked={(value || []).includes(item._id)} onChange={e => onChange(path, e.target.checked ? [...(value || []), item._id] : value.filter(id => id !== item._id))} />{recordTitle(item, 'services')}</label>)}</div></fieldset>;
  if(['scale','rotationX','rotationY','rotationZ'].includes(name))return <label>{label}<input type="number" step={name==='scale'?'0.05':'1'} min={name==='scale'?'0.25':'-180'} max={name==='scale'?'3':'180'} value={value??(name==='scale'?1:0)} onChange={event=>onChange(path,event.target.value===''?'':Number(event.target.value))}/></label>;
  if(name==='latitude'||name==='longitude')return <label>{label}<input type="number" step="any" min={name==='latitude'?-90:-180} max={name==='latitude'?90:180} value={value??''} onChange={event=>onChange(path,event.target.value===''?null:Number(event.target.value))}/></label>;
  if (typeof value === 'boolean') return <label className="switch-field"><span>{label}</span><input type="checkbox" checked={value} onChange={e => onChange(path, e.target.checked)} /><span className="switch-track" /></label>;
  if (Array.isArray(value)) { const fixed = fixedArrays && ['tags', 'whyCards', 'steps'].includes(name); const move = (from, to) => onChange(path, reorderArray(value, from, to)); const limited = (name === 'whyChoose' && value.length >= 6) || (name === 'sections' && value.length >= 8); return <fieldset className="array-field"><legend>{label}{['whyChoose','sections'].includes(name) ? ` (up to ${name==='whyChoose'?6:8})` : ''}</legend><div className="array-items">{value.map((item, index) => <div key={`${path}-${index}`} className="array-item" draggable={!fixed} onDragStart={e => e.dataTransfer.setData('text/plain', String(index))} onDragOver={e => e.preventDefault()} onDrop={e => !fixed && move(Number(e.dataTransfer.getData('text/plain')), index)}><div className="array-item-head"><strong>{typeof item === 'object' && item ? `${label} ${index + 1}` : `Item ${index + 1}`}</strong>{!fixed && <div><button type="button" className="icon-button" aria-label={`Move ${label} item ${index + 1} up`} disabled={!index} onClick={() => move(index, index - 1)}><ArrowUp size={15} /></button><button type="button" className="icon-button" aria-label={`Move ${label} item ${index + 1} down`} disabled={index === value.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={15} /></button><button type="button" className="icon-button danger" aria-label={`Remove ${label} item ${index + 1}`} onClick={() => onChange(path, value.filter((_, i) => i !== index))}><Trash2 size={15} /></button></div>}</div>{typeof item === 'object' && item ? <div className="nested-fields">{Object.entries(item).map(([key, child]) => <ValueField key={`${path}.${index}.${key}`} name={key} path={`${path}.${index}.${key}`} value={child} onChange={(childPath, next) => { const relative = childPath.slice(`${path}.${index}.`.length); onChange(path, value.map((old, i) => i === index ? setAtPath(old, relative, next) : old)); }} rootValue={rootValue} mediaItems={mediaItems} categories={categories} services={services} faqs={faqs} type={type} fixedArrays={fixedArrays} />)}</div> : <input aria-label={`${label} item ${index + 1}`} value={item ?? ''} onChange={e => onChange(path, value.map((old, i) => i === index ? e.target.value : old))} />}</div>)}</div>{!fixed && !limited && <button type="button" className="button secondary small-button" onClick={() => onChange(path, [...value, newArrayItem(path, value)])}><Plus size={15} /> Add item</button>}</fieldset>; }
  if (value && typeof value === 'object') return <fieldset className="object-field"><legend>{label}</legend><div className="nested-fields">{Object.entries(value).map(([key, child]) => <ValueField key={`${path}.${key}`} name={key} path={`${path}.${key}`} value={child} onChange={onChange} rootValue={rootValue} mediaItems={mediaItems} categories={categories} services={services} faqs={faqs} type={type} fixedArrays={fixedArrays} dynamicObjects={dynamicObjects} />)}</div>{dynamicObjects && <button type="button" className="button secondary small-button" onClick={() => { const key = window.prompt(`Add a ${label.toLowerCase()} field`); if (key && /^[A-Za-z][A-Za-z0-9 _-]{0,49}$/.test(key) && !Object.hasOwn(value, key)) onChange(path, { ...value, [key]: '' }); }}> <Plus size={15} /> Add field</button>}</fieldset>;
  if(name==='intro')return <label>Intro (two short paragraphs)<textarea rows={5} value={value||''} onChange={e=>onChange(path,e.target.value)}/><small>Separate the two paragraphs with a blank line.</small></label>;
  if(name==='body'&&type==='landing-pages')return <label>Section body (maximum 1200 characters)<textarea rows={6} maxLength={1200} value={value||''} onChange={e=>onChange(path,e.target.value)}/></label>;
  const multiline = typeof value === 'string' && (value.length > 90 || /description|paragraph|introduction|responsibilit|planning|requirement|answer|text|mission|vision|approach|credential/i.test(name));
  if (name === 'date' || name.endsWith('At')) return <label>{label}<input type="date" value={value ? new Date(value).toISOString().slice(0, 10) : ''} onChange={e => onChange(path, e.target.value || null)} /></label>;
  return <label>{label}{multiline ? <textarea rows={4} value={value ?? ''} onChange={e => onChange(path, e.target.value)} /> : <input type={name === 'order' ? 'number' : 'text'} value={value ?? ''} onChange={e => onChange(path, name === 'order' ? Number(e.target.value) : e.target.value)} />}</label>;
}
function ModelMediaField({path,value,onChange,mediaItems,hero}){
  const [files,setFiles]=useState([]),[uploaded,setUploaded]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const models=mediaItems.filter(asset=>asset.type?.startsWith('model/'));
  const existing=models.find(asset=>asset._id===value),selected=existing||(uploaded?._id===value?uploaded:null);
  const fallback=mediaItems.find(asset=>asset._id===hero.photo)||null;
  async function upload(){
    const modelFile=files.find(file=>/\.(glb|gltf)$/i.test(file.name));
    if(!modelFile){setError('Select one .glb or .gltf model file.');return;}
    setBusy(true);setError('');
    try{
      const form=new FormData();form.append('file',modelFile);form.append('folder','models');
      for(const resource of files.filter(file=>file!==modelFile)){form.append('resource',resource);form.append('resourcePath',resource.name);}
      const asset=await api('/admin/media',{method:'POST',body:form});setUploaded(asset);onChange(path,asset._id);setFiles([]);
    }catch(uploadError){setError(uploadError.message);}finally{setBusy(false);}
  }
  return <div className="field media-field model-media-field"><span className="field-label">Hero 3D model (.glb or .gltf)</span><p className="muted">Choose a model already in the media library or upload one. For .gltf, select its linked files from the same folder too.</p><div className="asset-controls"><select aria-label="Select hero 3D model" value={value||''} onChange={event=>onChange(path,event.target.value||null)}><option value="">No model selected</option>{models.map(asset=><option key={asset._id} value={asset._id}>{asset.name}</option>)}</select>{value&&<button type="button" className="button text" onClick={()=>onChange(path,null)}>Remove model</button>}</div><div className="asset-upload-row"><input type="file" multiple accept=".glb,.gltf,.bin,.jpg,.jpeg,.png,.webp,.ktx2,.basis" aria-label="Choose a GLB or glTF model and any linked files" onChange={event=>setFiles(Array.from(event.target.files||[]))}/><button type="button" className="button secondary" disabled={!files.length||busy} onClick={upload}>{busy?'Uploading…':'Upload model'}</button></div>{files.length>0&&<small>{files.map(file=>file.name).join(', ')}</small>}{error&&<p className="field-error" role="alert">{error}</p>}<div className="admin-model-preview"><span>Live model preview</span><ModelViewer media={selected?{url:selected.url,type:selected.type}:null} fallback={fallback?{url:fallback.url,altText:fallback.altText}:null} settings={hero.modelSettings} label="Homepage 3D model preview" loading="eager"/></div></div>;
}
function HomepageVideoField({path,value,onChange,mediaItems,media}){
  const [file,setFile]=useState(null),[uploaded,setUploaded]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const videos=mediaItems.filter(asset=>asset.type==='video/mp4'),existing=videos.find(asset=>asset._id===value),selected=existing||(uploaded?._id===value?uploaded:null);
  async function upload(){
    if(!file)return;
    setBusy(true);setError('');
    try{const form=new FormData();form.append('file',file);form.append('folder','homepage');const asset=await api('/admin/media',{method:'POST',body:form});setUploaded(asset);onChange(path,asset._id);setFile(null);}
    catch(uploadError){setError(uploadError.message);}finally{setBusy(false);}
  }
  const preview=selected?.url||adminVideoUrl(media.videoUrl);
  return <div className="field media-field"><span className="field-label">Media video</span><div className="asset-controls"><select aria-label="Select homepage video" value={value||''} onChange={event=>onChange(path,event.target.value||null)}><option value="">Choose an uploaded video or use a URL</option>{videos.map(asset=><option key={asset._id} value={asset._id}>{asset.name}</option>)}</select>{value&&<button type="button" className="button text" onClick={()=>onChange(path,null)}>Remove video</button>}</div><div className="asset-upload-row"><input type="file" accept="video/mp4,.mp4" aria-label="Upload homepage MP4 video" onChange={event=>setFile(event.target.files?.[0]||null)}/><button type="button" className="button secondary" disabled={!file||busy} onClick={upload}>{busy?'Uploading…':'Upload MP4'}</button></div>{preview&&preview.endsWith('.mp4')&&<video className="homepage-video-preview" src={preview} controls muted playsInline preload="metadata"/>}{error&&<p className="field-error" role="alert">{error}</p>}</div>;
}
function adminVideoUrl(value){
  if(typeof value!=='string')return '';
  try{const url=new URL(value);if(url.protocol!=='https:')return '';if(['youtube.com','www.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(url.hostname)){const id=url.hostname==='youtu.be'?url.pathname.slice(1):url.searchParams.get('v')||url.pathname.match(/\/embed\/([^/]+)/)?.[1];return id&&/^[\w-]{11}$/.test(id)?`https://www.youtube-nocookie.com/embed/${id}`:'';}if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(url.hostname)){const id=url.pathname.match(/\/(?:video\/)?(\d+)/)?.[1];return id?`https://player.vimeo.com/video/${id}`:'';}return url.pathname.toLowerCase().endsWith('.mp4')?url.toString():'';}catch{return '';}
}
function ServiceCardPreview({content,slug,mediaItems}){
  const cover=mediaItems.find(item=>item._id===content.coverImage),icon=mediaItems.find(item=>item._id===content.iconMediaId),style=content.cardStyle==='photo'&&cover?'photo':'icon';
  return <section className="service-preview panel"><div><h3>Live service card preview</h3><p className="muted">Hover or focus the card to inspect its alternate state.</p></div><Link className={`service-preview-card service-preview-${style}`} to="#preview" onClick={event=>event.preventDefault()}><span className="service-preview-number">/ {String(Number(content.order||0)+1).padStart(2,'0')}</span>{style==='photo'?<img className="preview-art" src={cover.url} alt={cover.altText||`${content.title||slug} in Pune`} width="640" height="480" loading="lazy"/>:icon?.url?<img className="preview-art preview-icon-image" src={icon.url} alt={icon.altText||`${content.title||slug} in Pune`} width="512" height="512" loading="lazy"/>:<span className="preview-art preview-fallback"><ServiceIcon slug={slug} size={74}/></span>}<strong>{content.title||'Service title'}</strong><span className="preview-hover"><span>{content.shortDescription||'Short service description'}</span><b>Learn more</b></span></Link></section>;
}
function HomepageServiceCardBackgrounds({backgrounds,mediaItems,onChange}){
  const [services,setServices]=useState([]),[error,setError]=useState(null),[picker,setPicker]=useState(null),[selectedAssets,setSelectedAssets]=useState({});
  useEffect(()=>{api('/admin/services?limit=100').then(data=>setServices((data.items||[]).filter(item=>item.status==='Published').slice(0,6))).catch(setError);},[]);
  function update(serviceId,mediaId){const next={...backgrounds};if(mediaId)next[serviceId]=mediaId;else delete next[serviceId];onChange(next);}
  return <section className="homepage-card-bg-section"><div className="homepage-card-bg-heading"><h2>Service card backgrounds</h2><p className="muted">Choose an image for each of the first six published services. Without an override, the service cover photo is used.</p></div>{error&&<ErrorBox error={error}/>}
    {services.map((service,index)=>{
      const content=service.published||{},serviceId=service._id,overrideId=backgrounds[serviceId],override=selectedAssets[serviceId]?.id===overrideId?selectedAssets[serviceId]:mediaItems.find(asset=>asset._id===overrideId),coverId=content.coverMediaId||content.coverImage,cover=mediaItems.find(asset=>asset._id===coverId),current=override||cover||null;
      const previewItem={id:serviceId,slug:service.slug,content:{...content,coverMediaId:cover,coverImage:cover}};
      return <article className="homepage-card-bg-row" key={serviceId}><div className="homepage-card-bg-controls"><h3>{String(index+1).padStart(2,'0')} · {content.title||service.slug}</h3><div className="homepage-card-bg-actions"><div className="homepage-card-bg-image">{current?<img src={current.url} alt={`${content.title||service.slug} in Pune`} width="640" height="480" loading="lazy"/>:<span aria-label="Wine gradient background"/>}</div><div><button type="button" className="button secondary" onClick={()=>setPicker(serviceId)}>Change image</button><button type="button" className="button text" onClick={()=>update(serviceId,null)}>Use service cover photo</button></div></div></div><div className="homepage-card-bg-live"><ServiceCard item={previewItem} index={index} homepage backgrounds={{[serviceId]:current}} previewHover onClick={event=>event.preventDefault()}/></div>{picker===serviceId&&<MediaModal onClose={()=>setPicker(null)} onSelect={(id,asset)=>{update(serviceId,id);if(asset)setSelectedAssets(currentAssets=>({...currentAssets,[serviceId]:asset}));setPicker(null);}}/>}</article>;
    })}
    {!error&&!services.length&&<p className="muted">No published services are available for the homepage.</p>}
  </section>;
}
function newArrayItem(path, current) {
  const key = path.split('.').at(-1);
  if (current.length && typeof current[0] === 'object' && current[0]) return Object.fromEntries(Object.entries(current[0]).map(([name, value]) => [name, typeof value === 'boolean' ? false : typeof value === 'number' ? current.length : nullish(value)]));
  if (key === 'sections') return { heading: '', body: '', imageMediaId: null, imageAltText: '' };
  if (key === 'whyChoose') return { title: '', description: '' };
  if (key === 'whyCards' || key === 'steps') return { title: '', description: '' };
  if (key === 'faqs') return { question: '', answer: '' };
  if (key === 'gallery') return { mediaId: null, caption: '', order: current.length, showOnHome: false };
  return '';
}
function nullish(value) { return typeof value === 'string' ? '' : value; }
function reorderArray(items, from, to) {
  const result = moveItem(items, from, to);
  return result.map((item, index) => item && typeof item === 'object' && Object.hasOwn(item, 'order') ? { ...item, order: index } : item);
}

function MediaModal({ onClose, onSelect }) {
  const [data, setData] = useState(null); const [error, setError] = useState(null); const [search, setSearch] = useState(''); const [file, setFile] = useState(null); const [busy, setBusy] = useState(false); const [folder, setFolder] = useState('');
  const load = useCallback(() => api(`/admin/media?limit=100${search ? `&search=${encodeURIComponent(search)}` : ''}${folder ? `&folder=${encodeURIComponent(folder)}` : ''}`).then(setData).catch(setError), [search, folder]); useEffect(() => { load(); }, [load]);
  async function upload() { if (!file) return; setBusy(true); setError(null); try { const form = new FormData(); form.append('file', file); form.append('folder', folder || 'media'); await api('/admin/media', { method: 'POST', body: form }); setFile(null); await load(); } catch (e) { setError(e); } finally { setBusy(false); } }
  const images=(data?.items||[]).filter(isImageAsset);
  return <div className="modal-backdrop" role="presentation" onMouseDown={e => e.target === e.currentTarget && onClose()}><section className="media-modal" role="dialog" aria-modal="true" aria-labelledby="media-modal-title"><div className="panel-title"><div><p className="eyebrow">Media library</p><h2 id="media-modal-title">Choose an image</h2></div><button className="icon-button" aria-label="Close media picker" onClick={onClose}><X /></button></div><ErrorBox error={error} /><div className="media-toolbar"><div className="searchbox"><Search size={16} /><input placeholder="Search images" value={search} onChange={e => setSearch(e.target.value)} /></div><input aria-label="Folder filter" placeholder="Folder" value={folder} onChange={e => setFolder(e.target.value)} /></div><div className="media-grid picker-grid">{images.map(item => <button className="media-tile" key={item._id} onClick={() => onSelect(item._id,item)}><img src={item.url} alt={item.altText || item.name || 'Media asset'} width="320" height="240" loading="lazy" /><span>{item.name}</span></button>)}</div>{data && !images.length && <p className="empty-state">No images match this filter.</p>}<div className="upload-row"><label className="button secondary"><Upload size={16} /> Upload image<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => setFile(e.target.files?.[0] || null)} /></label>{file && <span>{file.name}</span>}<button className="button primary" disabled={!file || busy} onClick={upload}>{busy ? 'Uploading…' : 'Upload'}</button></div></section></div>;
}

function MediaScreen() {
  const [data, setData] = useState(null); const [error, setError] = useState(null); const [search, setSearch] = useState(''); const [folder, setFolder] = useState(''); const [file, setFile] = useState(null); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/admin/media?limit=100${search ? `&search=${encodeURIComponent(search)}` : ''}${folder ? `&folder=${encodeURIComponent(folder)}` : ''}`).then(setData).catch(setError), [search, folder]); useEffect(() => { load(); }, [load]);
  async function upload() { if (!file) return; setBusy(true); try { const form = new FormData(); form.append('file', file); form.append('folder', folder || 'media'); await api('/admin/media', { method: 'POST', body: form }); setFile(null); await load(); } catch (e) { setError(e); } finally { setBusy(false); } }
  async function update(item, field) { const value = window.prompt(`Update ${field}`, item[field] || ''); if (value === null) return; try { await api(`/admin/media/${item._id}`, { method: 'PATCH', body: JSON.stringify({ [field]: value }) }); await load(); } catch (e) { setError(e); } }
  async function remove(item) { if (!window.confirm(`Delete “${item.name}”? The API checks all live and archived references.`)) return; try { await api(`/admin/media/${item._id}`, { method: 'DELETE' }); await load(); } catch (e) { setError(e); } }
  return <><Heading eyebrow="Assets" title="Media library" description="Upload and reuse approved images or MP4 video. Assets in use cannot be deleted." />
    <section className="panel upload-panel"><div><h2>Upload an image or video</h2><p className="muted">JPEG, PNG or WebP (5 MB), MP4 video (50 MB). Upload 3D models from Homepage content.</p></div><label className="button secondary"><Upload size={16} /> Choose file<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,.mp4" hidden onChange={e => setFile(e.target.files?.[0] || null)} /></label>{file && <span>{file.name}</span>}<label>Folder<input value={folder} onChange={e => setFolder(e.target.value)} placeholder="media or events" /></label><button className="button primary" disabled={!file || busy} onClick={upload}>{busy ? 'Uploading…' : 'Upload media'}</button></section>
    <ErrorBox error={error} /><div className="list-toolbar"><div className="searchbox"><Search size={16} /><input placeholder="Search name, caption or alt text" value={search} onChange={e => setSearch(e.target.value)} /></div><input placeholder="Filter folder" value={folder} onChange={e => setFolder(e.target.value)} /></div>
    {!data ? <PageState loading={!error} error={error} /> : data.items.length ? <div className="media-grid">{data.items.map(item => <article className="media-card" key={item._id}><MediaAssetPreview asset={item}/><div className="media-card-body"><strong>{item.name}</strong><small>{item.type} · {item.folder} · {Math.ceil(item.size / 1024)} KB</small><div className="media-card-actions"><button className="button text" onClick={() => update(item, 'name')}>Rename</button>{isImageAsset(item)&&<button className="button text" onClick={() => update(item, 'altText')}>Alt text</button>}<button className="button text" onClick={() => update(item, 'caption')}>Caption</button><button className="button text" onClick={() => update(item, 'folder')}>Folder</button><button className="icon-button danger" aria-label={`Delete ${item.name}`} onClick={() => remove(item)}><Trash2 size={16} /></button></div></div></article>)}</div> : <div className="panel empty-state"><div className="empty-icon"><Image /></div><h2>Your media library is empty</h2><p>Upload an approved image or video to use it on the website.</p></div>}
  </>;
}

function SettingsScreen({onTotpEnabled,totpEnabled}) {
  const [data, setData] = useState(null); const [value, setValue] = useState({}); const [baseline, setBaseline] = useState(''); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [toast, setToast] = useToast(); const mediaItems = useMediaItems(); const dirty = JSON.stringify(value) !== baseline; useDirtyGuard(dirty);
  useEffect(() => { api('/admin/settings').then(d => { setData(d); const copy = { ...d }; delete copy._id; delete copy.__v; delete copy.key; delete copy.createdAt; delete copy.updatedAt; setValue(copy); setBaseline(JSON.stringify(copy)); }).catch(setError); }, []);
  async function save() { setBusy(true); try { const result = await api('/admin/settings', { method: 'PUT', body: JSON.stringify(value) }); setData(result); const copy = { ...result }; delete copy._id; delete copy.__v; delete copy.key; delete copy.createdAt; delete copy.updatedAt; setValue(copy); setBaseline(JSON.stringify(copy)); setToast('Settings saved.'); } catch (e) { setError(e); } finally { setBusy(false); } }
  return <><Heading eyebrow="Business details" title="Contact & settings" description="These details are used across the public website." actions={<button className="button primary" onClick={save} disabled={busy || !dirty}><Save size={16} /> Save settings</button>} /><PageState loading={!data && !error} error={error}>{data && <><section className="panel form-panel"><ObjectEditor value={value} onChange={setValue} mediaItems={mediaItems} dynamicObjects /></section><ErrorBox error={error} />{toast && <div className="toast" role="status">{toast}</div>}</>}</PageState><TotpSetup enabled={totpEnabled} onEnabled={onTotpEnabled}/></>;
}

function TotpSetup({enabled,onEnabled}) {
  const [setup,setSetup]=useState(null);const [code,setCode]=useState('');const [recoveryCodes,setRecoveryCodes]=useState([]);const [error,setError]=useState(null);const [busy,setBusy]=useState(false);
  async function start(){setBusy(true);setError(null);try{setSetup(await api('/admin/auth/totp/setup',{method:'POST',body:JSON.stringify({})}));}catch(e){setError(e);}finally{setBusy(false);}}
  async function confirm(event){event.preventDefault();setBusy(true);setError(null);try{const result=await api('/admin/auth/totp/confirm',{method:'POST',body:JSON.stringify({code})});setRecoveryCodes(result.recoveryCodes);setSetup(null);onEnabled();}catch(e){setError(e);}finally{setBusy(false);}}
  return <section className="panel form-panel"><h2>Two-factor sign-in</h2>{enabled?<p>Two-factor sign-in is enabled for this account.</p>:!setup?<><p>Use an authenticator app to add a verification step to admin sign-in.</p><button className="button secondary" type="button" onClick={start} disabled={busy}>{busy?'Preparing…':'Set up two-factor sign-in'}</button></>:<><p>Scan the QR code with your authenticator app, or enter the secret manually.</p><img src={setup.qrCodeDataUrl} alt="Two-factor setup QR code" width="220" height="220" loading="lazy" style={{width:220,maxWidth:'100%'}}/><label>Secret<input readOnly value={setup.secret}/></label><form className="stack" onSubmit={confirm}><label>6-digit code<input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event=>setCode(event.target.value)} required/></label><button className="button primary" disabled={busy}>{busy?'Confirming…':'Confirm and enable'}</button></form></>}{recoveryCodes.length>0&&<div role="status"><h3>Save these one-time recovery codes</h3><p>Each code can be used once. They will not be shown again.</p><ul>{recoveryCodes.map(item=><li key={item}><code>{item}</code></li>)}</ul></div>}<ErrorBox error={error}/></section>;
}

function SeoScreen() {
  const [data, setData] = useState(null); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [selected, setSelected] = useState('defaults'); const [draft, setDraft] = useState({}); const [baseline, setBaseline] = useState('{}'); const [toast, setToast] = useToast(); const [showMedia, setShowMedia] = useState(false); const dirty = JSON.stringify(draft) !== baseline; useDirtyGuard(dirty);
  const load = useCallback(() => api('/admin/seo').then(d => { setData(d); const value = selected === 'defaults' ? d.defaults || {} : d.pages.find(page => page.slug === selected)?.seo || {}; setDraft(value); setBaseline(JSON.stringify(value)); }).catch(setError), [selected]); useEffect(() => { load(); }, [load]);
  function choosePage(slug) { if (dirty && !window.confirm('Discard unsaved SEO edits?')) return; setSelected(slug); }
  async function save() { setBusy(true); try { const result = selected === 'defaults' ? await api('/admin/seo/defaults', { method: 'PUT', body: JSON.stringify(draft) }) : await api(`/admin/seo/pages/${selected}`, { method: 'PUT', body: JSON.stringify(draft) }); setToast('SEO settings saved.'); if (selected === 'defaults') setDraft(result); await load(); } catch (e) { setError(e); } finally { setBusy(false); } }
  return <><Heading eyebrow="Search appearance" title="SEO" description="Page SEO saves live immediately. Content drafts remain separate." /><PageState loading={!data && !error} error={error}>{data && <div className="split-layout"><section className="panel"><h2>Choose a page</h2><button className={`seo-page ${selected === 'defaults' ? 'active' : ''}`} onClick={() => choosePage('defaults')}>Site defaults</button>{data.pages.map(page => <button key={page.slug} className={`seo-page ${selected === page.slug ? 'active' : ''}`} onClick={() => choosePage(page.slug)}>{pageLabel(page.slug)}</button>)}</section><section className="panel form-panel"><h2>{selected === 'defaults' ? 'Default SEO' : pageLabel(selected)}</h2><ErrorBox error={error} />{dirty && <p className="unsaved-note">Unsaved SEO edits</p>}<label>Title<input maxLength={100} value={draft.title || ''} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label><label>Description<textarea rows={4} maxLength={300} value={draft.description || ''} onChange={e => setDraft({ ...draft, description: e.target.value })} /></label><label>Sharing image ID<input readOnly value={draft.shareImage || ''} placeholder="No image selected" /></label><button type="button" className="button secondary" onClick={() => setShowMedia(true)}>Choose sharing image</button>{draft.shareImage && <button type="button" className="button text" onClick={() => setDraft({ ...draft, shareImage: null })}>Remove image</button>}<label>Canonical URL<input type="url" value={draft.canonicalUrl || ''} onChange={e => setDraft({ ...draft, canonicalUrl: e.target.value })} /></label><label className="switch-field"><span>Hide from search engines</span><input type="checkbox" checked={draft.noIndex || false} onChange={e => setDraft({ ...draft, noIndex: e.target.checked })} /><span className="switch-track" /></label><button className="button primary" disabled={busy || !dirty} onClick={save}><Save size={16} /> Save SEO</button>{toast && <div className="toast inline" role="status">{toast}</div>}{showMedia && <MediaModal onClose={() => setShowMedia(false)} onSelect={id => { setDraft({ ...draft, shareImage: id }); setShowMedia(false); }} />}</section></div>}</PageState></>;
}

function UsersScreen({currentAdminId}) {
  const [data, setData] = useState(null); const [error, setError] = useState(null); const [creating, setCreating] = useState(false); const [form, setForm] = useState({ name: '', email: '', password: '' }); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/admin/users?limit=100').then(setData).catch(setError), []); useEffect(() => { load(); }, [load]);
  async function create(event) { event.preventDefault(); setBusy(true); try { await api('/admin/users', { method: 'POST', body: JSON.stringify(form) }); setForm({ name: '', email: '', password: '' }); setCreating(false); await load(); } catch (e) { setError(e); } finally { setBusy(false); } }
  async function update(user, body) { try { await api(`/admin/users/${user._id}`, { method: 'PATCH', body: JSON.stringify(body) }); await load(); } catch (e) { setError(e); } }
  async function reset(user) { const password = window.prompt(`New password for ${user.email} (at least 12 characters)`); if (!password) return; const body={password};if(String(user._id)===String(currentAdminId)){body.currentPassword=window.prompt('Current password');if(!body.currentPassword)return;}try { await api(`/admin/users/${user._id}/reset-password`, { method: 'POST', body: JSON.stringify(body) }); window.alert('Password reset. Existing sessions were ended.'); } catch (e) { setError(e); } }
  return <><Heading eyebrow="Access" title="Admin accounts" description="All admins have equal access to every screen." actions={<button className="button primary" onClick={() => setCreating(!creating)}><Plus size={16} /> Add admin</button>} />{error && <ErrorBox error={error} />}{creating && <form className="panel form-grid create-admin" onSubmit={create}><label>Name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label>Email<input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label>Temporary password<input type="password" minLength={12} required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label><button className="button primary" disabled={busy}>Create admin</button></form>}<PageState loading={!data && !error} error={!data ? error : null}>{data && <div className="panel table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Last login</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.items.map(user => <tr key={user._id}><td><input className="inline-edit" defaultValue={user.name} aria-label={`Name for ${user.email}`} onBlur={e => e.target.value !== user.name && update(user, { name: e.target.value })} /></td><td>{user.email}</td><td>{formatDate(user.lastLogin)}</td><td><span className={`status ${user.active ? 'status-published' : 'status-archived'}`}>{user.active ? 'Active' : 'Inactive'}</span></td><td className="table-actions"><button className="button text" onClick={() => reset(user)}>Reset password</button><button className="button text" disabled={!user.active} onClick={() => window.confirm(`Deactivate ${user.email}?`) && update(user, { active: false })}>Deactivate</button></td></tr>)}</tbody></table></div>}</PageState></>;
}

function LogsScreen() {
  const [data, setData] = useState(null); const [error, setError] = useState(null); const [action, setAction] = useState('');
  useEffect(() => { const query = new URLSearchParams({ limit: '100' }); if (action) query.set('action', action); api(`/admin/audit-logs?${query}`).then(setData).catch(setError); }, [action]);
  return <><Heading eyebrow="Security history" title="Activity logs" description="A record of administrative changes and account activity." /><div className="list-toolbar"><label>Filter by action<input value={action} onChange={e => setAction(e.target.value)} placeholder="e.g. content_published" /></label></div><PageState loading={!data && !error} error={error}>{data && <div className="panel table-wrap"><table><thead><tr><th>Action</th><th>Admin</th><th>Record type</th><th>Changed fields</th><th>Time</th></tr></thead><tbody>{data.items.map((item, i) => <tr key={item._id || i}><td>{item.action.replaceAll('_', ' ')}</td><td>{item.adminId?.name || 'System'}</td><td>{item.targetType}</td><td>{item.changedFields?.join(', ') || '—'}</td><td>{item.time ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.time)) : '—'}</td></tr>)}</tbody></table></div>}</PageState></>;
}

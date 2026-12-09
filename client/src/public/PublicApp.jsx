import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Instagram, MapPin, Menu, Phone, Shield, ShieldCheck, Users, X } from 'lucide-react';
import { api } from '../admin/api.js';
import './public.css';

const navigation = [['Home', '/'], ['About', '/about'], ['Services', '/services'], ['Events', '/events'], ['Training', '/training'], ['Team', '/team'], ['Contact', '/contact']];

function usePublicData(path, previewPath) {
  const location = useLocation(); const preview = new URLSearchParams(location.search).get('preview') === 'true';
  const [state, setState] = useState({ loading: true, data: null, isPreview: false, error: '', status: 0 });
  useEffect(() => {
    let alive = true;
    async function load() {
      setState({ loading: true, data: null, isPreview: false, error: '', status: 0 });
      try {
        if (preview && previewPath) {
          try { const draft = await api(previewPath); const published = await api(path).catch(() => null); const content = draft.content ? await hydratePreview(draft.content) : draft.content; if (alive) { setState({ loading: false, data: { ...(published || {}), ...draft, content }, isPreview: true, error: '', status: 200 }); return; } }
          catch (error) { if (error.status !== 401 && error.status !== 403) throw error; }
        }
        const data = await api(path); if (alive) setState({ loading: false, data, isPreview: false, error: '', status: 200 });
      } catch (error) { if (alive) setState({ loading: false, data: null, isPreview: false, error: error.message, status: error.status || 0 }); }
    }
    load(); return () => { alive = false; };
  }, [path, previewPath, preview]);
  useEffect(() => { if (state.data) applyClientSeo(state.data, preview); }, [state.data, preview]);
  return state;
}
function applyClientSeo(data, preview) {
  const content=data.content||{}; const seo=data.seo||content.seo||{};
  const title=seo.title||content.title||content.heading||document.title||'R.G. Bouncer & Bodyguard';
  const description=seo.description||content.shortDescription||content.paragraph||content.description||'';
  const canonical=seo.canonicalUrl||`${window.location.origin}${window.location.pathname}`;
  document.title=title;
  const setMeta=(selector,attributes,value)=>{if(value==null||value==='')return;let element=document.head.querySelector(selector);if(!element){element=document.createElement('meta');Object.entries(attributes).forEach(([key,item])=>element.setAttribute(key,item));document.head.append(element);}element.content=String(value);};
  setMeta('meta[name="description"]',{name:'description'},description);
  setMeta('meta[property="og:title"]',{property:'og:title'},title);
  setMeta('meta[property="og:description"]',{property:'og:description'},description);
  setMeta('meta[property="og:url"]',{property:'og:url'},canonical);
  if(seo.shareImage?.url)setMeta('meta[property="og:image"]',{property:'og:image'},seo.shareImage.url);
  let canonicalLink=document.head.querySelector('link[rel="canonical"]');if(!canonicalLink){canonicalLink=document.createElement('link');canonicalLink.rel='canonical';document.head.append(canonicalLink);}canonicalLink.href=canonical;
  let robots=document.head.querySelector('meta[name="robots"]');if(preview||seo.noIndex){if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.append(robots);}robots.content='noindex,nofollow';}else if(robots)robots.remove();
}
async function hydratePreview(value) {
  const mediaResponse = await api('/admin/media?limit=100').catch(() => ({ items: [] }));
  const media = new Map((mediaResponse.items || []).map(asset => [asset._id, { id: asset._id, url: asset.url, altText: asset.altText }]));
  const imageKeys = new Set(['mediaId','coverImage','photo','image','shareImage','logoMediaId','faviconMediaId']);
  function visit(current, key = '') {
    if (Array.isArray(current)) return current.map(item => visit(item));
    if (current && typeof current === 'object') return Object.fromEntries(Object.entries(current).map(([childKey, child]) => [childKey, visit(child, childKey)]));
    if (imageKeys.has(key)) return current ? media.get(String(current)) || null : null;
    return current;
  }
  return visit(value);
}
function useSettings() { const [settings, setSettings] = useState(null); useEffect(() => { api('/public/settings').then(value => { if (value.faviconMediaId?.url) { let icon = document.querySelector('link[rel="icon"]'); if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.append(icon); } icon.href = cloudinarySize(value.faviconMediaId.url, 64); } setSettings(value); }).catch(() => setSettings({})); }, []); return settings; }
function Picture({ media, className = '', alt = '', priority = false }) {
  if (!media?.url) return <div className={`image-placeholder ${className}`} aria-label={alt || 'Photo placeholder'}><ShieldCheck size={26} /></div>;
  const src = cloudinarySize(media.url, 1400);
  return <img className={className} src={src} alt={media.altText || alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} />;
}
function cloudinarySize(url, width) { return url.includes('/image/upload/') ? url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width},c_limit/`) : url; }
function PreviewBanner() { return <div className="draft-banner"><Shield size={15} /> Draft preview <span>This preview is private to signed-in admins.</span></div>; }
function Loading() { return <div className="public-state"><div className="public-spinner" />Loading page…</div>; }
function Failure({ message, status }) { if (status === 404) return <NotFound settings={{}} services={[]}/>; return <div className="public-state public-error"><h1>We couldn’t load this page</h1><p>{message || 'Please try again in a moment.'}</p></div>; }
function usePageData(slug) { return usePublicData(`/public/pages/${slug}`, `/admin/pages/${slug}/preview`); }

function Header({ settings }) {
  const [open, setOpen] = useState(false); const location = useLocation(); useEffect(() => setOpen(false), [location.pathname]);
  return <header className="site-header"><div className="header-inner"><Link to="/" className="site-brand" aria-label={settings?.businessName || 'Home'}>{settings?.logoMediaId?.url ? <img src={cloudinarySize(settings.logoMediaId.url, 260)} alt={settings.businessName || ''} /> : <span className="brand-shield"><ShieldCheck size={23} /></span>}<span>{settings?.businessName || 'R.G. Bouncer & Bodyguard'}</span></Link><button className="mobile-menu-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close navigation' : 'Open navigation'}>{open ? <X /> : <Menu />}</button><nav className={`main-navigation ${open ? 'navigation-open' : ''}`} aria-label="Main navigation">{navigation.map(([name, href]) => <Link key={href} className={location.pathname === href ? 'current' : ''} to={href}>{name}</Link>)}<Link className="book-button" to="/get-a-quote">Book Security <ArrowUpRight size={15} /></Link></nav></div></header>;
}
function Footer({ settings, services }) {
  const links = settings?.socialLinks || {}; return <footer className="site-footer"><div className="footer-main"><div className="footer-brand"><Link to="/" className="footer-logo"><ShieldCheck size={23} />{settings?.businessName || 'R.G. Bouncer & Bodyguard'}</Link><p>Security enquiries and service information.</p>{Object.entries(links).filter(([, url]) => typeof url === 'string' && url).map(([name, url]) => <a className="social-link" href={url} key={name} target="_blank" rel="noreferrer"><Instagram size={15} />{name}</a>)}</div><div><h2>Navigation</h2><ul>{navigation.slice(1).map(([name, href]) => <li key={href}><Link to={href}>{name}</Link></li>)}</ul></div><div><h2>Services</h2><ul>{(services || []).slice(0, 4).map(item => <li key={item.slug}><Link to={`/services/${item.slug}`}>{item.content?.title}</Link></li>)}</ul>{!services?.length && <Link to="/services">View services</Link>}</div><div><h2>Location & contact</h2><address>{settings?.address && <span><MapPin size={15} />{settings.address}</span>}{settings?.phone1 && <a href={telUrl(settings.phone1)}><Phone size={15} />{settings.phone1}</a>}{settings?.phone2 && <a href={telUrl(settings.phone2)}><Phone size={15} />{settings.phone2}</a>}{settings?.email && <a href={`mailto:${settings.email}`}>{settings.email}</a>}</address></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {settings?.businessName || 'R.G. Bouncer & Bodyguard'}</span><Link to="/privacy">Privacy policy</Link></div></footer>;
}
function Shell({ children, settings, services, preview }) { return <>{preview && <PreviewBanner />}<Header settings={settings} />{children}<Footer settings={settings} services={services} /></>; }

function HomePage({ settings }) {
  const { data, loading, error, isPreview } = usePublicData('/public/homepage', '/admin/homepage/preview');
  const [filter, setFilter] = useState('all'); const [openFaq, setOpenFaq] = useState(null);
  if (loading) return <Loading />; if (error || !data?.content) return <Failure message={error || 'Homepage content is not available.'} />;
  const home = data.content; const services = data.services || []; const gallery = data.gallery || []; const photos = filter === 'all' ? gallery : gallery.filter(photo => photo.category?.slug === filter);
  const settingsValue = settings || {};
  return <Shell settings={settingsValue} services={services} preview={isPreview}><main className="home-main">
    <section className="hero"><Picture media={home.hero?.photo} className="hero-photo" alt={home.hero?.headline} priority /><div className="hero-shade" /><div className="container hero-inner"><div className="hero-copy"><p className="eyebrow">{home.hero?.label}</p><h1>{home.hero?.headline}</h1><p>{home.hero?.paragraph}</p><div className="hero-buttons">{settingsValue.phone1 && <a className="button button-red" href={telUrl(settingsValue.phone1)}><Phone size={16} />Call Us</a>}{settingsValue.whatsappNumber && <a className="button button-outline" href={whatsappUrl(settingsValue.whatsappNumber)} target="_blank" rel="noreferrer">WhatsApp Us <ArrowUpRight size={16} /></a>}</div></div><aside className="hero-info"><span><ShieldCheck size={20} /></span><div><strong>{home.hero?.infoCardTitle}</strong><p>{home.hero?.infoCardText}</p></div><ArrowRight size={17} /></aside></div></section>
    <section className="about-blurb"><div className="container narrow center"><p className="eyebrow">About our agency</p><h2>{home.about?.heading}</h2><p>{home.about?.paragraph}</p><div className="tag-row">{home.about?.tags?.slice(0, 2).map(tag => <span key={tag}>{tag}</span>)}</div><Link className="text-link" to="/about">About R.G. <ArrowRight size={14} /></Link></div></section>
    <section className="team-intro section-white"><div className="container narrow center"><h2>{home.teamApproach?.heading}</h2><p>{home.teamApproach?.paragraph}</p><Picture media={home.teamApproach?.photo} alt={home.teamApproach?.heading} className="team-wide-photo" /></div></section>
    {services.length > 0 && <section className="services-section section-soft"><div className="container"><SectionTitle eyebrow="What we do" title="Our Services" description="Explore the services available for your requirements." /><div className="service-grid">{services.slice(0, 6).map((service, index) => <ServiceCard key={service.id || service.slug} item={service} index={index} />)}</div></div></section>}
    {!!home.whyCards?.length && <section className="why-section section-white"><div className="container"><SectionTitle title="Why Choose R.G.?" /><div className="why-grid">{home.whyCards.slice(0, 4).map((card, index) => { const Icon = [ShieldCheck, ClipboardIcon, Users, Check][index]; return <article className="why-card" key={card.title}><span><Icon size={18} /></span><div><h3>{card.title}</h3><p>{card.description}</p></div></article>; })}</div></div></section>}
    {gallery.length > 0 && <section className="gallery-section section-soft"><div className="container"><SectionTitle eyebrow="Selected work" title="Events & Gallery" description="Browse selected event photographs." /><div className="gallery-filters"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button>{data.galleryCategories?.map(category => <button key={category.id} className={filter === category.slug ? 'active' : ''} onClick={() => setFilter(category.slug)}>{category.name}</button>)}</div><div className="gallery-grid">{photos.map((photo, i) => <Link to={`/events/${photo.eventSlug}`} className="gallery-photo" key={`${photo.eventSlug}-${photo.order}-${i}`}><Picture media={photo.mediaId} alt={photo.caption || photo.eventTitle} /><span>{photo.caption || photo.eventTitle}</span></Link>)}</div><div className="center"><Link className="button button-dark" to="/events">View all events <ArrowRight size={15} /></Link></div></div></section>}
    {!!home.steps?.length && <section className="steps-section"><div className="container"><SectionTitle eyebrow="A clear process" title="How We Work" description="Four steps guide the process from enquiry to confirmed service." /><div className="steps-grid">{home.steps.slice(0, 4).map((step, i) => <article key={step.title}><span className="step-number">{String(i + 1).padStart(2, '0')}</span><h3>{step.title}</h3><p>{step.description}</p></article>)}</div></div></section>}
    {!!data.faqs?.length && <section className="faq-section section-white"><div className="container narrow"><SectionTitle title="Frequently Asked Questions" /><div className="faq-list">{data.faqs.map((faq, i) => <details key={faq.id} open={openFaq === i} onToggle={event => event.currentTarget.open && setOpenFaq(i)}><summary>{faq.content?.question}<ChevronDown size={17} /></summary><p>{faq.content?.answer}</p></details>)}</div></div></section>}
    <QuoteSection home={home} settings={settingsValue} services={services} privacy />
  </main></Shell>;
}
function ClipboardIcon({ size }) { return <Clock3 size={size} />; }
function whatsappUrl(number, message = '') { let digits = String(number || '').replace(/\D/g, ''); if (digits && !digits.startsWith('91')) digits = `91${digits}`; return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`; }
function SectionTitle({ eyebrow, title, description }) { return <div className="section-title center">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2>{description && <p>{description}</p>}</div>; }
function ServiceCard({ item, index }) { const content = item.content || {}; return <Link className="service-card" to={`/services/${item.slug}`}><Picture media={content.coverImage} alt={content.title} /><span className="service-index">{String(index + 1).padStart(2, '0')}</span><div className="service-card-copy"><h3>{content.title}</h3><p>{content.shortDescription}</p><span className="card-arrow"><ArrowUpRight size={16} /></span></div></Link>; }

function QuoteSection({ home, settings, services, privacy }) {
  const [submitted, setSubmitted] = useState(false);
  function submit(event) { event.preventDefault(); setSubmitted(true); }
  return <section className="quote-section" id="quote"><div className="container quote-layout"><aside className="quote-contact"><p className="eyebrow">{home.quoteCard?.label}</p><h2>{home.quoteCard?.heading}</h2><p>{home.quoteCard?.text}</p>{settings.address&&<div className="contact-chip"><MapPin size={16} />{settings.address}</div>}{[settings.phone1, settings.phone2].filter(Boolean).map(phone => <a className="contact-chip" href={telUrl(phone)} key={phone}><Phone size={16} />{phone}</a>)}</aside><section className="quote-form-card"><p className="eyebrow">Free consultation</p><h2>Get a Quote</h2><p>Share a few details and our team can follow up.</p><QuoteForm services={services} privacy={privacy} whatsappNumber={settings.whatsappNumber} onSubmit={submit} submitted={submitted} /></section></div></section>;
}
function telUrl(number) { return `tel:${String(number || '').replace(/[^\d+]/g, '')}`; }
function QuoteForm({ services, privacy, onSubmit, submitted, whatsappNumber }) {
  const formRef = useRef(null);
  function sendWhatsApp() {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const fields = new FormData(form);
    const service = services.find(item => String(item.id) === fields.get('serviceId'));
    const message = [`Name: ${fields.get('name')}`, `Contact: ${fields.get('phone')}`, `Service: ${service?.content?.title || ''}`, `Location: ${fields.get('location')}`, fields.get('details') ? `Details: ${fields.get('details')}` : ''].filter(Boolean).join('\n');
    if (whatsappNumber) window.open(whatsappUrl(whatsappNumber, message), '_blank', 'noopener,noreferrer');
  }
  return <form ref={formRef} className="quote-form" onSubmit={onSubmit}><label>Your Name<input name="name" autoComplete="name" required /></label><label>Contact Number<input name="phone" type="tel" autoComplete="tel" required /></label><label>Service Category<select name="serviceId" required defaultValue=""><option value="" disabled>Select a service</option>{services.map(service => <option value={service.id} key={service.id}>{service.content?.title}</option>)}</select></label><label>Event Location<input name="location" autoComplete="address-level2" required /></label><label className="form-wide">Services needed and number of guards<textarea name="details" rows="3" placeholder="Share any additional details" /></label>{privacy && <p className="privacy-note">Information submitted will be handled in line with our <Link to="/privacy">privacy policy</Link>.</p>}<div className="form-buttons"><button className="button button-red" type="submit">Request a Free Quote <ArrowRight size={15} /></button>{whatsappNumber&&<button className="button button-outline-dark" type="button" onClick={sendWhatsApp}>Send via WhatsApp <ArrowUpRight size={15} /></button>}</div>{submitted && <p role="status" className="form-status">This enquiry form is not connected yet.</p>}</form>;
}

function AboutPage({ settings, services }) {
  const { data, loading, error, isPreview } = usePageData('about');
  if (loading) return <Loading />; if (error) return <Failure message={error} />; const content = data?.content || {}; return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={content.heading} text={content.paragraph} image={content.image} /><section className="inner-copy container"><div className="inner-copy-grid"><div><p className="eyebrow">About our agency</p><h2>{content.mission && 'Our mission'}</h2>{content.mission && <p>{content.mission}</p>}{content.vision && <><h2>Our vision</h2><p>{content.vision}</p></>}{content.approach && <><h2>Our approach</h2><p>{content.approach}</p></>}</div><div>{content.values?.length > 0 && <><h2>Values</h2><ul className="plain-list">{content.values.map(v => <li key={v}>{v}</li>)}</ul></>}{content.credentials?.length > 0 && <><h2>Credentials</h2><ul className="plain-list">{content.credentials.map(v => <li key={v}>{v}</li>)}</ul></>}{content.button?.label && <Link className="button button-red" to={content.button.url || '/get-a-quote'}>{content.button.label} <ArrowRight size={16} /></Link>}</div></div></section><div className="center section-pad"><Link className="button button-red" to="/get-a-quote">Discuss a requirement</Link></div></Shell>;
}
function PageHero({ title, text, image }) { return <section className="page-hero"><div className="container"><nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={14}/><span aria-current="page">{title}</span></nav><div className="page-hero-inner"><div><p className="eyebrow">R.G. Bouncer & Bodyguard</p><h1>{title}</h1><p>{text}</p></div>{image && <Picture media={image} alt={title} />}</div></div></section>; }

function ServicesPage({ settings }) {
  const { data: page, loading, error, isPreview } = usePageData('services'); const [services, setServices] = useState([]); useEffect(() => { api('/public/services').then(setServices).catch(() => {}); }, []);
  if (loading) return <Loading />; if (error) return <Failure message={error} />; return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image} />{services.length > 0 && <section className="services-section section-soft"><div className="container"><div className="service-grid">{services.map((item, index) => <ServiceCard key={item.id} item={item} index={index} />)}</div></div></section>}</Shell>;
}
function ServiceDetail({ settings, services = [] }) {
  const { slug } = useParams(); const { data, loading, error, status, isPreview } = usePublicData(`/public/services/${slug}`, null); const [previewData, setPreviewData] = useState(null); const [isDraft, setIsDraft] = useState(false);
  useEffect(() => { let live = true; const params = new URLSearchParams(window.location.search); if (params.get('preview') !== 'true') return; (async () => { try { const list = await api(`/admin/services?limit=100&search=${encodeURIComponent(slug)}`); const item = list.items?.find(record => record.slug === slug); if (item) { const draft = await api(`/admin/services/${item._id}/preview`); const content = await hydratePreview(draft.content); if (live) { setPreviewData({ slug: draft.slug, content }); setIsDraft(true); } } } catch { /* Published content stays available to anonymous visitors. */ } })(); return () => { live = false; }; }, [slug]);
  if (loading && !previewData) return <Loading />;
  if ((error || !data) && !previewData) return <Failure message={error || 'Service not found.'} status={status} />;
  const item = previewData || data; const c = item.content || {};
  return <Shell settings={settings} services={services} preview={isPreview || isDraft}>
    <PageHero title={c.title} text={c.shortDescription || c.description} image={c.coverImage} />
    <section className="inner-copy container"><h2>Service details</h2><p>{c.description}</p>
      {c.planning && <><h2>Planning</h2><p>{c.planning}</p></>}
      {c.inclusions?.length > 0 && <><h2>What’s included</h2><ul className="plain-list">{c.inclusions.map(x => <li key={x}>{x}</li>)}</ul></>}
      {c.useCases?.length > 0 && <><h2>Common requirements</h2><ul className="plain-list">{c.useCases.map(x => <li key={x}>{x}</li>)}</ul></>}
      {c.gallery?.length > 0 && <div className="gallery-grid">{c.gallery.map((photo,i) => <Picture key={i} media={photo.mediaId} alt={photo.caption || c.title} />)}</div>}
      {c.faqs?.length > 0 && <div className="faq-list">{c.faqs.map((faq,i) => <details key={i}><summary>{faq.question}<ChevronDown size={16}/></summary><p>{faq.answer}</p></details>)}</div>}
      <Link className="button button-red" to="/get-a-quote">Request a quote</Link>
    </section>
  </Shell>;
}

function EventsPage({ settings, services = [] }) {
  const { data: page, loading, error, isPreview } = usePageData('events'); const [data, setData] = useState({ events: [], categories: [] }); const [filter,setFilter]=useState('all'); useEffect(() => { api('/public/events').then(setData).catch(() => {}); }, []);
  if (loading) return <Loading />; if (error) return <Failure message={error} />; const events = data.events.filter(item => filter === 'all' || item.category?.slug === filter); return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image} /><section className="section-soft section-pad"><div className="container"><div className="gallery-filters"><button className={filter==='all'?'active':''} onClick={()=>setFilter('all')}>All</button>{data.categories.map(c=><button key={c.id} className={filter===c.slug?'active':''} onClick={()=>setFilter(c.slug)}>{c.name}</button>)}</div><div className="service-grid">{events.map((item,i)=><EventCard key={item.id} item={item} index={i} />)}</div>{!events.length && <p className="empty-copy">No events are published yet.</p>}</div></section></Shell>;
}
function EventCard({ item, index }) { return <Link className="service-card" to={`/events/${item.slug}`}><Picture media={item.content?.coverImage || item.content?.gallery?.[0]?.mediaId} alt={item.content?.title} /><span className="service-index">{String(index+1).padStart(2,'0')}</span><div className="service-card-copy"><h3>{item.content?.title}</h3><p>{[item.category?.name,item.content?.city].filter(Boolean).join(' · ')}</p><span className="card-arrow"><ArrowUpRight size={16}/></span></div></Link>; }
function EventDetail({ settings, services = [] }) { const {slug}=useParams();const {data,loading,error,status,isPreview}=usePublicData(`/public/events/${slug}`,null);const [draft,setDraft]=useState(null);useEffect(()=>{let live=true;if(new URLSearchParams(window.location.search).get('preview')==='true'){(async()=>{try{const list=await api(`/admin/events?limit=100&search=${encodeURIComponent(slug)}`);const item=list.items?.find(x=>x.slug===slug);if(item){const p=await api(`/admin/events/${item._id}/preview`);const [content,categories]=await Promise.all([hydratePreview(p.content),api('/admin/events/categories')]);const category=categories.find(c=>String(c._id)===String(p.content.categoryId));if(live)setDraft({slug:p.slug,content,category:category?{id:category._id,name:category.name,slug:category.slug}:null});}}catch{}})();}return()=>{live=false;};},[slug]);if(loading&&!draft)return <Loading/>;if((error||!data)&&!draft)return <Failure message={error||'Event not found.'} status={status}/>;const event=draft||data,c=event.content||{};return <Shell settings={settings} services={services} preview={isPreview||!!draft}><PageHero title={c.title} text={[event.category?.name,c.city].filter(Boolean).join(' · ')} image={c.coverImage}/><section className="inner-copy container"><p>{c.description}</p>{c.requirements&&<><h2>General requirements</h2><p>{c.requirements}</p></>}{c.gallery?.length>0&&<div className="gallery-grid">{c.gallery.map((photo,i)=><Picture key={i} media={photo.mediaId} alt={photo.caption||c.title}/>)}</div>}<Link className="button button-red" to="/get-a-quote">Discuss an event</Link></section></Shell>; }

function TrainingPage({settings,services=[]}) {const {data:page,loading,error,isPreview}=usePageData('training');const [items,setItems]=useState([]);useEffect(()=>{api('/public/training').then(setItems).catch(()=>{});},[]);if(loading)return <Loading/>;if(error)return <Failure message={error}/>;return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image}/><section className="inner-copy container">{['philosophy','process','conduct','physicalPreparation','assignmentBriefing'].map(k=>page.content?.[k]&&<div key={k}><h2>{label(k)}</h2><p>{page.content[k]}</p></div>)}{items.length>0&&<><h2>Training modules</h2><div className="module-grid">{items.map(m=><article className="module-card" key={m.id}><Picture media={m.content?.image} alt={m.content?.title}/><h3>{m.content?.title}</h3><p>{m.content?.description}</p></article>)}</div></>}</section></Shell>;}
function TeamPage({settings,services=[]}) {const {data:page,loading,error,isPreview}=usePageData('team');const [items,setItems]=useState([]);useEffect(()=>{api('/public/team').then(setItems).catch(()=>{});},[]);if(loading)return <Loading/>;if(error)return <Failure message={error}/>;return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image}/>{items.length>0&&<section className="section-soft section-pad"><div className="container module-grid">{items.map(person=><article className="module-card" key={person.id}><Picture media={person.content?.photo} alt={person.content?.displayName}/><h2>{person.content?.displayName}</h2><p className="eyebrow">{person.content?.role}</p><p>{person.content?.introduction}</p>{person.content?.responsibilities?.length>0&&<ul className="plain-list">{person.content.responsibilities.map(x=><li key={x}>{x}</li>)}</ul>}</article>)}</div></section>}</Shell>;}

function ContactPage({settings,services,quote=false}) {const {data:page,loading,error,isPreview}=usePageData(quote?'get-a-quote':'contact');const [privacy,setPrivacy]=useState(null);useEffect(()=>{api('/public/pages/privacy').then(setPrivacy).catch(()=>{});},[]);if(loading)return <Loading/>;if(error)return <Failure message={error}/>;const c=page.content||{};return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={c.heading} text={c.paragraph} image={c.image}/><section className="quote-section"><div className="container quote-layout"><aside className="quote-contact"><p className="eyebrow">Contact</p><h2>{settings?.businessName}</h2>{settings?.address&&<div className="contact-chip"><MapPin size={16}/>{settings.address}</div>}{[settings?.phone1,settings?.phone2].filter(Boolean).map(n=><a className="contact-chip" key={n} href={telUrl(n)}><Phone size={16}/>{n}</a>)}{settings?.email&&<a href={`mailto:${settings.email}`} className="contact-chip">{settings.email}</a>}{settings?.hours&&Object.entries(settings.hours).map(([k,v])=><div className="contact-chip" key={k}><Clock3 size={16}/>{k}: {String(v)}</div>)}</aside><section className="quote-form-card"><p className="eyebrow">{quote?'Free consultation':'Enquiries'}</p><h2>{quote?'Get a Quote':'Send an enquiry'}</h2><QuoteForm services={services} privacy={privacy} whatsappNumber={settings?.whatsappNumber}/></section></div></section>{settings?.mapEmbedUrl&&<section className="map-frame container"><iframe title="Business location map" src={settings.mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen/></section>}</Shell>;}
function PrivacyPage({settings,services}) {const {data,loading,error,isPreview}=usePageData('privacy');if(loading)return <Loading/>;if(error)return <Failure message={error}/>;const c=data.content||{};return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={c.heading} text={c.paragraph}/><section className="inner-copy container">{Object.entries(c).filter(([k,v])=>!['heading','paragraph','image'].includes(k)&&typeof v==='string'&&v).map(([k,v])=><div key={k}><h2>{label(k)}</h2><p>{v}</p></div>)}</section></Shell>;}
function label(key){return key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());}

export default function PublicApp() {const settings=useSettings();const [services,setServices]=useState([]);useEffect(()=>{api('/public/services').then(setServices).catch(()=>{});},[]);return <Routes><Route path="/" element={<HomePage settings={settings}/>}/><Route path="/about" element={<AboutPage settings={settings} services={services}/>}/><Route path="/services" element={<ServicesPage settings={settings}/>}/><Route path="/services/:slug" element={<ServiceDetail settings={settings} services={services}/>}/><Route path="/events" element={<EventsPage settings={settings} services={services}/>}/><Route path="/events/:slug" element={<EventDetail settings={settings} services={services}/>}/><Route path="/training" element={<TrainingPage settings={settings} services={services}/>}/><Route path="/team" element={<TeamPage settings={settings} services={services}/>}/><Route path="/contact" element={<ContactPage settings={settings} services={services}/>}/><Route path="/get-a-quote" element={<ContactPage settings={settings} services={services} quote/>}/><Route path="/privacy" element={<PrivacyPage settings={settings} services={services}/>}/><Route path="*" element={<NotFound settings={settings} services={services}/>}/></Routes>;}
function NotFound({settings,services}) {return <Shell settings={settings} services={services}><main className="not-found container"><span className="brand-shield"><ShieldCheck size={25}/></span><p className="eyebrow">404</p><h1>Page not found</h1><p>This page isn’t available.</p><Link className="button button-red" to="/">Return home</Link></main></Shell>;}

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Instagram, MapPin, Menu, Phone, Shield, ShieldCheck, Users, X } from 'lucide-react';
import { api } from '../admin/api.js';
import { BrandMark } from './BrandMark.jsx';
import { ModelViewer } from './ModelViewer.jsx';
import { ServiceCard, ServiceIcon } from './ServiceCard.jsx';
import './public.css';

const navigation = [['Home', '/'], ['About', '/about'], ['Services', '/services'], ['Events', '/events'], ['Training', '/training'], ['Team', '/team'], ['Contact', '/contact']];
const SeoSettingsContext = createContext({});
const LandingPagesContext = createContext([]);

function usePublicData(path, previewPath) {
  const location = useLocation(); const preview = new URLSearchParams(location.search).get('preview') === 'true';
  const seoSettings = useContext(SeoSettingsContext);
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
  useEffect(() => { if (state.data) applyClientSeo(state.data, preview, seoSettings); }, [state.data, preview, seoSettings]);
  return state;
}
function useScrollReveal() {
  useEffect(() => {
    const site = document.querySelector('.public-site');
    if (!site) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const reveal = () => site.querySelectorAll('main section:not(.hero), .module-card').forEach(element => {
      if (element.dataset.revealObserved) return;
      element.dataset.revealObserved = 'true';
      element.classList.add('scroll-reveal');
      if (reducedMotion || !('IntersectionObserver' in window)) { element.classList.add('is-visible'); return; }
      observer.observe(element);
    });
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }), { threshold: 0.12 });
    reveal();
    const mutationObserver = new MutationObserver(reveal);
    mutationObserver.observe(site, { childList: true, subtree: true });
    return () => { mutationObserver.disconnect(); observer.disconnect(); };
  }, []);
}
function limitSeoText(value,limit) {
  const text=String(value||'').replace(/\s+/g,' ').trim();
  if(text.length<=limit)return text;
  const prefix=text.slice(0,limit+1),boundary=prefix.lastIndexOf(' ');
  return prefix.slice(0,boundary>0?boundary:limit).trim();
}
function applyClientSeo(data, preview, settings={}) {
  const content=data.content||{}; const seo=data.seo||content.seo||{};
  const businessName=settings.businessName||document.querySelector('meta[property="og:site_name"]')?.content||'R.G. Bouncer & Bodyguard';
  const isHome=window.location.pathname==='/';
  const contentTitle=isHome?content.hero?.headline:content.title||content.heading;
  const fallbackTitle=isHome?`${businessName} | Security Agency in ${settings.serviceAreas?.find(area=>typeof area==='string'&&area.trim())||'Pune'}`:`${contentTitle||window.location.pathname.split('/').filter(Boolean).pop()?.replace(/-/g,' ')||businessName} | ${businessName}`;
  const defaults=settings.defaultSeo||{};
  const title=limitSeoText(seo.title||defaults.title||fallbackTitle,60)||limitSeoText(businessName,60);
  const description=limitSeoText(seo.description||defaults.description||(isHome?content.hero?.paragraph:content.shortDescription||content.paragraph||content.description||content.intro)||`Information about ${businessName}.`,160)||`Information about ${businessName}.`;
  const canonical=seo.canonicalUrl||defaults.canonicalUrl||`${window.location.origin}${window.location.pathname}`;
  const image=seo.shareImage?.url||content.seo?.shareImage?.url||defaults.shareImage?.url||settings.logoMediaId?.url||null;
  document.title=title;
  const setMeta=(selector,attributes,value)=>{let element=document.head.querySelector(selector);if(!value){element?.remove();return;}if(!element){element=document.createElement('meta');Object.entries(attributes).forEach(([key,item])=>element.setAttribute(key,item));document.head.append(element);}element.content=String(value);};
  setMeta('meta[name="description"]',{name:'description'},description);
  setMeta('meta[property="og:title"]',{property:'og:title'},title);
  setMeta('meta[property="og:description"]',{property:'og:description'},description);
  setMeta('meta[property="og:url"]',{property:'og:url'},canonical);
  setMeta('meta[property="og:type"]',{property:'og:type'},'website');
  setMeta('meta[property="og:site_name"]',{property:'og:site_name'},businessName);
  setMeta('meta[property="og:locale"]',{property:'og:locale'},'en_IN');
  setMeta('meta[property="og:image"]',{property:'og:image'},image);
  setMeta('meta[name="twitter:title"]',{name:'twitter:title'},title);
  setMeta('meta[name="twitter:description"]',{name:'twitter:description'},description);
  setMeta('meta[name="twitter:image"]',{name:'twitter:image'},image);
  setMeta('meta[name="twitter:card"]',{name:'twitter:card'},image?'summary_large_image':'summary');
  let canonicalLink=document.head.querySelector('link[rel="canonical"]');if(!canonicalLink){canonicalLink=document.createElement('link');canonicalLink.rel='canonical';document.head.append(canonicalLink);}canonicalLink.href=canonical;
  let robots=document.head.querySelector('meta[name="robots"]');if(preview||seo.noIndex||defaults.noIndex){if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.append(robots);}robots.content='noindex,nofollow';}else if(robots)robots.remove();
}
async function hydratePreview(value) {
  const mediaResponse = await api('/admin/media?limit=100').catch(() => ({ items: [] }));
  const media = new Map((mediaResponse.items || []).map(asset => [asset._id, { id: asset._id, url: asset.url, altText: asset.altText }]));
  const imageKeys = new Set(['mediaId','coverImage','photo','image','imageMediaId','shareImage','logoMediaId','faviconMediaId','modelMediaId','backgroundMediaId']);
  function visit(current, key = '') {
    if (Array.isArray(current)) return current.map(item => visit(item));
    if (key === 'serviceCardBackgrounds' && current && typeof current === 'object') return Object.fromEntries(Object.entries(current).map(([serviceId, mediaId]) => [serviceId, media.get(String(mediaId)) || null]));
    if (current && typeof current === 'object') return Object.fromEntries(Object.entries(current).map(([childKey, child]) => [childKey, visit(child, childKey)]));
    if (imageKeys.has(key)) return current ? media.get(String(current)) || null : null;
    return current;
  }
  return visit(value);
}
function useSettings() { const [settings, setSettings] = useState(null); useEffect(() => { api('/public/settings').then(async value => { const about = await api('/public/pages/about').catch(() => null); const combined = { ...value, psaraLicenceNumber: about?.content?.psaraLicenceNumber || '' }; if (combined.faviconMediaId?.url) { let icon = document.querySelector('link[rel="icon"]'); if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.append(icon); } icon.href = cloudinarySize(combined.faviconMediaId.url, 64); } setSettings(combined); }).catch(() => setSettings({})); }, []); return settings; }
function Picture({ media, className = '', alt = '', altText = '', priority = false, placeholder = false, width = 1200, height = 800 }) {
  if (!media?.url) return placeholder ? <div className={`image-placeholder ${className}`} aria-label={alt || undefined}><ShieldCheck size={26} /></div> : null;
  const src = cloudinarySize(media.url, 1400);
  const imageAlt = altText.trim() || media.altText?.trim() || (alt ? `${alt} in Pune` : '');
  return <img className={className} src={src} alt={imageAlt} width={width} height={height} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} />;
}
function cloudinarySize(url, width) { return url.includes('/image/upload/') ? url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width},c_limit/`) : url; }
function PreviewBanner() { return <div className="draft-banner"><Shield size={15} /> Draft preview <span>This preview is private to signed-in admins.</span></div>; }
function Loading() { return <div className="public-state"><div className="public-spinner" />Loading page…</div>; }
function Failure({ message, status }) { if (status === 404) return <NotFound settings={{}} services={[]}/>; return <div className="public-state public-error"><h1>We couldn’t load this page</h1><p>{message || 'Please try again in a moment.'}</p></div>; }
function usePageData(slug) { return usePublicData(`/public/pages/${slug}`, `/admin/pages/${slug}/preview`); }

function Header({ settings }) {
  const [open, setOpen] = useState(false); const location = useLocation(); useEffect(() => setOpen(false), [location.pathname]);
  return <header className="site-header"><div className="header-inner"><Link to="/" className="site-brand" aria-label={settings?.businessName || 'Home'}>{settings?.logoMediaId?.url ? <img src={cloudinarySize(settings.logoMediaId.url, 260)} alt={settings.businessName || 'R.G. Bouncer & Bodyguard'} width="260" height="260" loading="lazy" /> : <span className="brand-shield"><BrandMark /></span>}<span>{settings?.businessName || 'R.G. Bouncer & Bodyguard'}</span></Link>{settings?.phone1&&<a className="header-call" href={telUrl(settings.phone1)}><Phone size={17}/>Call</a>}<button className="mobile-menu-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close navigation' : 'Open navigation'}>{open ? <X /> : <Menu />}</button><nav className={`main-navigation ${open ? 'navigation-open' : ''}`} aria-label="Main navigation">{navigation.map(([name, href]) => <Link key={href} className={location.pathname === href ? 'current' : ''} to={href} aria-current={location.pathname === href ? 'page' : undefined}>{name}</Link>)}<Link className="book-button" to="/get-a-quote"><span>Book Security</span> <ArrowUpRight size={15} /></Link></nav></div></header>;
}
function Footer({ settings, services, landingPages }) {
  const links = settings?.socialLinks || {}; return <footer className="site-footer"><div className={`footer-main${landingPages.length?' footer-has-locations':''}`}><div className="footer-brand"><Link to="/" className="footer-logo"><BrandMark /><span className="footer-name">{settings?.businessName || 'R.G. Bouncer & Bodyguard'}</span></Link><p>Security enquiries and service information.</p>{Object.entries(links).filter(([, url]) => typeof url === 'string' && url).map(([name, url]) => <a className="social-link" href={url} key={name} target="_blank" rel="noreferrer"><Instagram size={18} />{name}</a>)}</div><div><h2>Navigation</h2><ul>{navigation.slice(1).map(([name, href]) => <li key={href}><Link to={href}>{name}</Link></li>)}</ul></div><div><h2>Services</h2><ul>{(services || []).slice(0, 4).map(item => <li key={item.slug}><Link to={`/services/${item.slug}`}>{item.content?.title}</Link></li>)}</ul>{!services?.length && <Link to="/services">View services</Link>}</div>{landingPages.length>0&&<div><h2>Locations</h2><ul>{landingPages.map(item=><li key={item.id}><Link to={`/${item.slug}`}>{item.content?.title}</Link></li>)}</ul></div>}<div><h2>Location & contact</h2><address>{settings?.address && <span><MapPin size={18} />{settings.address}</span>}{settings?.phone1 && <a href={telUrl(settings.phone1)}><Phone size={18} />{settings.phone1}</a>}{settings?.phone2 && <a href={telUrl(settings.phone2)}><Phone size={18} />{settings.phone2}</a>}{settings?.email && <a href={`mailto:${settings.email}`}>{settings.email}</a>}{settings?.phone1 && <a className="button button-red footer-call" href={telUrl(settings.phone1)}><Phone size={18}/>Call</a>}</address>{settings?.psaraLicenceNumber&&<p className="footer-licence">PSARA licence number: {settings.psaraLicenceNumber}</p>}</div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {settings?.businessName || 'R.G. Bouncer & Bodyguard'}</span><Link to="/privacy">Privacy policy</Link></div></footer>;
}
function ContactActions({ settings }) { return <><div className="desktop-whatsapp">{settings?.whatsappNumber&&<a className="button button-green" href={whatsappUrl(settings.whatsappNumber)} target="_blank" rel="noreferrer" aria-label="WhatsApp us"><ArrowUpRight size={21}/>WhatsApp</a>}</div>{(settings?.phone1||settings?.whatsappNumber)&&<nav className="mobile-contact-bar" aria-label="Quick contact">{settings.phone1&&<a className="button button-red" href={telUrl(settings.phone1)}><Phone size={19}/>Call</a>}{settings.whatsappNumber&&<a className="button button-green" href={whatsappUrl(settings.whatsappNumber)} target="_blank" rel="noreferrer"><ArrowUpRight size={19}/>WhatsApp</a>}</nav>}</>; }
function Shell({ children, settings, services, preview }) { const landingPages=useContext(LandingPagesContext); return <>{preview && <PreviewBanner />}<Header settings={settings} />{children}<Footer settings={settings} services={services} landingPages={landingPages} /><ContactActions settings={settings}/></>; }

function HomePage({ settings }) {
  const { data, loading, error, isPreview } = usePublicData('/public/homepage', '/admin/homepage/preview');
  const [filter, setFilter] = useState('all'); const [openFaq, setOpenFaq] = useState(null); const [heroExpanded, setHeroExpanded] = useState(false);
  if (loading) return <Loading />; if (error || !data?.content) return <Failure message={error || 'Homepage content is not available.'} />;
  const home = data.content; const services = data.services || []; const gallery = data.gallery || []; const photos = filter === 'all' ? gallery : gallery.filter(photo => photo.category?.slug === filter);
  const settingsValue = settings || {};
  const trustItems = [
    { title:'Location', value:settingsValue.address, Icon:MapPin },
    { title:'Phone', value:settingsValue.phone1, Icon:Phone },
    { title:'Phone', value:settingsValue.phone2, Icon:Phone },
    { title:'WhatsApp', value:settingsValue.whatsappNumber, Icon:ArrowUpRight }
  ].filter(item=>item.value);
  const heroHeadline = home.hero?.headline === "Stand easy. We've got the door." ? <>Stand easy.<br/>We've got the door.</> : home.hero?.headline;
  return <Shell settings={settingsValue} services={services} preview={isPreview}><main className="home-main">
    <section className={`hero ${heroExpanded?'hero-is-expanded':''}`} style={{'--hero-background-image':home.hero?.backgroundMediaId?.url?`url("${home.hero.backgroundMediaId.url}")`:'none'}}><div className="container hero-inner"><div className="hero-model-wrap"><ModelViewer media={home.hero?.modelMediaId} fallback={home.hero?.photo} settings={home.hero?.modelSettings} label={home.hero?.headline||'R.G. Bouncer & Bodyguard 3D model'} className="hero-model" loading="eager"/><span className="hero-model-tag">{home.hero?.infoCardTitle||settingsValue.businessName}</span></div><div className="hero-copy"><p className="eyebrow">{home.hero?.label}</p><h1>{heroHeadline}</h1><p className="hero-description">{home.hero?.paragraph}</p><p className="hero-expanded-copy" id="hero-extra">{home.hero?.details||home.hero?.infoCardText}</p><button className="button button-red hero-learn-more" type="button" aria-expanded={heroExpanded} aria-controls="hero-extra" onClick={()=>setHeroExpanded(value=>!value)}>{heroExpanded?'Show less':'Learn more'} <ArrowRight size={17}/></button><Link className="hero-about-link" to="/about">About R.G. <ArrowUpRight size={17}/></Link></div><Picture media={home.hero?.backgroundMediaId} className="hero-background-image" alt="" priority/></div></section>
    {!!trustItems.length&&<section className="trust-strip" aria-label="Business information"><div className="container trust-grid">{trustItems.map(({title,value,Icon},index)=><article className="trust-item" key={`${title}-${index}`}><span>{Icon&&<Icon size={25}/>}</span><div><h2>{title}</h2><p>{value}</p></div></article>)}</div></section>}
    <section className="about-blurb"><div className="container narrow center"><p className="eyebrow">About our agency</p><h2>{home.about?.heading}</h2><p>{home.about?.paragraph}</p><div className="tag-row">{home.about?.tags?.slice(0, 2).map(tag => <span key={tag}>{tag}</span>)}</div><Link className="text-link" to="/about">About R.G. <ArrowRight size={14} /></Link></div></section>
    <MediaSection content={home.media}/>
    {home.teamApproach?.photo?.url&&<section className="team-intro section-white"><div className="container narrow center"><h2>{home.teamApproach?.heading}</h2><p>{home.teamApproach?.paragraph}</p><Picture media={home.teamApproach?.photo} alt={home.teamApproach?.heading} className="team-wide-photo" /></div></section>}
    {services.length > 0 && <section className="services-section section-soft"><div className="container"><SectionTitle eyebrow="What we do" title="Our Services" description="Explore the services available for your requirements." /><div className="service-grid home-service-grid">{services.slice(0, 6).map((service, index) => <ServiceCard key={service.id || service.slug} item={service} index={index} homepage backgrounds={home.serviceCardBackgrounds} />)}</div></div></section>}
    {!!home.whyCards?.length && <section className="why-section"><div className="container"><SectionTitle title="Why Choose R.G.?" /><div className="why-grid">{home.whyCards.slice(0, 4).map((card, index) => { const Icon = [ShieldCheck, ClipboardIcon, Users, Check][index]; return <article className="why-card" key={card.title}><span><Icon size={27} /></span><div><h3>{card.title}</h3><p>{card.description}</p></div></article>; })}</div></div></section>}
    {gallery.length > 0 && <section className="gallery-section section-soft"><div className="container"><SectionTitle eyebrow="Selected work" title="Events & Gallery" description="Browse selected event photographs." /><div className="gallery-filters"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button>{data.galleryCategories?.map(category => <button key={category.id} className={filter === category.slug ? 'active' : ''} onClick={() => setFilter(category.slug)}>{category.name}</button>)}</div><div className="gallery-grid">{photos.map((photo, i) => <Link to={`/events/${photo.eventSlug}`} className="gallery-photo" key={`${photo.eventSlug}-${photo.order}-${i}`}><Picture media={photo.mediaId} alt={photo.caption || photo.eventTitle} /><span>{photo.caption || photo.eventTitle}</span></Link>)}</div><div className="center"><Link className="button button-dark" to="/events">View all events <ArrowRight size={15} /></Link></div></div></section>}
    {!!home.steps?.length && <section className="steps-section"><div className="container"><SectionTitle eyebrow="A clear process" title="How We Work" description="Four steps guide the process from enquiry to confirmed service." /><div className="steps-grid">{home.steps.slice(0, 4).map((step, i) => <article key={step.title}><span className="step-number">{String(i + 1).padStart(2, '0')}</span><h3>{step.title}</h3><p>{step.description}</p></article>)}</div></div></section>}
    {!!data.faqs?.length && <section className="faq-section section-white"><div className="container narrow"><SectionTitle title="Frequently Asked Questions" /><div className="faq-list">{data.faqs.map((faq, i) => <details key={faq.id} open={openFaq === i} onToggle={event => event.currentTarget.open && setOpenFaq(i)}><summary>{faq.content?.question}<ChevronDown size={17} /></summary><p>{faq.content?.answer}</p></details>)}</div></div></section>}
    <QuoteSection home={home} settings={settingsValue} services={services} privacy />
  </main></Shell>;
}
function ClipboardIcon({ size }) { return <Clock3 size={size} />; }
function whatsappUrl(number, message = '') { let digits = String(number || '').replace(/\D/g, ''); if (digits.length === 10) digits = `91${digits}`; return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`; }
function SectionTitle({ eyebrow, title, description }) { return <div className="section-title center">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2>{description && <p>{description}</p>}</div>; }
function supportedVideoSource(value) {
  if(typeof value!=='string'||!value.trim())return null;
  try{
    const url=new URL(value);
    if(url.protocol!=='https:')return null;
    if(['youtube.com','www.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(url.hostname)){
      const id=url.hostname.includes('youtu.be')?url.pathname.slice(1):url.searchParams.get('v')||url.pathname.match(/\/embed\/([^/]+)/)?.[1];
      return id&&/^[\w-]{11}$/.test(id)?{type:'embed',url:`https://www.youtube-nocookie.com/embed/${id}`}:null;
    }
    if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(url.hostname)){
      const id=url.pathname.match(/\/(?:video\/)?(\d+)/)?.[1];
      return id?{type:'embed',url:`https://player.vimeo.com/video/${id}`}:null;
    }
    return url.pathname.toLowerCase().endsWith('.mp4')?{type:'file',url:url.toString()}:null;
  }catch{return null;}
}
function MediaSection({content={}}) {
  const source=content.type==='video'?(content.mediaId?.url?{type:'file',url:content.mediaId.url}:supportedVideoSource(content.videoUrl)):null;
  const hasMedia=content.type==='image'?Boolean(content.mediaId?.url):Boolean(source);
  if(!hasMedia)return null;
  return <section className="home-media-section"><div className="container"><SectionTitle eyebrow="A closer look" title={content.heading||'Media'} description={content.description}/><div className="cinematic-media">{content.type==='image'?<Picture media={content.mediaId} alt={content.heading||'R.G. Bouncer & Bodyguard media'}/>:source.type==='file'?<video src={source.url} controls playsInline preload="metadata" aria-label={content.heading||'R.G. Bouncer & Bodyguard video'}/>:<iframe src={source.url} title={content.heading||'R.G. Bouncer & Bodyguard video'} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/>}</div></div></section>;
}

function QuoteSection({ home, settings, services, privacy }) {
  return <section className="quote-section" id="quote"><div className="container quote-layout"><aside className="quote-contact"><p className="eyebrow">{home.quoteCard?.label}</p><h2>{home.quoteCard?.heading}</h2><p>{home.quoteCard?.text}</p>{settings.address&&<div className="contact-chip"><MapPin size={19} />{settings.address}</div>}{[settings.phone1, settings.phone2].filter(Boolean).map(phone => <a className="contact-chip" href={telUrl(phone)} key={phone}><Phone size={19} />{phone}</a>)}{settings.email&&<a className="contact-chip" href={`mailto:${settings.email}`}>{settings.email}</a>}{formatHours(settings.hours).map(([day,hours])=><div className="contact-chip" key={day}><Clock3 size={19}/><span>{day}: {hours}</span></div>)}<div className="quote-contact-actions">{settings.phone1&&<a className="button button-red" href={telUrl(settings.phone1)}><Phone size={19}/>Call Now</a>}{settings.whatsappNumber&&<a className="button button-green" href={whatsappUrl(settings.whatsappNumber)} target="_blank" rel="noreferrer"><ArrowUpRight size={19}/>WhatsApp</a>}</div></aside><section className="quote-form-card"><p className="eyebrow">Free consultation</p><h2>Get a Quote</h2><p>Share a few details and our team can follow up.</p><QuoteForm services={services} privacy={privacy} settings={settings} source="home_form" /></section></div></section>;
}
function telUrl(number) { return `tel:${String(number || '').replace(/[^\d+]/g, '')}`; }
function formatHours(hours) { return Object.entries(hours||{}).flatMap(([day,value])=>{if(!value)return[];if(typeof value==='string')return[[day,value]];if(typeof value==='object')return[[day,[value.open,value.close].filter(Boolean).join(' – ')||Object.values(value).filter(x=>typeof x==='string').join(' – ')]];return[];}).filter(([,value])=>value); }
export function QuoteForm({ services, privacy, settings = {}, source = 'contact_page' }) {
  const formRef = useRef(null);
  const widgetRef = useRef(null);
  const [state,setState]=useState('idle'); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  const [turnstileToken,setTurnstileToken]=useState('');
  const onTurnstileToken=useCallback(value=>setTurnstileToken(value),[]);
  function payload(form,channel) { const fields=new FormData(form); return {name:fields.get('name'),phone:fields.get('phone'),serviceId:fields.get('serviceId'),location:fields.get('location'),details:fields.get('details'),source,channel,website:fields.get('website'),...(channel==='form'?{turnstileToken}:{})}; }
  async function submit(event) {
    event.preventDefault(); const form=event.currentTarget;setError('');setState('idle');setBusy(true);
    if(!validLeadPhone(form.elements.phone.value)){form.elements.phone.setCustomValidity('Enter a valid Indian mobile or international phone number.');form.elements.phone.reportValidity();setBusy(false);return;}
    form.elements.phone.setCustomValidity('');
    try { await api('/public/leads',{method:'POST',body:JSON.stringify(payload(form,'form'))});setState('success');form.reset(); }
    catch(err) { if(err.status===429)setError(`We cannot accept another form submission right now. Please call ${settings.phone1||settings.phone2||'us'} or use WhatsApp${settings.whatsappNumber?` at ${settings.whatsappNumber}`:''}.`);else setError(err.message||'Your request could not be sent. Please try again.'); }
    finally {if(widgetRef.current!==null)window.turnstile?.reset(widgetRef.current);setTurnstileToken('');setBusy(false);}
  }
  function sendWhatsApp() {
    const form = formRef.current;
    if (!form) return;
    if(!validLeadPhone(form.elements.phone.value)){form.elements.phone.setCustomValidity('Enter a valid Indian mobile or international phone number.');form.elements.phone.reportValidity();return;}
    form.elements.phone.setCustomValidity('');if (!form.reportValidity()) return;
    const fields = new FormData(form);
    const service = services.find(item => String(item.id) === fields.get('serviceId'));
    const message = [`Name: ${fields.get('name')}`, `Contact: ${fields.get('phone')}`, `Service: ${service?.content?.title || ''}`, `Location: ${fields.get('location')}`, fields.get('details') ? `Details: ${fields.get('details')}` : ''].filter(Boolean).join('\n');
    if (settings.whatsappNumber) window.open(whatsappUrl(settings.whatsappNumber, message), '_blank', 'noopener,noreferrer');
    void api('/public/leads',{method:'POST',body:JSON.stringify(payload(form,'whatsapp')),keepalive:true}).catch(()=>{});
  }
  return <form ref={formRef} className="quote-form" onSubmit={submit}><label>Your Name<input name="name" autoComplete="name" required maxLength="120" /></label><label>Contact Number<input name="phone" type="tel" autoComplete="tel" required maxLength="40" onInput={event=>event.currentTarget.setCustomValidity('')} /></label><label>Service Category<select name="serviceId" required defaultValue=""><option value="" disabled>Select a service</option>{services.map(service => <option value={service.id} key={service.id}>{service.content?.title}</option>)}</select></label><label>Event Location<input name="location" autoComplete="address-level2" required maxLength="250" /></label><label className="form-wide">Services needed and number of guards<textarea name="details" rows="3" maxLength="4000" placeholder="Share any additional details" /></label><label className="spam-trap" aria-hidden="true" tabIndex="-1">Website<input name="website" tabIndex="-1" autoComplete="off" /></label>{settings.turnstileSiteKey&&<TurnstileWidget siteKey={settings.turnstileSiteKey} onToken={onTurnstileToken} widgetRef={widgetRef}/ >}{privacy && <p className="privacy-note">Information submitted will be handled in line with our <Link to="/privacy">privacy policy</Link>.</p>}<div className="form-buttons"><button className="button button-red" type="submit" disabled={busy}>{busy?'Sending…':'Request a Free Quote'} <ArrowRight size={15} /></button>{settings.whatsappNumber&&<button className="button button-outline-dark" type="button" onClick={sendWhatsApp}>Send via WhatsApp <ArrowUpRight size={15} /></button>}</div>{state==='success'&&<p role="status" className="form-status">Thank you. Your enquiry has been received.</p>}{error&&<p role="alert" className="form-error">{error}</p>}</form>;
}
function TurnstileWidget({siteKey,onToken,widgetRef}) {
  const containerRef=useRef(null);
  useEffect(()=>{
    let active=true;
    let script=document.querySelector('script[data-turnstile-widget]');
    const created=!script;
    if(!script){script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;script.dataset.turnstileWidget='true';}
    const render=()=>{
      if(!active||!window.turnstile||!containerRef.current||widgetRef.current!==null)return;
      widgetRef.current=window.turnstile.render(containerRef.current,{sitekey:siteKey,callback:onToken,'expired-callback':()=>onToken(''),'error-callback':()=>onToken('')});
    };
    script.addEventListener('load',render);
    if(window.turnstile)render();
    if(created)document.head.append(script);
    return()=>{
      active=false;
      script.removeEventListener('load',render);
      if(widgetRef.current!==null&&window.turnstile)window.turnstile.remove(widgetRef.current);
      widgetRef.current=null;
      onToken('');
      if(created)script.remove();
    };
  },[siteKey,onToken,widgetRef]);
  return <div ref={containerRef} className="form-wide" aria-label="Human verification"/>;
}
function validLeadPhone(value){const normalized=String(value||'').replace(/[\s().-]/g,'');return /^(?:[6-9]\d{9}|\+[1-9]\d{7,14})$/.test(normalized);}

function AboutPage({ settings, services }) {
  const { data, loading, error, isPreview } = usePageData('about');
  if (loading) return <Loading />; if (error) return <Failure message={error} />; const content = data?.content || {}; return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={content.heading} text={content.paragraph} image={content.image} /><section className="inner-copy container"><div className="inner-copy-grid"><div><p className="eyebrow">About our agency</p>{content.mission && <><h2>Our mission</h2><p>{content.mission}</p></>}{content.vision && <><h2>Our vision</h2><p>{content.vision}</p></>}{content.approach && <><h2>Our approach</h2><p>{content.approach}</p></>}</div><div>{content.values?.length > 0 && <><h2>Values</h2><ul className="plain-list">{content.values.map(v => <li key={v}>{v}</li>)}</ul></>}{content.credentials?.length > 0 && <><h2>Credentials</h2><ul className="plain-list">{content.credentials.map(v => <li key={v}>{v}</li>)}</ul></>}{content.psaraLicenceNumber?.trim()&&<p>PSARA licence number: {content.psaraLicenceNumber}</p>}{content.button?.label && <Link className="button button-red" to={content.button.url || '/get-a-quote'}>{content.button.label} <ArrowRight size={16} /></Link>}</div></div></section>{content.whyChoose?.length>0&&<section className="why-section"><div className="container"><h2>Why choose R.G. Bouncer &amp; Bodyguard</h2><div className="why-grid">{content.whyChoose.slice(0,6).map((point,index)=><article className="why-card" key={`${point.title}-${index}`}><div><h3>{point.title}</h3><p>{point.description}</p></div></article>)}</div></div></section>}<div className="center section-pad"><Link className="button button-red" to="/get-a-quote">Discuss a requirement</Link></div></Shell>;
}
function PageHero({ title, text, image, fallback }) { return <section className="page-hero"><div className="container"><nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={14}/><span aria-current="page">{title}</span></nav><div className="page-hero-inner"><div><p className="eyebrow">R.G. Bouncer & Bodyguard</p><h1>{title}</h1><p>{text}</p></div>{image ? <Picture media={image} alt={title} priority /> : fallback}</div></div></section>; }

function ServicesPage({ settings }) {
  const { data: page, loading, error, isPreview } = usePageData('services'); const [services, setServices] = useState([]); useEffect(() => { api('/public/services').then(setServices).catch(() => {}); }, []);
  if (loading) return <Loading />; if (error) return <Failure message={error} />; return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image} />{services.length > 0 && <section className="services-section section-soft"><div className="container"><h2 className="sr-only">Published services</h2><div className="service-grid">{services.map((item, index) => <ServiceCard key={item.id} item={item} index={index} />)}</div></div></section>}</Shell>;
}
function ServiceDetail({ settings, services = [] }) {
  const { slug } = useParams(); const landingPages=useContext(LandingPagesContext); const { data, loading, error, status, isPreview } = usePublicData(`/public/services/${slug}`, null); const [previewData, setPreviewData] = useState(null); const [isDraft, setIsDraft] = useState(false);
  useEffect(() => { let live = true; const params = new URLSearchParams(window.location.search); if (params.get('preview') !== 'true') return; (async () => { try { const list = await api(`/admin/services?limit=100&search=${encodeURIComponent(slug)}`); const item = list.items?.find(record => record.slug === slug); if (item) { const draft = await api(`/admin/services/${item._id}/preview`); const content = await hydratePreview(draft.content); if (live) { setPreviewData({ slug: draft.slug, content }); setIsDraft(true); } } } catch { /* Published content stays available to anonymous visitors. */ } })(); return () => { live = false; }; }, [slug]);
  if (loading && !previewData) return <Loading />;
  if ((error || !data) && !previewData) return <Failure message={error || 'Service not found.'} status={status} />;
  const item = previewData || data; const c = item.content || {};
  return <Shell settings={settings} services={services} preview={isPreview || isDraft}>
    <ServiceDetailHero item={item} content={c}/>
    <section className="inner-copy container"><h2>Service details</h2><p>{c.description}</p>
      {c.planning && <><h2>Planning</h2><p>{c.planning}</p></>}
      {c.inclusions?.length > 0 && <><h2>What’s included</h2><ul className="plain-list">{c.inclusions.map(x => <li key={x}>{x}</li>)}</ul></>}
      {c.useCases?.length > 0 && <><h2>Common requirements</h2><ul className="plain-list">{c.useCases.map(x => <li key={x}>{x}</li>)}</ul></>}
      {c.gallery?.length > 0 && <div className="gallery-grid">{c.gallery.map((photo,i) => <Picture key={i} media={photo.mediaId} alt={photo.caption || c.title} />)}</div>}
      {c.faqs?.length > 0 && <div className="faq-list">{c.faqs.map((faq,i) => <details key={i}><summary>{faq.question}<ChevronDown size={16}/></summary><p>{faq.answer}</p></details>)}</div>}
      {landingPages.length>0&&<section><h2>Locations</h2><ul className="plain-list">{landingPages.map(page=><li key={page.id}><Link to={`/${page.slug}`}>{page.content?.title}</Link></li>)}</ul></section>}
      <Link className="button button-red" to="/get-a-quote">Request a quote</Link>
    </section>
  </Shell>;
}
function LandingPage({settings,services=[]}){
  const {slug}=useParams(),location=useLocation();
  const {data,loading,error,status,isPreview}=usePublicData(`/public/landing/${slug}`,null);
  const [previewData,setPreviewData]=useState(null),[previewError,setPreviewError]=useState('');
  useEffect(()=>{
    let active=true;
    async function loadPreview(){
      setPreviewData(null);setPreviewError('');
      if(new URLSearchParams(location.search).get('preview')!=='true')return;
      try{
        const list=await api('/admin/landing-pages?limit=100');
        const record=list.items?.find(item=>item.slug===slug);
        if(!record)return;
        const [draft,publicServices,publicFaqs]=await Promise.all([
          api(`/admin/landing-pages/${record._id}/preview`),
          api('/public/services'),
          api('/public/faqs')
        ]);
        const content=await hydratePreview(draft.content);
        const serviceIds=new Set((content.serviceIds||[]).map(String)),faqIds=new Set((content.faqIds||[]).map(String));
        content.serviceIds=publicServices.filter(item=>serviceIds.has(String(item.id)));
        content.faqIds=publicFaqs.filter(item=>faqIds.has(String(item.id)));
        if(active)setPreviewData({slug:draft.slug,content});
      }catch(loadError){if(active)setPreviewError(loadError.message||'Unable to load this preview.');}
    }
    loadPreview();return()=>{active=false;};
  },[slug,location.search]);
  const item=previewData||data,content=item?.content||{},intro=String(content.intro||'').split(/\n\s*\n/).map(value=>value.trim()).filter(Boolean);
  useEffect(()=>{if(previewData)applyClientSeo(previewData,true,settings||{});},[previewData,settings]);
  if(loading&&!previewData)return <Loading/>;
  if((error||!data)&&!previewData)return previewError?<Failure message={previewError}/>:<Failure message={error||'Landing page not found.'} status={status}/>;
  return <Shell settings={settings} services={services} preview={isPreview||!!previewData}>
    <PageHero title={content.title} text={intro[0]||''}/>
    <main>
      <section className="inner-copy container">
        {intro[1]&&<p>{intro[1]}</p>}
        {(content.sections||[]).map((section,index)=><section key={`${section.heading}-${index}`}><h2>{section.heading}</h2>{String(section.body||'').split(/\n+/).filter(Boolean).map((paragraph,paragraphIndex)=><p key={paragraphIndex}>{paragraph}</p>)}{section.imageMediaId?.url&&<Picture media={section.imageMediaId} alt={content.title} altText={section.imageAltText||''}/>}</section>)}
        {content.areasCovered?.length>0&&<section><h2>Areas covered</h2><ul className="plain-list">{content.areasCovered.map(area=><li key={area}>{area}</li>)}</ul></section>}
      </section>
      {content.serviceIds?.length>0&&<section className="services-section section-soft"><div className="container"><h2>Related services</h2><div className="service-grid">{content.serviceIds.map((service,index)=><ServiceCard key={service.id||service.slug} item={service} index={index}/>)}</div></div></section>}
      {content.faqIds?.length>0&&<section className="faq-section section-white"><div className="container narrow"><h2>Frequently Asked Questions</h2><div className="faq-list">{content.faqIds.map(faq=><details key={faq.id}><summary>{faq.content?.question}<ChevronDown size={17}/></summary><p>{faq.content?.answer}</p></details>)}</div></div></section>}
      <section className="contact-band"><div className="container contact-band-inner"><Link className="button button-red" to="/get-a-quote">{content.callToAction||'Get a quote'} <ArrowRight size={16}/></Link></div></section>
    </main>
  </Shell>;
}
function ServiceDetailHero({item,content}){
  const [artFailed,setArtFailed]=useState(false),cover=content.coverMediaId||content.coverImage||content.gallery?.[0]?.mediaId;
  useEffect(()=>setArtFailed(false),[item.slug]);
  return <section className="page-hero service-detail-hero"><div className="container"><nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={14}/><Link to="/services">Services</Link><ChevronRight size={14}/><span aria-current="page">{content.title}</span></nav><div className="page-hero-inner"><div><p className="eyebrow">R.G. Bouncer & Bodyguard</p><h1>{content.title}</h1><p>{content.shortDescription||content.description}</p></div><div className="service-detail-art-panel"><Picture media={cover} className="service-detail-cover" alt={content.title} priority/>{artFailed?<span className="service-detail-art-fallback"><ServiceIcon iconKey={content.iconKey} slug={item.slug} size={62}/></span>:<picture><source srcSet={`/service-art/${encodeURIComponent(item.slug)}.webp`} type="image/webp"/><img className="service-detail-art" src={`/service-art/${encodeURIComponent(item.slug)}.png`} alt={`${content.title||item.slug} in Pune`} width="600" height="600" loading="eager" fetchPriority="high" onError={()=>setArtFailed(true)}/></picture>}</div></div></div></section>;
}

function EventsPage({ settings, services = [] }) {
  const { data: page, loading, error, isPreview } = usePageData('events'); const [data, setData] = useState({ events: [], categories: [] }); const [filter,setFilter]=useState('all'); useEffect(() => { api('/public/events').then(setData).catch(() => {}); }, []);
  if (loading) return <Loading />; if (error) return <Failure message={error} />; const events = data.events.filter(item => filter === 'all' || item.category?.slug === filter); return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image} /><section className="section-soft section-pad"><div className="container"><h2 className="sr-only">Published events</h2><div className="gallery-filters"><button className={filter==='all'?'active':''} onClick={()=>setFilter('all')}>All</button>{data.categories.map(c=><button key={c.id} className={filter===c.slug?'active':''} onClick={()=>setFilter(c.slug)}>{c.name}</button>)}</div><div className="service-grid">{events.map((item,i)=><EventCard key={item.id} item={item} index={i} />)}</div>{!events.length && <p className="empty-copy">No events are published yet.</p>}</div></section></Shell>;
}
function EventCard({ item, index }) { const media=item.content?.coverImage||item.content?.gallery?.[0]?.mediaId;return <Link className="service-card" to={`/events/${item.slug}`}>{media?.url?<Picture media={media} alt={item.content?.title}/>:<span className="service-image-placeholder" aria-hidden="true"><Shield size={86}/></span>}<span className="service-index">{String(index+1).padStart(2,'0')}</span><div className="service-card-copy"><h3>{item.content?.title}</h3><p>{[item.category?.name,item.content?.city].filter(Boolean).join(' · ')}</p><span className="card-arrow"><ArrowUpRight size={20}/></span></div></Link>; }
function EventDetail({ settings, services = [] }) { const {slug}=useParams();const {data,loading,error,status,isPreview}=usePublicData(`/public/events/${slug}`,null);const [draft,setDraft]=useState(null);useEffect(()=>{let live=true;if(new URLSearchParams(window.location.search).get('preview')==='true'){(async()=>{try{const list=await api(`/admin/events?limit=100&search=${encodeURIComponent(slug)}`);const item=list.items?.find(x=>x.slug===slug);if(item){const p=await api(`/admin/events/${item._id}/preview`);const [content,categories]=await Promise.all([hydratePreview(p.content),api('/admin/events/categories')]);const category=categories.find(c=>String(c._id)===String(p.content.categoryId));if(live)setDraft({slug:p.slug,content,category:category?{id:category._id,name:category.name,slug:category.slug}:null});}}catch{}})();}return()=>{live=false;};},[slug]);if(loading&&!draft)return <Loading/>;if((error||!data)&&!draft)return <Failure message={error||'Event not found.'} status={status}/>;const event=draft||data,c=event.content||{};return <Shell settings={settings} services={services} preview={isPreview||!!draft}><EventDetailHero event={event} content={c}/><section className="inner-copy container"><p>{c.description}</p>{c.requirements&&<><h2>General requirements</h2><p>{c.requirements}</p></>}{c.gallery?.length>0&&<div className="gallery-grid">{c.gallery.map((photo,i)=><Picture key={i} media={photo.mediaId} alt={photo.caption||c.title}/>)}</div>}<Link className="button button-red" to="/get-a-quote">Discuss an event</Link></section></Shell>; }
function EventDetailHero({event,content}) { return <section className="page-hero"><div className="container"><nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={14}/><Link to="/events">Events</Link><ChevronRight size={14}/><span aria-current="page">{content.title}</span></nav><div className="page-hero-inner"><div><p className="eyebrow">R.G. Bouncer & Bodyguard</p><h1>{content.title}</h1><p>{[event.category?.name,content.city].filter(Boolean).join(' · ')}</p></div>{content.coverImage?.url&&<Picture media={content.coverImage} alt={content.title} priority/>}</div></div></section>; }

function TrainingPage({settings,services=[]}) {const {data:page,loading,error,isPreview}=usePageData('training');const [items,setItems]=useState([]);useEffect(()=>{api('/public/training').then(setItems).catch(()=>{});},[]);if(loading)return <Loading/>;if(error)return <Failure message={error}/>;return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image}/><section className="inner-copy container">{['philosophy','process','conduct','physicalPreparation','assignmentBriefing'].map(k=>page.content?.[k]&&<div key={k}><h2>{label(k)}</h2><p>{page.content[k]}</p></div>)}{items.length>0&&<><h2>Training modules</h2><div className="module-grid">{items.map(m=><article className="module-card" key={m.id}><Picture media={m.content?.image} alt={m.content?.title}/><h3>{m.content?.title}</h3><p>{m.content?.description}</p></article>)}</div></>}</section></Shell>;}
function TeamPage({settings,services=[]}) {const {data:page,loading,error,isPreview}=usePageData('team');const [items,setItems]=useState([]);useEffect(()=>{api('/public/team').then(setItems).catch(()=>{});},[]);if(loading)return <Loading/>;if(error)return <Failure message={error}/>;return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={page.content?.heading} text={page.content?.paragraph} image={page.content?.image}/>{items.length>0&&<section className="section-soft section-pad"><div className="container module-grid">{items.map(person=><article className="module-card" key={person.id}><Picture media={person.content?.photo} alt={person.content?.displayName}/><h2>{person.content?.displayName}</h2><p className="eyebrow">{person.content?.role}</p><p>{person.content?.introduction}</p>{person.content?.responsibilities?.length>0&&<ul className="plain-list">{person.content.responsibilities.map(x=><li key={x}>{x}</li>)}</ul>}</article>)}</div></section>}</Shell>;}

function ContactPage({settings,services,quote=false}) {
  const {data:page,loading,error,isPreview}=usePageData(quote?'get-a-quote':'contact');
  const [privacy,setPrivacy]=useState(null);
  useEffect(()=>{api('/public/pages/privacy').then(setPrivacy).catch(()=>{});},[]);
  if(loading)return <Loading/>;
  if(error)return <Failure message={error}/>;
  const c=page.content||{};
  return <Shell settings={settings} services={services} preview={isPreview}>
    <PageHero title={c.heading} text={c.paragraph} image={c.image}/>
    <section className="quote-section"><div className="container quote-layout">
      <aside className="quote-contact"><p className="eyebrow">Contact</p><h2>{settings?.businessName}</h2>
        {settings?.address&&<div className="contact-chip"><MapPin size={19}/>{settings.address}</div>}
        {[settings?.phone1,settings?.phone2].filter(Boolean).map(n=><a className="contact-chip" key={n} href={telUrl(n)}><Phone size={19}/>{n}</a>)}
        {settings?.email&&<a href={`mailto:${settings.email}`} className="contact-chip">{settings.email}</a>}
        {formatHours(settings?.hours).map(([day,hours])=><div className="contact-chip" key={day}><Clock3 size={19}/><span>{day}: {hours}</span></div>)}
        <div className="quote-contact-actions">{settings?.phone1&&<a className="button button-red" href={telUrl(settings.phone1)}><Phone size={19}/>Call Now</a>}{settings?.whatsappNumber&&<a className="button button-green" href={whatsappUrl(settings.whatsappNumber)} target="_blank" rel="noreferrer"><ArrowUpRight size={19}/>WhatsApp</a>}</div>
      </aside>
      <section className="quote-form-card"><p className="eyebrow">{quote?'Free consultation':'Enquiries'}</p><h2>{quote?'Get a Quote':'Send an enquiry'}</h2><QuoteForm services={services} privacy={privacy} settings={settings} source={quote?'quote_page':'contact_page'}/></section>
    </div></section>
    {settings?.mapEmbedUrl&&<section className="map-frame container"><iframe title="Business location map" src={settings.mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen/></section>}
  </Shell>;
}
function PrivacyPage({settings,services}) {const {data,loading,error,isPreview}=usePageData('privacy');if(loading)return <Loading/>;if(error)return <Failure message={error}/>;const c=data.content||{};return <Shell settings={settings} services={services} preview={isPreview}><PageHero title={c.heading} text={c.paragraph}/><section className="inner-copy container">{Object.entries(c).filter(([k,v])=>!['heading','paragraph','image'].includes(k)&&typeof v==='string'&&v).map(([k,v])=><div key={k}><h2>{label(k)}</h2><p>{v}</p></div>)}</section></Shell>;}
function label(key){return key.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());}

export default function PublicApp() {useScrollReveal();const settings=useSettings();const [services,setServices]=useState([]),[landingPages,setLandingPages]=useState([]);useEffect(()=>{api('/public/services').then(setServices).catch(()=>{});api('/public/landing').then(setLandingPages).catch(()=>{});},[]);useEffect(()=>{const snapshot=document.getElementById('seo-snapshot'),site=document.querySelector('.public-site');if(!snapshot||!site)return;const removeWhenReady=()=>{if(site.querySelector('h1')&&!site.querySelector('.public-spinner')){snapshot.remove();observer.disconnect();}};const observer=new MutationObserver(removeWhenReady);observer.observe(site,{childList:true,subtree:true});removeWhenReady();return()=>observer.disconnect();},[]);return <SeoSettingsContext.Provider value={settings||{}}><LandingPagesContext.Provider value={landingPages}><div className="public-site"><Routes><Route path="/" element={<HomePage settings={settings}/>}/><Route path="/about" element={<AboutPage settings={settings} services={services}/>}/><Route path="/services" element={<ServicesPage settings={settings}/>}/><Route path="/services/:slug" element={<ServiceDetail settings={settings} services={services}/>}/><Route path="/events" element={<EventsPage settings={settings} services={services}/>}/><Route path="/events/:slug" element={<EventDetail settings={settings} services={services}/>}/><Route path="/training" element={<TrainingPage settings={settings} services={services}/>}/><Route path="/team" element={<TeamPage settings={settings} services={services}/>}/><Route path="/contact" element={<ContactPage settings={settings} services={services}/>}/><Route path="/get-a-quote" element={<ContactPage settings={settings} services={services} quote/>}/><Route path="/privacy" element={<PrivacyPage settings={settings} services={services}/>}/><Route path="/:slug" element={<LandingPage settings={settings} services={services}/>}/><Route path="*" element={<NotFound settings={settings} services={services}/>}/></Routes></div></LandingPagesContext.Provider></SeoSettingsContext.Provider>;}
function NotFound({settings,services}) {return <Shell settings={settings} services={services}><main className="not-found container"><span className="brand-shield"><ShieldCheck size={25}/></span><p className="eyebrow">404</p><h1>Page not found</h1><p>This page isn’t available.</p><Link className="button button-red" to="/">Return home</Link></main></Shell>;}

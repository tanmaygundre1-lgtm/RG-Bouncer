import { Link } from 'react-router-dom';
import { Bell, Briefcase, Camera, DoorOpen, Eye, KeyRound, Lock, Megaphone, Radio, Shield, ShieldCheck, Siren, Star, Ticket, UserRound, Users } from 'lucide-react';

const icons = { ticket: Ticket, star: Star, users: Users, 'door-open': DoorOpen, 'shield-check': ShieldCheck, 'user-round': UserRound, radio: Radio, shield: Shield, lock: Lock, siren: Siren, megaphone: Megaphone, camera: Camera, eye: Eye, 'key-round': KeyRound, briefcase: Briefcase, bell: Bell };
const defaults = { 'event-security': 'ticket', 'vip-protection': 'star', 'crowd-control': 'users', 'door-security': 'door-open', 'womens-security': 'shield-check', 'personal-bodyguard': 'user-round', 'security-equipment': 'radio' };
export function ServiceIcon({ iconKey, slug, size = 48, className = '' }) { const Icon = icons[iconKey || defaults[slug]] || Shield; return <Icon className={className} size={size} aria-hidden="true" />; }
export function cardParagraph(content = {}) { const text = String(content.cardParagraph || content.description || '').trim(); if (content.cardParagraph || text.length <= 220) return text; const cut = text.slice(0, 220), boundary = cut.lastIndexOf(' '); return `${cut.slice(0, boundary > 0 ? boundary : 220).trimEnd()}…`; }
export function ServiceArt({ content = {}, slug, className = '' }) {
  const cover = content.coverMediaId || content.coverImage;
  if (content.cardStyle === 'photo' && cover?.url) return <img className={`service-card-art ${className}`} src={cover.url} alt={cover.altText?.trim() || `${content.title || slug} in Pune`} width="640" height="480" loading="lazy" />;
  if (content.iconMediaId?.url) return <img className={`service-card-art service-icon-art ${className}`} src={content.iconMediaId.url} alt={content.iconMediaId.altText?.trim() || `${content.title || slug} in Pune`} width="512" height="512" loading="lazy" />;
  return <span className={`service-card-art service-icon-fallback ${className}`} aria-hidden="true"><ServiceIcon iconKey={content.iconKey} slug={slug} /></span>;
}
export function serviceCardBackground(backgrounds = {}, item = {}) {
  const content = item.content || {};
  const override = backgrounds[item.id || item._id];
  if (override?.url) return override;
  const cover = content.coverMediaId || content.coverImage;
  return cover?.url ? cover : null;
}
export function ServiceCard({ item, index = 0, homepage = false, backgrounds, previewHover = false, onClick }) {
  const content = item.content || {};
  if (homepage) {
    const background = backgrounds ? serviceCardBackground(backgrounds, item) : serviceCardBackground({}, item);
    return <Link className={`service-card home-service-card${previewHover ? ' preview-hover-state' : ''}`} to={`/services/${item.slug}`} onClick={onClick} aria-label={`${content.title || 'Service'}: learn more`}>
      <span className="home-service-background" aria-hidden="true" style={background?.url ? { backgroundImage: `url("${background.url}")` } : undefined} />
      <span className="home-service-top"><span className="home-service-icon"><ServiceIcon iconKey={content.iconKey} slug={item.slug} size={25} /></span><span className="home-service-index">/ {String(index + 1).padStart(2, '0')}</span></span>
      <span className="home-service-bottom"><strong className="home-service-title">{content.title}</strong><span className="home-service-descriptions"><span className="home-service-short">{content.shortDescription}</span><span className="home-service-long">{cardParagraph(content)}</span></span><span className="home-service-learn">Learn more <span aria-hidden="true">→</span></span></span>
    </Link>;
  }
  const photo = content.cardStyle === 'photo' && Boolean((content.coverMediaId || content.coverImage)?.url);
  return <Link className={`service-card service-card-${photo ? 'photo' : 'icon'}`} data-card-style={photo ? 'photo' : 'icon'} to={`/services/${item.slug}`}>
    <span className="service-index">/ {String(index + 1).padStart(2, '0')}</span>
    <ServiceArt content={content} slug={item.slug} />
    <h3>{content.title}</h3><div className="service-card-hover"><p>{content.shortDescription}</p><span>Learn more <span aria-hidden="true">↗</span></span></div>
  </Link>;
}

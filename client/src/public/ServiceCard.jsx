import { Link } from 'react-router-dom';
import { DoorOpen, Radio, Shield, ShieldCheck, Star, Ticket, UserRound, Users } from 'lucide-react';

const icons={'event-security':Ticket,'vip-protection':Star,'crowd-control':Users,'door-security':DoorOpen,'womens-security':ShieldCheck,'personal-bodyguard':UserRound,'security-equipment':Radio};
export function ServiceIcon({slug,size=86,className=''}){const Icon=icons[slug]||Shield;return <Icon className={className} size={size} aria-hidden="true"/>;}
export function ServiceArt({content={},slug,className=''}){
  const photo=content.cardStyle==='photo'&&content.coverImage?.url;
  if(photo)return <img className={`service-card-art ${className}`} src={content.coverImage.url} alt="" loading="lazy"/>;
  if(content.iconMediaId?.url)return <img className={`service-card-art service-icon-art ${className}`} src={content.iconMediaId.url} alt="" loading="lazy"/>;
  return <span className={`service-card-art service-icon-fallback ${className}`} aria-hidden="true"><ServiceIcon slug={slug}/></span>;
}
export function ServiceCard({item,index}){
  const content=item.content||{},photo=content.cardStyle==='photo'&&Boolean(content.coverImage?.url);
  return <Link className={`service-card service-card-${photo?'photo':'icon'}`} data-card-style={photo?'photo':'icon'} to={`/services/${item.slug}`}>
    <span className="service-index">/ {String(index+1).padStart(2,'0')}</span>
    <ServiceArt content={content} slug={item.slug}/>
    <h3>{content.title}</h3><div className="service-card-hover"><p>{content.shortDescription}</p><span>Learn more <span aria-hidden="true">↗</span></span></div>
  </Link>;
}

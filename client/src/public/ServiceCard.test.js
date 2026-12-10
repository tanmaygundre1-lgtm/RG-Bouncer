import { describe,expect,it,vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ServiceCard,cardParagraph,serviceCardBackground } from './ServiceCard.jsx';
import { QuoteForm } from './PublicApp.jsx';

vi.mock('react-router-dom',()=>({
  Link:({to,children,...props})=>React.createElement('a',{...props,href:to},children),
  MemoryRouter:({children})=>children,
  Route:()=>null,
  Routes:({children})=>children,
  useLocation:()=>({pathname:'/',search:''}),
  useParams:()=>({})
}));
vi.mock('./ModelViewer.jsx',()=>({ModelViewer:()=>null}));

const render=props=>renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(ServiceCard,props)));
describe('service cards and quote services',()=>{
 it('renders the homepage card as one full-card link with only Lucide art and the supplied background',()=>{
  const background={url:'https://cdn.example.test/card.webp'};
  const markup=render({homepage:true,backgrounds:{'service-1':background},item:{id:'service-1',slug:'event-security',content:{title:'Event Security',shortDescription:'Short public copy',cardParagraph:'Expanded card copy',iconKey:'ticket'}},index:0});
  expect(markup).toContain('class="service-card home-service-card"');
  expect(markup).toContain('href="/services/event-security"');
  expect(markup).toContain('background-image:url(&quot;https://cdn.example.test/card.webp&quot;)');
  expect(markup).toContain('home-service-short');expect(markup).toContain('home-service-long');
  expect(markup).toContain('home-service-icon');expect(markup).toContain('Learn more');
  expect(markup).not.toContain('service-art/event-security.png');
 });
 it('uses the background override, then the service cover, then the gradient fallback',()=>{
  const item={id:'service-1',content:{coverImage:{url:'https://cdn.example.test/cover.jpg'}}};
  const override={url:'https://cdn.example.test/override.jpg'};
  expect(serviceCardBackground({'service-1':override},item)).toBe(override);
  expect(serviceCardBackground({},item)).toBe(item.content.coverImage);
  const mediaIdCover={url:'https://cdn.example.test/cover-media-id.jpg'};
  expect(serviceCardBackground({}, {id:'service-2',content:{coverMediaId:mediaIdCover}})).toBe(mediaIdCover);
  expect(serviceCardBackground({}, {id:'service-2',content:{}})).toBeNull();
 });
 it('uses the card paragraph or trims the fallback description at a word boundary',()=>{
  expect(cardParagraph({cardParagraph:'Expanded card copy',description:'Long service description'})).toBe('Expanded card copy');
  const fallback=cardParagraph({description:`${'a'.repeat(215)} service description continues past the card limit`});
  expect(fallback).toBe(`${'a'.repeat(215)}…`);
 });
 it('renders both photo and icon card styles',()=>{
  const photo=render({item:{slug:'photo-service',content:{title:'Photo service',shortDescription:'Photo copy',cardStyle:'photo',coverImage:{url:'https://cdn.example.test/photo.jpg'}}},index:0});
  const icon=render({item:{slug:'event-security',content:{title:'Event Security',cardStyle:'icon',iconMediaId:{url:'https://cdn.example.test/icon.png'}}},index:1});
  expect(photo).toContain('data-card-style="photo"');expect(photo).toContain('https://cdn.example.test/photo.jpg');expect(icon).toContain('data-card-style="icon"');expect(icon).toContain('https://cdn.example.test/icon.png');expect(icon).toContain('href="/services/event-security"');expect(icon).toContain('Learn more');
 });
 it('falls back to the built-in icon for photo style without a cover',()=>{
  const markup=render({item:{slug:'event-security',content:{title:'Security',cardStyle:'photo',coverImage:null}},index:0});expect(markup).toContain('data-card-style="icon"');expect(markup).toContain('service-icon-fallback');expect(markup).toContain('<svg');
 });
 it('includes every published service in the quote selector, including the seventh',()=>{
  const services=Array.from({length:7},(_,index)=>({id:`id-${index}`,content:{title:index===6?'Security Equipment':`Service ${index+1}`}}));
  const markup=renderToStaticMarkup(React.createElement(QuoteForm,{services,privacy:false,settings:{},source:'home_form'}));expect(markup).toContain('<option value="id-6">Security Equipment</option>');expect((markup.match(/<option value=/g)||[]).length).toBe(8);
 });
});

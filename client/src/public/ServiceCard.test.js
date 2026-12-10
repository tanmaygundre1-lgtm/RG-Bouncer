import { describe,expect,it,vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ServiceCard } from './ServiceCard.jsx';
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

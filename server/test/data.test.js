import {describe,it,expect} from 'vitest';
import {nextLeadNumber,Lead,modelNames} from '../src/models/index.js';
import {pages,services,categories,faqs,homeContent} from '../src/services/seedData.js';
describe('phase 1 data rules',()=>{
 it('defines all thirteen PRD collections, landing pages, and the atomic counter',()=>{expect(modelNames).toHaveLength(15);expect(modelNames).toContain('LandingPage');});
 it('contains the complete seed set without example events or staff',()=>{expect(pages).toHaveLength(9);expect(services).toHaveLength(7);expect(categories).toHaveLength(5);expect(faqs).toHaveLength(4);expect(homeContent.status).toBe('Published');expect(faqs.every(f=>f.status==='Draft'&&f.published===null&&f.draft.answer==='')).toBe(true);});
 it('allocates unique lead numbers under concurrent requests',async()=>{const values=await Promise.all(Array.from({length:40},()=>nextLeadNumber()));expect(new Set(values).size).toBe(40);expect(values).toContain('RG-0101');await Promise.all(values.map((leadNumber,i)=>Lead.create({leadNumber,name:`Lead ${i}`,phone:'123',serviceName:'Event Security',location:'Pune',source:'home_form',channel:'form'})));expect(await Lead.countDocuments()).toBe(40);});
});

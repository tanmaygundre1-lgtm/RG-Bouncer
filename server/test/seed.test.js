import {describe,it,expect} from 'vitest';
import {runSeed} from '../scripts/seed.js';
import {AdminUser,Page,HomeContent,Service,Event,EventCategory,TrainingModule,StaffProfile,Faq,SiteSettings} from '../src/models/index.js';
const env={FIRST_ADMIN_NAME:'First Admin',FIRST_ADMIN_EMAIL:'first@example.com',FIRST_ADMIN_PASSWORD:'correct-horse-battery',MONGODB_URI:process.env.MONGODB_URI};
describe('seed script',()=>{
 it('requires bootstrap credentials when seeding',async()=>{await expect(runSeed({...env,FIRST_ADMIN_NAME:undefined,FIRST_ADMIN_EMAIL:undefined,FIRST_ADMIN_PASSWORD:undefined})).rejects.toThrow(/FIRST_ADMIN_NAME/);});
 it('is idempotent and never overwrites edited content',async()=>{
  await runSeed(env); await Page.updateOne({slug:'about'},{$set:{'published.heading':'Edited heading'}}); await runSeed(env);
  expect(await AdminUser.countDocuments()).toBe(1);expect(await Page.countDocuments()).toBe(9);expect(await Page.findOne({slug:'about'}).then(p=>p.published.heading)).toBe('Edited heading');expect(await HomeContent.countDocuments()).toBe(1);expect(await Service.countDocuments()).toBe(7);expect(await EventCategory.countDocuments()).toBe(5);expect(await Faq.countDocuments()).toBe(4);expect(await SiteSettings.countDocuments()).toBe(1);expect(await Event.countDocuments()).toBe(0);expect(await TrainingModule.countDocuments()).toBe(0);expect(await StaffProfile.countDocuments()).toBe(0);
 });
});

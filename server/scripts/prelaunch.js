import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { Event, Faq, HomeContent, LandingPage, Page, Service, SiteSettings, StaffProfile, TrainingModule } from '../src/models/index.js';
import { prelaunchIssues } from '../src/services/prelaunch.js';

let connected=false;
try{
  const env=loadEnv();
  await mongoose.connect(env.MONGODB_URI);connected=true;
  const [settings,pages,home,services,landingPages,events,training,staff,faqs]=await Promise.all([
    SiteSettings.findOne({key:'main'}).lean(),Page.find().lean(),HomeContent.find().lean(),Service.find().lean(),LandingPage.find().lean(),Event.find().lean(),TrainingModule.find().lean(),StaffProfile.find().lean(),Faq.find().lean()
  ]);
  const issues=prelaunchIssues(env,settings,[...pages,...home,...services,...landingPages,...events,...training,...staff,...faqs]);
  if(issues.length){console.error('Prelaunch checks failed:');for(const issue of issues)console.error(`- ${issue}`);process.exitCode=1;}
  else console.log('Prelaunch checks passed.');
}catch(error){console.error(`Prelaunch checks could not complete: ${error.message}`);process.exitCode=1;}
finally{if(connected)await mongoose.disconnect();}

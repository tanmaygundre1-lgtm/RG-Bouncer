export const pageSlugs=['home','about','services','events','training','team','contact','get-a-quote','privacy'];
const seo={title:'',description:'',shareImage:null,canonicalUrl:'',noIndex:false};
const pageCopy={
  home:{},
  about:{heading:'About R.G. Bouncer & Bodyguard',paragraph:'Learn about the approach and services of R.G. Bouncer & Bodyguard.',mission:'',vision:'',values:[],approach:'',credentials:[],image:null},
  services:{heading:'Security services',paragraph:'Explore the services offered by R.G. Bouncer & Bodyguard.',image:null},
  events:{heading:'Event security',paragraph:'Information about event security services and selected events.',image:null},
  training:{heading:'Training',paragraph:'An introduction to the training approach and modules.',image:null},
  team:{heading:'Our team',paragraph:'An introduction to the personnel categories and approach.',image:null},
  contact:{heading:'Contact',paragraph:'Contact R.G. Bouncer & Bodyguard to discuss an enquiry.',image:null},
  'get-a-quote':{heading:'Get a quote',paragraph:'Share a few details about the security services you need.',image:null},
  privacy:{heading:'Privacy policy',paragraph:'[PRIVACY POLICY TEXT REQUIRED]',image:null}
};
export const pages=pageSlugs.map(slug=>({slug,order:0,status:'Published',draft:null,published:pageCopy[slug],firstPublishedAt:null,seo:{...seo}}));
export const homeContent={key:'home',status:'Published',draft:null,firstPublishedAt:null,published:{
  serviceCardBackgrounds:{},
  hero:{label:'PROFESSIONAL SECURITY SERVICES | PUNE',headline:"Stand easy. We've got the door.",paragraph:'Discreet close protection and reliable event security across Pune and Maharashtra.',photo:null,photoStyle:'framed',modelMediaId:null,backgroundMediaId:null,modelSettings:{scale:1,rotationX:0,rotationY:0,rotationZ:0},infoCardTitle:'R.G. Bouncer & Bodyguard',infoCardText:'A considered approach to each security requirement.'},
  about:{heading:'Security is more than just presence.',paragraph:'Learn about our approach to security services and client enquiries.',tags:['Planning','Professionalism']},
  teamApproach:{heading:'Prepared. Present. Professional.',paragraph:'An introduction to the people and preparation behind each assignment.',photo:null},
  media:{type:'image',mediaId:null,videoUrl:'',heading:'',description:''},
  whyCards:[{title:'Professional Conduct',description:'A clear, respectful approach to each assignment.'},{title:'Assignment-Specific Planning',description:'Planning shaped around the requirements shared with us.'},{title:'Team Coordination',description:'A coordinated approach to the agreed work.'},{title:'Male and Female Personnel',description:'Ask about personnel options for your requirements.'}],
  steps:[{title:'Enquiry',description:'Share the details of your requirements.'},{title:'Consultation',description:'Discuss the assignment and your priorities.'},{title:'Security Planning',description:'Review the proposed scope and arrangements.'},{title:'Deployment',description:'Confirm the agreed service details.'}],
  quoteCard:{label:'ENQUIRIES',heading:'Need immediate or scheduled security?',text:'Contact our team to discuss your security requirements.'}
}};
export const services=[
 ['event-security','Event Security','Security support for events and gatherings.'],
 ['vip-protection','VIP Protection','Close protection arrangements discussed around individual requirements.'],
 ['crowd-control','Crowd Control','Support for managing guest movement at an event.'],
 ['door-security','Door Security','Entrance security support for venues and events.'],
 ['womens-security',"Women's Security",'Ask about security personnel options for your requirements.'],
 ['personal-bodyguard','Personal Bodyguard','Personal protection arrangements discussed around your requirements.'],
 ['security-equipment','Security Equipment','Ask us about security equipment for your event.']
].map(([slug,title,shortDescription],i)=>({slug,order:i===6?7:i,status:'Published',draft:null,firstPublishedAt:null,published:{title,shortDescription,description:shortDescription,cardStyle:'icon',iconMediaId:null,coverImage:null,gallery:[],inclusions:[],useCases:[],planning:'',faqs:[]}}));
export const categories=[['wedding','Wedding'],['corporate','Corporate'],['concert','Concert'],['vip-protection','VIP Protection'],['private-events','Private Events']].map(([slug,name],order)=>({slug,name,order}));
export const faqs=[['booking-notice','What notice should I give when booking?'],['female-personnel','Can I request female personnel?'],['background-checks','Do you conduct background checks?'],['areas-served','Which areas do you serve?']].map(([slug,question],order)=>({slug,order,status:'Draft',draft:{question,answer:''},published:null,firstPublishedAt:null}));

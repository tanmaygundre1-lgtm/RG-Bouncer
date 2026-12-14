import mongoose from 'mongoose';

const { Schema } = mongoose;
const options = { timestamps: true, strict: 'throw' };
const seoSchema = new Schema({ title: String, description: String, shareImage: { type: Schema.Types.ObjectId, ref: 'MediaAsset' }, canonicalUrl: String, noIndex: { type: Boolean, default: false } }, { _id: false });
const eventGallerySchema = new Schema({ mediaId:{type:Schema.Types.ObjectId,ref:'MediaAsset',required:true}, caption:{type:String,default:''}, order:{type:Number,default:0}, showOnHome:{type:Boolean,default:false} }, {_id:false});
const eventContentSchema = new Schema({ title:String, city:String, date:Date, description:String, categoryId:{type:Schema.Types.ObjectId,ref:'EventCategory',default:null}, serviceIds:[{type:Schema.Types.ObjectId,ref:'Service'}], requirements:String, coverImage:{type:Schema.Types.ObjectId,ref:'MediaAsset',default:null}, gallery:{type:[eventGallerySchema],default:[]}, featured:{type:Boolean,default:false}, seo:{type:seoSchema,default:()=>({})} }, {_id:false,strict:'throw'});
const draftContent = fields => ({ status: { type: String, enum: ['Draft','Published','Archived'], default: 'Draft', index: true }, draft: { type: Schema.Types.Mixed, default: null }, published: { type: Schema.Types.Mixed, default: null }, firstPublishedAt: { type: Date, default: null }, ...fields });
const slugUnique = { type: String, required: true, trim: true, lowercase: true, unique: true, index: true };
const define = (name, fields, extra = {}) => {
  if (mongoose.models[name]) return mongoose.models[name];
  const { indexes = [], ...schemaOptions } = extra;
  const schema = new Schema(fields, { ...options, ...schemaOptions });
  for (const [keys, indexOptions] of indexes) schema.index(keys, indexOptions);
  return mongoose.model(name, schema);
};

export const AdminUser = define('AdminUser', { name: { type:String, required:true, trim:true }, email: { type:String, required:true, lowercase:true, trim:true, unique:true, index:true }, passwordHash: { type:String, required:true, select:false }, active: { type:Boolean, default:true, index:true }, totpSecretEncrypted:{type:String,default:null,select:false},totpEnabled:{type:Boolean,default:false},recoveryCodeHashes:{type:[String],default:[],select:false},totpLastUsedStep:{type:Number,default:-1,select:false},sessionIds:{type:[String],default:[],select:false}, lastLogin: Date });
export const HomeContent = define('HomeContent', { ...draftContent({}), key: { type:String, default:'home', unique:true, immutable:true } });
export const Page = define('Page', { ...draftContent({}), slug: slugUnique, order:{type:Number,default:0,index:true}, seo: { type:seoSchema, default:()=>({}) } });
export const Service = define('Service', { ...draftContent({}), slug:slugUnique, order:{type:Number,default:0,index:true} }, { indexes:[[{status:1,order:1,createdAt:1}]] });
export const LandingPage = define('LandingPage', { ...draftContent({}), slug:slugUnique, order:{type:Number,default:0,index:true} }, { indexes:[[{status:1,order:1,createdAt:1}]] });
export const Event = define('Event', { ...draftContent({}), draft:{type:eventContentSchema,default:null}, published:{type:eventContentSchema,default:null}, slug:slugUnique, order:{type:Number,default:0,index:true} }, { indexes:[[{status:1,'published.date':-1}], [{status:1,order:1,createdAt:1}], [{status:1,'published.categoryId':1}]] });
export const EventCategory = define('EventCategory', { name:{type:String,required:true,trim:true}, slug:slugUnique, order:{type:Number,default:0,index:true} });
export const TrainingModule = define('TrainingModule', { ...draftContent({}), slug:slugUnique, order:{type:Number,default:0,index:true} });
export const StaffProfile = define('StaffProfile', { ...draftContent({}), slug:slugUnique, order:{type:Number,default:0,index:true} });
const storageDependencySchema=new Schema({publicId:{type:String,required:true},resourceType:{type:String,enum:['raw'],default:'raw'}},{_id:false});
export const MediaAsset = define('MediaAsset', { url:{type:String,required:true}, publicId:{type:String,required:true,unique:true}, name:{type:String,required:true}, folder:{type:String,default:''}, caption:{type:String,default:''}, altText:{type:String,default:''}, size:{type:Number,required:true}, type:{type:String,enum:['image/jpeg','image/png','image/webp','video/mp4','model/gltf-binary','model/gltf+json'],required:true}, resourceType:{type:String,enum:['image','video','raw'],default:'image'}, dependencies:{type:[storageDependencySchema],default:[]} }, { indexes:[[{folder:1,createdAt:-1}]] });
export const Faq = define('Faq', { ...draftContent({}), slug:slugUnique, order:{type:Number,default:0,index:true} }, { indexes:[[{status:1,order:1,createdAt:1}]] });
const noteSchema = new Schema({ text:{type:String,required:true}, adminId:{type:Schema.Types.ObjectId,ref:'AdminUser',required:true}, createdAt:{type:Date,default:Date.now} }, {_id:true});
export const Lead = define('Lead', { leadNumber:{type:String,required:true,unique:true,index:true}, name:{type:String,required:true}, phone:{type:String,required:true}, serviceId:{type:Schema.Types.ObjectId,ref:'Service',default:null}, serviceName:{type:String,required:true}, location:{type:String,required:true}, details:{type:String,default:''}, status:{type:String,enum:['New','Contacted','Qualified','Quoted','Converted','Closed','Spam'],default:'New',index:true}, notes:{type:[noteSchema],default:[]}, assignedTo:{type:Schema.Types.ObjectId,ref:'AdminUser',default:null}, source:{type:String,enum:['home_form','quote_page','contact_page'],required:true}, channel:{type:String,enum:['form','whatsapp'],required:true} }, { indexes:[[{status:1,createdAt:-1}], [{assignedTo:1,status:1}]] });
export const SiteSettings = define('SiteSettings', { key:{type:String,default:'main',unique:true,immutable:true}, businessName:{type:String,default:'R.G. Bouncer & Bodyguard'}, logoMediaId:{type:Schema.Types.ObjectId,ref:'MediaAsset',default:null}, faviconMediaId:{type:Schema.Types.ObjectId,ref:'MediaAsset',default:null}, address:{type:String,default:''}, streetAddress:{type:String,default:''}, addressLocality:{type:String,default:''}, addressRegion:{type:String,default:''}, postalCode:{type:String,default:''}, addressCountry:{type:String,default:'IN'}, latitude:{type:Number,default:null}, longitude:{type:Number,default:null}, mapEmbedUrl:{type:String,default:''}, phone1:{type:String,default:''}, phone2:{type:String,default:''}, whatsappNumber:{type:String,default:''}, email:{type:String,default:''}, enquiryAlertEmail:{type:String,default:''}, hours:{type:Schema.Types.Mixed,default:{}}, serviceAreas:{type:[String],default:[]}, socialLinks:{type:Schema.Types.Mixed,default:{}}, legalLinks:{type:Schema.Types.Mixed,default:{}}, defaultSeo:{type:seoSchema,default:()=>({})} });
export const AuditLog = define('AuditLog', { adminId:{type:Schema.Types.ObjectId,ref:'AdminUser',default:null,index:true}, action:{type:String,required:true,index:true}, targetType:{type:String,required:true}, targetId:{type:String,default:''}, changedFields:{type:[String],default:[]}, metadata:{type:Schema.Types.Mixed,default:{}}, time:{type:Date,default:Date.now,index:true} });
export const Counter = define('Counter', { _id:{type:String,required:true}, value:{type:Number,default:0}, lockOwner:{type:String}, lockedUntil:{type:Date,default:()=>new Date(0)} }, { versionKey:false });
export async function nextLeadNumber() {
  for (let attempt=0; attempt<3; attempt++) {
    try {
      const row=await Counter.findOneAndUpdate({_id:'leadNumber'},{$inc:{value:1}},{upsert:true,new:true,setDefaultsOnInsert:true});
      return `RG-${String(row.value+100).padStart(4,'0')}`;
    } catch(error) {
      if(error?.code!==11000 || attempt===2) throw error;
    }
  }
  throw new Error('Unable to allocate a lead number');
}
export const modelNames = ['AdminUser','HomeContent','Page','Service','LandingPage','Event','EventCategory','TrainingModule','StaffProfile','MediaAsset','Faq','Lead','SiteSettings','AuditLog','Counter'];

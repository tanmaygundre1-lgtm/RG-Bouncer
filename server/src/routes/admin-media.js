import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import { z } from 'zod';
import { MediaAsset } from '../models/index.js';
import { recordAudit } from '../services/audit.js';
import { createCloudinaryProvider } from '../services/cloudinary.js';
import { findMediaUsage } from '../services/mediaUsage.js';
import { asyncRoute,HttpError } from '../utils/httpError.js';
import { createSemaphore } from '../middleware/requestGuards.js';

const router=Router();
const MAX_IMAGE_BYTES=5*1024*1024;
const MAX_LARGE_FILE_BYTES=50*1024*1024;
const MAX_REQUEST_BYTES=60*1024*1024;
const uploadSemaphore=createSemaphore(2);
const uploadTimeout=(req,res,next)=>{
  req.setTimeout(120000,()=>{if(!res.headersSent)res.status(408).json({error:'Upload request timed out'});else res.destroy();});
  next();
};

const imageMime=buffer=>{
  if(buffer.length>=3&&buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff)return 'image/jpeg';
  if(buffer.length>=8&&buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
  if(buffer.length>=12&&buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP')return 'image/webp';
  return null;
};
async function* boundedRequest(req){
  let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>MAX_REQUEST_BYTES)throw new HttpError(413,'Upload request is too large');yield chunk;}
}
async function multipart(req){
  const declared=Number(req.headers['content-length']||0);
  if(declared>MAX_REQUEST_BYTES)throw new HttpError(413,'Upload request is too large');
  const stream=Readable.toWeb(Readable.from(boundedRequest(req)));
  const request=new Request(`http://${req.headers.host||'localhost'}${req.originalUrl}`,{method:req.method,headers:{'content-type':req.headers['content-type']},body:stream,duplex:'half'});
  let form;
  try{form=await request.formData();}catch(error){if(error instanceof HttpError)throw error;throw new HttpError(400,'Invalid multipart upload');}
  const files=form.getAll('file');
  if(files.length!==1||typeof files[0]?.arrayBuffer!=='function')throw new HttpError(400,'Exactly one file field is required');
  const file=files[0],name=file.name||'',extension=name.toLowerCase().split('.').pop();
  const buffer=Buffer.from(await file.arrayBuffer());
  let type,resourceType,maximum;
  if(['jpg','jpeg','png','webp'].includes(extension)){
    type=imageMime(buffer);resourceType='image';maximum=MAX_IMAGE_BYTES;
    if(!type||type!==file.type)throw new HttpError(415,'Only verified JPEG, PNG, or WebP images are accepted');
  }else if(extension==='mp4'){
    type='video/mp4';resourceType='video';maximum=MAX_LARGE_FILE_BYTES;
    if(buffer.length<12||buffer.toString('ascii',4,8)!=='ftyp'||file.type!=='video/mp4')throw new HttpError(415,'Only verified MP4 video files are accepted');
  }else if(extension==='glb'){
    type='model/gltf-binary';resourceType='raw';maximum=MAX_LARGE_FILE_BYTES;
    if(buffer.length<20||buffer.toString('ascii',0,4)!=='glTF'||buffer.readUInt32LE(4)!==2||buffer.readUInt32LE(8)!==buffer.length||buffer.readUInt32LE(16)!==0x4e4f534a||buffer.readUInt32LE(12)>buffer.length-20)throw new HttpError(415,'The GLB file is invalid or unsupported');
    try{JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)).trim());}catch{throw new HttpError(415,'The GLB file contains invalid glTF data');}
    if(file.type&&!['model/gltf-binary','application/octet-stream'].includes(file.type))throw new HttpError(415,'The GLB file type does not match its contents');
  }else if(extension==='gltf'){
    type='model/gltf+json';resourceType='raw';maximum=MAX_LARGE_FILE_BYTES;
    if(file.type&&!['model/gltf+json','application/json','text/plain','application/octet-stream'].includes(file.type))throw new HttpError(415,'The glTF file type does not match its contents');
  }else throw new HttpError(415,'Supported uploads are JPEG, PNG, WebP, MP4, GLB and glTF files');
  if(buffer.length>maximum)throw new HttpError(413,`This file must be ${maximum===MAX_IMAGE_BYTES?'5 MB':'50 MB'} or smaller`);

  const textField=field=>{const value=form.get(field);return typeof value==='string'?value:'';};
  const metadata=z.object({name:z.string().trim().max(120).optional(),caption:z.string().trim().max(300).optional(),altText:z.string().trim().max(300).optional(),folder:z.string().trim().max(80).optional()}).parse({name:textField('name')||undefined,caption:textField('caption')||undefined,altText:textField('altText')||undefined,folder:textField('folder')||undefined});
  let folder=metadata.folder||'media';
  folder=folder.toLowerCase().replace(/[^a-z0-9/_-]/g,'-').replace(/\.{2,}/g,'').replace(/^\/+|\/+$/g,'');
  if(!folder||folder.includes('..'))throw new HttpError(400,'Invalid media folder');
  if(metadata.name)metadata.name=metadata.name.replace(/[\u0000-\u001f\u007f]/g,'');

  let modelDocument=null,resourceMap=new Map(),resources=[];
  if(extension==='gltf'){
    try{modelDocument=JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/,''));}catch{throw new HttpError(415,'The glTF file must contain valid JSON');}
    if(!modelDocument||modelDocument.asset?.version!=='2.0')throw new HttpError(415,'Only glTF 2.0 files are supported');
    const requiredPaths=[...(modelDocument.buffers||[]),...(modelDocument.images||[])].map(item=>item.uri).filter(uri=>uri&&!uri.startsWith('data:'));
    const normalized=requiredPaths.map(normalizeResourcePath);
    if(normalized.some(path=>!path))throw new HttpError(400,'glTF resources must be local files in the same folder or embedded data');
    const resourceFiles=form.getAll('resource'),resourcePaths=form.getAll('resourcePath');
    if(resourceFiles.length!==resourcePaths.length||resourceFiles.some(file=>typeof file?.arrayBuffer!=='function'))throw new HttpError(400,'Each glTF resource file needs a matching resource path');
    const required=new Set(normalized);
    for(let index=0;index<resourceFiles.length;index++){
      const path=normalizeResourcePath(String(resourcePaths[index]));
      if(!path||!required.has(path)||resourceMap.has(path))throw new HttpError(400,'A glTF resource path is invalid or not referenced by the model');
      const resource=resourceFiles[index],resourceBuffer=Buffer.from(await resource.arrayBuffer());
      if(!resourceBuffer.length||resourceBuffer.length>10*1024*1024)throw new HttpError(413,'Each glTF resource must be 10 MB or smaller');
      const expectedImageType=path.toLowerCase().match(/\.(jpg|jpeg|png|webp)$/)?.[1];
      if(expectedImageType){
        const verified=imageMime(resourceBuffer);
        const extensionMatches=verified==='image/jpeg'&&['jpg','jpeg'].includes(expectedImageType)||verified==='image/png'&&expectedImageType==='png'||verified==='image/webp'&&expectedImageType==='webp';
        if(!extensionMatches)throw new HttpError(415,'A glTF texture has an invalid image signature');
      }
      const resourceEntry={path,buffer:resourceBuffer,extension:path.split('.').pop().toLowerCase()};
      resourceMap.set(path,resourceEntry);resources.push(resourceEntry);
    }
    if([...required].some(path=>!resourceMap.has(path)))throw new HttpError(400,'Upload every local file referenced by the glTF model');
  }else if(form.getAll('resource').length||form.getAll('resourcePath').length){
    throw new HttpError(400,'Supporting files can only be uploaded with a glTF model');
  }
  const validExtensions=new Set(['bin','jpg','jpeg','png','webp','ktx2','basis']);
  if(resources.some(resource=>!validExtensions.has(resource.extension)))throw new HttpError(415,'Unsupported glTF resource file extension');
  return {buffer,type,resourceType,extension,folder,filename:`${extension==='mp4'?'video':extension==='glb'||extension==='gltf'?'model':'image'}-${randomUUID()}.${extension}`,metadata,modelDocument,resources};
}
function normalizeResourcePath(value){
  let path;
  try{path=decodeURIComponent(value);}catch{return null;}
  if(!path||path.startsWith('/')||path.includes('\\')||path.includes(':')||path.includes('?')||path.includes('#'))return null;
  const parts=path.split('/');
  if(parts.some(part=>!part||part==='.'||part==='..'))return null;
  return parts.join('/');
}
function providerFrom(req){return req.app.locals.mediaProvider||createCloudinaryProvider(req.app.locals.env);}
async function discardUploads(provider,uploads){await Promise.allSettled(uploads.map(upload=>provider.destroy(upload.publicId,upload.resourceType)));}

router.get('/',asyncRoute(async(req,res)=>{
  const page=z.coerce.number().int().min(1).default(1).parse(req.query.page);
  const limit=z.coerce.number().int().min(1).max(100).default(30).parse(req.query.limit);
  const query={};
  if(req.query.folder)query.folder=String(req.query.folder).slice(0,80);
  if(req.query.search){const search=String(req.query.search).slice(0,100).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');query.$or=['name','caption','altText'].map(key=>({[key]:{$regex:search,$options:'i'}}));}
  const [items,total]=await Promise.all([MediaAsset.find(query).sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),MediaAsset.countDocuments(query)]);
  res.json({items,page,limit,total});
}));
router.post('/',uploadSemaphore,uploadTimeout,asyncRoute(async(req,res)=>{
  const data=await multipart(req),provider=providerFrom(req),uploads=[];
  let persisted=false;
  try{
    let mainBuffer=data.buffer,dependencies=[];
    if(data.modelDocument){
      for(const resource of data.resources){
        const uploaded=await provider.upload({buffer:resource.buffer,mime:imageMime(resource.buffer)||'application/octet-stream',folder:`${data.folder}/model-${randomUUID()}`,filename:`resource-${randomUUID()}.${resource.extension}`,resourceType:'raw'});
        if(!uploaded.url||!uploaded.publicId)throw new HttpError(502,'Model resource storage returned incomplete details');
        uploads.push({publicId:uploaded.publicId,resourceType:'raw'});
        dependencies.push({publicId:uploaded.publicId,resourceType:'raw'});
        resourceMapSet(data.modelDocument,resource.path,uploaded.url);
      }
      mainBuffer=Buffer.from(JSON.stringify(data.modelDocument));
    }
    const uploaded=await provider.upload({buffer:mainBuffer,mime:data.type,folder:data.folder,filename:data.filename,resourceType:data.resourceType});
    if(!uploaded.url||!uploaded.publicId)throw new HttpError(502,'Media storage returned incomplete details');
    uploads.push({publicId:uploaded.publicId,resourceType:data.resourceType});
    let asset;
    asset=await MediaAsset.create({url:uploaded.url,publicId:uploaded.publicId,name:data.metadata.name||data.filename,folder:data.folder,caption:data.metadata.caption||'',altText:data.metadata.altText||'',size:uploaded.size||mainBuffer.length,type:data.type,resourceType:data.resourceType,dependencies});
    persisted=true;
    await recordAudit({adminId:req.admin._id,action:'media_uploaded',targetType:'MediaAsset',targetId:asset.id,changedFields:['name','folder','caption','altText','size','type']});
    res.status(201).json(asset);
  }catch(error){if(uploads.length&&!persisted)await discardUploads(provider,uploads);throw error;}
}));
function resourceMapSet(document,path,url){
  for(const collection of ['buffers','images'])for(const item of document[collection]||[])if(item.uri&&!item.uri.startsWith('data:')&&normalizeResourcePath(item.uri)===path)item.uri=url;
}
router.patch('/:id',asyncRoute(async(req,res)=>{
  const body=z.object({name:z.string().trim().min(1).max(120).optional(),folder:z.string().trim().max(80).optional(),caption:z.string().trim().max(300).optional(),altText:z.string().trim().max(300).optional()}).strict().refine(value=>Object.keys(value).length>0).parse(req.body);
  if(body.name!==undefined)body.name=body.name.replace(/[\u0000-\u001f\u007f]/g,'');
  if(body.folder!==undefined){body.folder=body.folder.toLowerCase().replace(/[^a-z0-9/_-]/g,'-').replace(/\.{2,}/g,'').replace(/^\/+|\/+$/g,'');if(!body.folder)throw new HttpError(400,'Invalid media folder');}
  const asset=await MediaAsset.findByIdAndUpdate(req.params.id,{$set:body},{new:true,runValidators:true});
  if(!asset)throw new HttpError(404,'Media asset not found');
  await recordAudit({adminId:req.admin._id,action:'media_updated',targetType:'MediaAsset',targetId:asset.id,changedFields:Object.keys(body)});
  res.json(asset);
}));
router.delete('/:id',asyncRoute(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id))throw new HttpError(404,'Media asset not found');
  const asset=await MediaAsset.findById(req.params.id);
  if(!asset)throw new HttpError(404,'Media asset not found');
  const usage=await findMediaUsage(asset._id);
  if(usage.length)throw new HttpError(409,'Media is still in use',{usedIn:usage});
  const provider=providerFrom(req);
  for(const dependency of asset.dependencies||[])await provider.destroy(dependency.publicId,dependency.resourceType);
  if(asset.resourceType==='image')await provider.destroy(asset.publicId);
  else await provider.destroy(asset.publicId,asset.resourceType);
  await asset.deleteOne();
  await recordAudit({adminId:req.admin._id,action:'media_deleted',targetType:'MediaAsset',targetId:asset.id,changedFields:['deleted']});
  res.json({id:asset.id});
}));
export default router;

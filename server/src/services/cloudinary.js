import { createHash,randomUUID } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';

const signature=(parameters,secret)=>createHash('sha1').update(`${Object.entries(parameters).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>`${key}=${value}`).join('&')}${secret}`).digest('hex');
async function responseJson(response){let data;try{data=await response.json();}catch{data={};}if(!response.ok)throw new HttpError(502,'Media storage request failed',{providerStatus:response.status});return data;}
export function createCloudinaryProvider(env,fetcher=fetch){
  const configured=Boolean(env.CLOUDINARY_CLOUD_NAME&&env.CLOUDINARY_API_KEY&&env.CLOUDINARY_API_SECRET);
  return {
    async upload({buffer,mime,folder,filename,resourceType='image'}){
      if(!configured)throw new HttpError(503,'Image storage is not configured');
      const timestamp=Math.floor(Date.now()/1000);const publicId=resourceType==='raw'?filename:`rg-${randomUUID()}`;const params={folder,public_id:publicId,timestamp};
      const form=new FormData();form.set('file',`data:${mime};base64,${buffer.toString('base64')}`);form.set('api_key',env.CLOUDINARY_API_KEY);form.set('timestamp',String(timestamp));form.set('folder',folder);form.set('public_id',publicId);form.set('signature',signature(params,env.CLOUDINARY_API_SECRET));
      const data=await responseJson(await fetcher(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/${resourceType}/upload`,{method:'POST',body:form}));
      return {url:data.secure_url,publicId:data.public_id,size:data.bytes,type:data.format==='jpg'?'image/jpeg':mime};
    },
    async destroy(publicId,resourceType='image'){
      if(!configured)throw new HttpError(503,'Image storage is not configured');
      const timestamp=Math.floor(Date.now()/1000);const params={public_id:publicId,timestamp};const form=new FormData();form.set('public_id',publicId);form.set('api_key',env.CLOUDINARY_API_KEY);form.set('timestamp',String(timestamp));form.set('signature',signature(params,env.CLOUDINARY_API_SECRET));
      const data=await responseJson(await fetcher(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/${resourceType}/destroy`,{method:'POST',body:form}));
      if(data.result!=='ok'&&data.result!=='not found')throw new HttpError(502,'Media storage deletion failed');return data.result;
    }
  };
}

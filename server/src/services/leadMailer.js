import nodemailer from 'nodemailer';
import { SiteSettings } from '../models/index.js';

let transport;
export async function sendLeadAlert({lead}) {
  const settings=await SiteSettings.findOne({key:'main'}).select('enquiryAlertEmail').lean();
  if(!settings?.enquiryAlertEmail)return;
  const env=process.env;
  if(!env.SMTP_HOST||!env.SMTP_FROM)throw Object.assign(new Error('SMTP is not configured'),{code:'SMTP_NOT_CONFIGURED'});
  transport ||= nodemailer.createTransport({host:env.SMTP_HOST,port:Number(env.SMTP_PORT||587),secure:String(env.SMTP_SECURE).toLowerCase()==='true',auth:env.SMTP_USER?{user:env.SMTP_USER,pass:env.SMTP_PASS}:undefined});
  return transport.sendMail({from:env.SMTP_FROM,to:settings.enquiryAlertEmail,subject:`New enquiry ${lead.leadNumber}`,text:[`Lead: ${lead.leadNumber}`,`Name: ${lead.name}`,`Phone: ${lead.phone}`,`Service: ${lead.serviceName}`,`Location: ${lead.location}`,`Channel: ${lead.channel}`,`Source: ${lead.source}`,lead.details&&`Details: ${lead.details}`].filter(Boolean).join('\n')});
}

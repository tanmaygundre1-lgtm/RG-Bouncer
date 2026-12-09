const placeholderPatterns=[/\[(?:[^\]]*(?:required|placeholder|todo)[^\]]*)\]/i,/\blorem ipsum\b/i,/\bplaceholder\b/i,/\btodo\s*:/i,/\breplace this\b/i];
const defaultSecretPatterns=[/^replace-with/i,/^change-this/i,/^changeme$/i,/^example$/i,/^test-secret/i];

function containsPlaceholder(value){
  if(typeof value==='string')return placeholderPatterns.some(pattern=>pattern.test(value));
  if(Array.isArray(value))return value.some(containsPlaceholder);
  if(value&&typeof value==='object')return Object.values(value).some(containsPlaceholder);
  return false;
}
function isDefaultSecret(value){return !value||defaultSecretPatterns.some(pattern=>pattern.test(value));}

export function prelaunchIssues(env,settings,contentRecords){
  const issues=[];
  if(env.NODE_ENV!=='production')issues.push('NODE_ENV must be production');
  if(isDefaultSecret(env.SESSION_SECRET)||env.SESSION_SECRET.length<32)issues.push('SESSION_SECRET is unset, too short, or still a sample value');
  if(isDefaultSecret(env.FIRST_ADMIN_PASSWORD)||env.FIRST_ADMIN_PASSWORD.length<12)issues.push('FIRST_ADMIN_PASSWORD is unset or still a sample value');
  if(/@(?:example\.com|example\.test)$/i.test(env.FIRST_ADMIN_EMAIL||''))issues.push('FIRST_ADMIN_EMAIL must be a real administrator address');
  if(!String(env.PUBLIC_SITE_URL||'').startsWith('https://')||/\.example\.(?:com|test)$/i.test(env.PUBLIC_SITE_URL||''))issues.push('PUBLIC_SITE_URL must be a real HTTPS hostname');
  if(/(?:localhost|127\.0\.0\.1)/i.test(env.MONGODB_URI||''))issues.push('MONGODB_URI must point to the production database');
  if(!env.CLOUDINARY_CLOUD_NAME||!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET)issues.push('Cloudinary production credentials are incomplete');
  if(!env.SMTP_HOST||!env.SMTP_FROM||/example\.(?:com|test)$/i.test(env.SMTP_HOST||'')||/@example\.(?:com|test)$/i.test(env.SMTP_FROM||''))issues.push('SMTP_HOST and SMTP_FROM must be real values for enquiry alerts');
  if(env.SMTP_USER&&!env.SMTP_PASS)issues.push('SMTP_PASS is required when SMTP_USER is configured');
  if(!settings?.enquiryAlertEmail)issues.push('siteSettings.enquiryAlertEmail is missing');
  if(contentRecords.some(containsPlaceholder))issues.push('Published or draft content contains placeholder text');
  return issues;
}

import { AuditLog } from '../models/index.js';
export function recordAudit({ adminId = null, action, targetType = 'AdminUser', targetId = '', changedFields = [], metadata = {} }) {
  return AuditLog.create({ adminId, action, targetType, targetId: String(targetId || ''), changedFields, metadata });
}

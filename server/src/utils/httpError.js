export class HttpError extends Error {
  constructor(status,message,details){super(message);this.status=status;this.details=details;}
}
export const asyncRoute=handler=>(req,res,next)=>Promise.resolve(handler(req,res,next)).catch(next);

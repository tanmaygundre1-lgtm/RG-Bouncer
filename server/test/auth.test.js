import { describe,it,expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { AdminUser,AuditLog } from '../src/models/index.js';

const makeApp=()=>createApp({env:{NODE_ENV:'test',SESSION_SECRET:'test-secret-that-is-long-enough-for-validation',SESSION_MAX_AGE_MS:3600000,MONGODB_URI:process.env.MONGODB_URI,PUBLIC_SITE_URL:'http://localhost:5173',PORT:5000}});
async function admin(){return AdminUser.create({name:'Admin',email:'admin@example.com',passwordHash:await bcrypt.hash('correct-horse-battery',4)});}
const origin={'Origin':'http://localhost:5173'};
describe('admin authentication',()=>{
 it('logs in, returns a CSRF token, supports me, and logs out',async()=>{const app=makeApp();const user=await admin();const agent=request.agent(app);const login=await agent.post('/api/v1/admin/auth/login').set(origin).send({email:user.email,password:'correct-horse-battery'}).expect(200);expect(login.body.csrfToken).toBeTruthy();await agent.get('/api/v1/admin/auth/me').expect(200).expect(r=>expect(r.body.admin.email).toBe(user.email));await agent.post('/api/v1/admin/auth/logout').set('x-csrf-token',login.body.csrfToken).expect(204);await agent.get('/api/v1/admin/auth/me').expect(401);expect(await AuditLog.countDocuments({action:'login'})).toBe(1);expect(await AuditLog.countDocuments({action:'logout'})).toBe(1);});
 it('rejects wrong passwords and locks out after five failures from the IP',async()=>{const app=makeApp();await admin();for(let i=0;i<5;i++)await request(app).post('/api/v1/admin/auth/login').set(origin).send({email:'admin@example.com',password:'wrong'}).expect(401);await request(app).post('/api/v1/admin/auth/login').set(origin).send({email:'admin@example.com',password:'wrong'}).expect(429);expect(await AuditLog.countDocuments({action:'login_failed'})).toBe(6);});
 it('requires an allowed Origin on login and enforces CSRF on logout',async()=>{const app=makeApp();const user=await admin();await request(app).post('/api/v1/admin/auth/login').set('Origin','https://evil.example').send({email:user.email,password:'correct-horse-battery'}).expect(403);const agent=request.agent(app);await agent.post('/api/v1/admin/auth/login').set(origin).send({email:user.email,password:'correct-horse-battery'}).expect(200);await agent.post('/api/v1/admin/auth/logout').expect(403);await agent.post('/api/v1/admin/auth/logout').set('x-csrf-token','x').expect(403);});
});

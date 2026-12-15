import {randomBytes} from 'node:crypto';
import {ObjectId} from 'mongodb';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import {getDb} from './data/connection.js';
import {picture} from './data/demo.js';

export function configureDemo(app) {
  if(process.env.DEMO_MEMORY==='true' && !process.env.JWT_SECRET)
    process.env.JWT_SECRET=randomBytes(48).toString('hex');
  if((process.env.JWT_SECRET||'').length<32) throw Error('JWT_SECRET must contain at least 32 characters');
  const allowed=new Set((process.env.CORS_ORIGIN || 'http://localhost:8081').split(',').map(s=>s.trim()));
  app.disable('x-powered-by');
  if(process.env.RENDER==='true')app.set('trust proxy',1);
  app.get('/demo/images/:id',picture);
  app.use((req,res,next)=>{
    res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    const json=res.json.bind(res);
    res.json=data=>json(res.statusCode>=500?{message:'Error interno del servidor'}:data);
    if(req.headers.origin && !allowed.has(req.headers.origin))return res.sendStatus(403);
    next();
  });
  app.use(cors({origin:[...allowed]}));
  const counts=new Map();
  setInterval(()=>counts.clear(),60000).unref();
  app.use('/api',(req,res,next)=>{
    const auth=/^\/users\/(login|guest|register)/i.test(req.path);
    const key=req.ip+':'+auth;
    counts.set(key,(counts.get(key)||0)+1);
    if(counts.get(key)>(auth?15:180))return res.status(429).json({message:'Esperá un minuto antes de volver a intentar.'});
    for(const key of ['page','limit']){
      const value=req.query[key];
      if(value!==undefined && (typeof value!=='string'|| !/^[1-9]\d{0,3}$/.test(value)|| Number(value)>(key==='limit'?100:1000)))return res.sendStatus(400);
    }
    if(req.query.category && typeof req.query.category!=='string')return res.sendStatus(400);
    next();
  });
  app.post('/api/users/guest',async(req,res)=>{
    const _id=new ObjectId(), expiresAt=new Date(Date.now()+7200000);
    const user={_id,name:'Invitado',email:_id+'@example.invalid',role:'user',guest:true};
    await getDb().collection('users').insertOne({...user,expiresAt});
    const token=jwt.sign(user,process.env.JWT_SECRET,{expiresIn:'2h'});
    res.json({user,token,expiresAt:expiresAt.getTime()});
  });
  app.post('/api/users/login',(req,res,next)=>{
    const {email,password}=req.body||{};
    if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>128)return res.sendStatus(400);
    next();
  });
  app.post('/api/cart/add',(req,res,next)=>{
    const {productId,bultos,detalle}=req.body||{};
    if(typeof productId!=='string'||!/^\w{24}$/.test(productId)||!ObjectId.isValid(productId)||!Number.isInteger(bultos)||bultos<1||bultos>100||detalle!=null)return res.sendStatus(400);
    next();
  });
}

import express from 'express';
import cors from 'cors';
const field=(x,max=120)=>typeof x==='string' && !!x.trim() && x.length<=max;
const validEmail=x=>field(x,254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const item=x=>x && typeof x.productId==='string' && /^[0-9a-f]{24}$/i.test(x.productId) &&
  Number.isInteger(x.bultos) && x.bultos>0 && x.bultos<=1000 &&
  (x.detalle==null || (typeof x.detalle==='string' && x.detalle.length<=500));

export function configureSecurity(app){
  if((process.env.JWT_SECRET||'').length<32)throw Error('JWT_SECRET must contain at least 32 characters');
  const allowed=new Set((process.env.CORS_ORIGIN||'http://localhost:8081').split(',').map(s=>s.trim()));
  app.disable('x-powered-by');
  if(process.env.RENDER==='true')app.set('trust proxy',1);
  app.use((req,res,next)=>{
    res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    const json=res.json.bind(res);
    res.json=data=>json(res.statusCode>=500?{message:'Error interno del servidor'}:res.statusCode===400 && /Mongo|E11000|ObjectId|BSON|topology/i.test(data?.message||'')?{message:'Solicitud inválida'}:data);
    if(req.headers.origin && !allowed.has(req.headers.origin))return res.sendStatus(403);
    next();
  });
  app.use(cors({origin:[...allowed]}));
  app.use('/images', (req,res,next)=>{res.set('Cross-Origin-Resource-Policy','same-origin');next()});
  app.use(express.json({limit:'16kb'}));
  const counts=new Map();
  setInterval(()=>counts.clear(),60000).unref();
  app.use('/api',(req,res,next)=>{
    const auth=/^\/users\/(login|register)/i.test(req.path);
    const key=req.ip+':'+auth;
    counts.set(key,(counts.get(key)||0)+1);
    if(counts.get(key)>(auth?15:180))return res.status(429).json({message:'Esperá un minuto antes de volver a intentar.'});
    for(const key of ['page','limit']){
      const value=req.query[key];
      if(value!==undefined && (typeof value!=='string'|| !/^[1-9]\d{0,3}$/.test(value)|| Number(value)>(key==='limit'?100:1000)))return res.sendStatus(400);
    }
    for(const key of ['category','estado'])if(req.query[key]!==undefined&&!field(req.query[key]))return res.sendStatus(400);
    next();
  });
  app.post(['/api/users/register','/api/users/register-admin','/api/users/login'],(req,res,next)=>{
    const {email,password,name,direccion,telefono}=req.body||{};
    const login=/\/login\/?$/i.test(req.path);
    if(!field(email,254)||!field(password,256))return res.sendStatus(400);
    if(!login && (!validEmail(email)||!field(name)||password.length<6||Buffer.byteLength(password)>72||
      (/\/register\/?$/i.test(req.path)&&(!field(direccion,250)||!field(telefono,40)))))
      return res.status(400).json({message:'Revisá los datos de registro y la contraseña.'});
    next();
  });
  app.put('/api/users/:id',(req,res,next)=>field(req.body?.telefono,40)&&field(req.body?.direccion,250)?next():res.sendStatus(400));
  app.post('/api/cart/add',(req,res,next)=>item(req.body)?next():res.sendStatus(400));
  app.put('/api/orders/:id',(req,res,next)=>{
    const items=req.body?.items;
    if(!Array.isArray(items)||!items.length||items.length>200||!items.every(item))return res.sendStatus(400);
    next();
  });
  app.all(['/api/products','/api/products/:id'],(req,res,next)=>{
    if(!['POST','PUT'].includes(req.method))return next();
    const data=req.body||{};
    const rules={nombre:field,categoria:field,precio:n=>Number.isFinite(n)&&n>0,
      unidadesPorBulto:n=>Number.isSafeInteger(n)&&n>0,imagen:x=>field(x,2048)&&(/^(?:https:\/\/|(?:\/images\/)?[\w.-]+\.(?:jpe?g|png|webp)$)/i.test(x))};
    if(!Object.entries(data).every(([k,v])=>Object.hasOwn(rules,k)&&rules[k](v)))return res.sendStatus(400);
    next();
  });
}

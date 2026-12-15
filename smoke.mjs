import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import bcrypt from 'bcrypt';
process.env.DEMO_MEMORY='true';
process.env.CORS_ORIGIN='http://localhost:8081';
process.env.JWT_SECRET=randomBytes(42).toString('hex');
delete process.env.MONGODB_URI;
const {default:app}=await import('./src/app.js');
const {connectToDatabase}=await import('./src/data/connection.js');
const db=await connectToDatabase();
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const base='http://127.0.0.1:'+server.address().port;
process.env.RENDER_EXTERNAL_URL=base;
async function call(path,method='GET',token,body,status=200,origin='http://localhost:8081'){
 const res=await fetch(base+'/api/'+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 assert.equal(res.status,status,path);
 return res.json().catch(()=>null);
}
try {
 const products=await call('products?limit=100');
 assert.equal(products.length,12);
 for(const p of products)assert.match(await (await fetch(p.imagen)).text(),/^<svg/);
 assert.equal((await call('products?category=Quitaesmalte')).length,2);
 const email='admin@example.invalid',password=randomBytes(24).toString('hex');
 await db.collection('users').insertOne({name:'Test',email,password:await bcrypt.hash(password,10),role:'admin'});
 const admin=await call('users/login','POST',null,{email,password});
 assert(!('password' in admin.user));
 assert((await call('users','GET',admin.token)).every(u=>!('password' in u)));
 assert(!('password' in await call('users/'+admin.user._id,'GET',admin.token)));
 const a=await call('users/guest','POST'), b=await call('users/guest','POST');
 await call('users/register','POST',null,{},403);
 await call('products','POST',a.token,{},403);
 await call('users','GET',a.token,undefined,403);
 await call('users/'+b.user._id,'GET',a.token,undefined,403);
 await call('products','GET',null,undefined,403,'https://other.invalid');
 await call('cart','GET','invalid',undefined,401);
 const productId=products[0]._id;
 await call('cart/add','POST',a.token,{productId,bultos:2});
 assert.equal((await call('cart','GET',b.token)).total,0);
 const total=products[0].precio*12;
 assert.equal((await call('cart','GET',a.token)).total,total);
 const order=await call('cart/checkout','POST',a.token);
 assert.equal(order.total,total);
 assert.equal((await call('orders/'+order.orderId,'GET',a.token)).total,total);
 await call('orders/'+order.orderId,'GET',b.token,undefined,403);
 assert.equal((await call('cart','GET',a.token)).total,0);
 console.log('PASS catalog, 12 images, login, permissions, CORS, isolation, cart and checkout');
} finally {server.close()}

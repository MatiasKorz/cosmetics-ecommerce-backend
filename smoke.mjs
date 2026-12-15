// Integration only. Never allow an Atlas URI or an existing application database.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {ObjectId} from 'mongodb';
import bcrypt from 'bcrypt';
import {filterRecord} from './recover.mjs';
const name='ort_test_'+new ObjectId().toHexString();
Object.assign(process.env,{NODE_ENV:'test',MONGODB_URI:'mongodb://127.0.0.1:27017',MONGODB_DB_NAME:name,
  CORS_ORIGIN:'http://localhost:8081',JWT_SECRET:randomBytes(40).toString('hex')});
const {default:app}=await import('./src/app.js');
const {connectToDatabase,disconnect}=await import('./src/data/connection.js');
let db=await connectToDatabase();
assert.equal(db.databaseName,name);
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const base='http://127.0.0.1:'+server.address().port;
async function call(path,method='GET',token,body,status=200,origin='http://localhost:8081'){
 const res=await fetch(base+'/api/'+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 assert.equal(res.status,status,path);
 return res.json().catch(()=>null);
}
try{
 const password=randomBytes(24).toString('hex'),email='test@example.invalid';
 const account={name:'Test',email,password,telefono:'0000',direccion:'Test',role:'admin'};
 const {userId}=await call('users/register','POST',null,account,201);
 const user=await call('users/login','POST',null,{email,password});
 assert.equal(user.user.role,'user');
 assert(!('password' in user.user));
 await call('users/login','POST',null,{email:{},password},400);
 await call('users/guest','POST',null,{},404);
 await call('users','GET',user.token,undefined,403);
 await call('products','GET',null,undefined,403,'https://other.invalid');
 await call('cart','GET','invalid',undefined,401);
 const adminEmail='admin@example.invalid';
 await db.collection('users').insertOne({name:'Test',email:adminEmail,password:await bcrypt.hash(password,10),role:'admin'});
 const admin=await call('users/login','POST',null,{email:adminEmail,password});
 assert((await call('users','GET',admin.token)).every(u=>!('password' in u)));
 assert(!('password' in await call('users/'+userId,'GET',user.token)));
 // Fixture from the academic frontend test suite. Only inserted into this local test DB.
 const p={nombre:'Esmalte Rojo',categoria:'Esmalte',precio:2450,unidadesPorBulto:12,imagen:'rojo.png'};
 await call('products','POST',user.token,p,403);
 const {productId}=await call('products','POST',admin.token,p,201);
 await call('cart/add','POST',user.token,{productId,bultos:2});
 const total=p.precio*24;
 await disconnect();db=await connectToDatabase();
 assert.equal((await call('cart','GET',user.token)).total,total);
 const order=await call('cart/checkout','POST',user.token);
 assert.equal(order.total,total);
 await call('orders/'+order.orderId+'/status','PUT',user.token,{estado:'EN CAMINO'},403);
 await call('orders/'+order.orderId+'/status','PUT',admin.token,{estado:'EN CAMINO'});
 await disconnect();db=await connectToDatabase();
 assert.equal((await call('orders/'+order.orderId,'GET',user.token)).estado,'EN CAMINO');
 assert.equal((await call('cart','GET',user.token)).total,0);
 assert.equal((await call('products'))[0]._id,productId);
 assert.equal((await call('users/login','POST',null,{email,password})).user._id,userId);
 assert.equal((await fetch(base+'/images/Agowan.jpg')).status,200);
 const selected={users:[],products:[],carts:[],orders:[]};
 for(const k of ['users','products','carts','orders']){
   for(const row of await db.collection(k).find().toArray()){
     const verified=filterRecord(k,k==='products'?{...row,imagen:'Agowan.jpg'}:row,selected);
     assert(verified,k);
     selected[k].push(verified);
   }
 }
 assert(!filterRecord('users',{...selected.users[0],password:'plaintext'},selected));
 assert(!filterRecord('orders',selected.orders[0],{...selected,users:[]}));
 console.log('PASS MongoDB persistence, registration, JWT, role checks, CORS, images, cart, checkout and admin order status');
}finally{
 server.close();
 if(db.databaseName===name && name.startsWith('ort_test_'))await db.dropDatabase();
 await disconnect();
}

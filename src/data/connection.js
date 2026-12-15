import {MongoClient} from 'mongodb';
import {memoryStore} from './memory.js';
import {seed} from './demo.js';

let db;
export async function connectToDatabase(){
  if(db)return db;
  if(process.env.DEMO_MEMORY==='true'){
    if(process.env.MONGODB_URI) throw Error('Select only one database mode');
    db=memoryStore();
    await seed(db);
  } else {
    if(!process.env.MONGODB_URI || process.env.MONGODB_DB_NAME!=='cosmetics_portfolio_demo')
      throw Error('An isolated demo database is required');
    const client=new MongoClient(process.env.MONGODB_URI);
    await client.connect();
    db=client.db(process.env.MONGODB_DB_NAME);
    for(const name of ['users','orders','carts'])
      await db.collection(name).createIndex({expiresAt:1},{expireAfterSeconds:0});
    await db.collection('users').createIndex({email:1},{unique:true});
    if(process.env.SEED_DEMO==='true') await seed(db);
  }
  return db;
}
export function getDb(){
  if(!db)throw Error('Database unavailable');
  return db;
}

import {MongoClient} from 'mongodb';

let db, client;
export async function connectToDatabase(){
  if(db) return db;
  const {MONGODB_URI:uri,MONGODB_DB_NAME:name}=process.env;
  const test=process.env.NODE_ENV==='test' && /^ort_test_[a-f0-9]{24}$/.test(name) &&
    /^mongodb:\/\/127\.0\.0\.1:\d+$/.test(uri);
  if(!test && (name!=='ort_pnt2_academico' || !uri || !/^mongodb(\+srv)?:\/\//.test(uri)))
    throw Error('Falta la conexión a la copia académica');
  try{
    client=new MongoClient(uri,{serverSelectionTimeoutMS:10000,...(test?{}:{tls:true})});
    await client.connect();
    const target=client.db(name);
    if(!test && !await target.collection('recovery').findOne({_id:'reviewed-v1',ready:true}))
      throw Error('Falta la verificación de datos');
    await target.collection('users').createIndex({email:1},{unique:true});
    db=target;
    return db;
  }catch{
    await client?.close();
    throw Error('No se pudo abrir la copia académica verificada');
  }
}
export function getDb(){
  if(!db)throw Error('Database unavailable');
  return db;
}
export async function disconnect(){
  await client?.close();
  db=client=undefined;
}

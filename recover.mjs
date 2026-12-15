// Run locally. The Render service must never receive the source URI.
import {MongoClient,ObjectId} from 'mongodb';
import {createInterface} from 'node:readline/promises';
import {existsSync} from 'node:fs';

const sourceName='sample_mflix', targetName='ort_pnt2_academico';
const names=['products','users','carts','orders'];
const text=x=>typeof x==='string' && x.trim().length>0;
const id=x=>x instanceof ObjectId;
const pick=(doc,keys)=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(doc,k)).map(k=>[k,doc[k]]));
const numeric=x=>Number.isFinite(x)&&x>=0;
const positive=x=>Number.isSafeInteger(x)&&x>0;
function picture(x){
  if(!text(x))return false;
  if(/^https:\/\//i.test(x)){
    try{const u=new URL(x);return !u.username&&!u.password&&!u.search&&!u.hash}catch{return false}
  }
  const file=x.replace(/^\/images\//,'');
  return /^[\w.-]+\.(png|jpe?g|webp)$/i.test(file)&&existsSync(new URL('./src/images/'+file,import.meta.url));
}
export function filterRecord(k,d,selected){
  if(!id(d._id))return;
  if(k==='products'){
    if(!text(d.nombre)||!text(d.categoria)||!numeric(d.precio)||!positive(d.unidadesPorBulto)||!picture(d.imagen))return;
    return pick(d,'_id nombre categoria precio unidadesPorBulto imagen');
  }
  if(k==='users'){
    if(!['admin','user'].includes(d.role)||!text(d.name)||!text(d.email)||d.guest||
       !/^\$2[ab]\$\d\d\$[./A-Za-z0-9]{53}$/.test(d.password))return;
    if([d.telefono,d.direccion].some(x=>x!=null&&!['string','number'].includes(typeof x)))return;
    return pick(d,'_id name email role password telefono direccion');
  }
  const u=selected.users.find(x=>x._id.equals(d.userId));
  if(!u||!id(d.userId)||!Array.isArray(d.items)||!numeric(d.total))return;
  const items=[];
  for(const item of d.items){
    if(!id(item.productId)||!selected.products.some(p=>p._id.equals(item.productId))||
       !text(item.nombre)||!positive(item.bultos)||!positive(item.unidadesPorBulto)||!positive(item.unidadesTotales)||
       !numeric(item.precioUnidad)||!numeric(item.subtotal))return;
    items.push(pick(item,'productId nombre bultos unidadesPorBulto unidadesTotales precioUnidad subtotal'));
  }
  const out={_id:d._id,userId:d.userId,items,total:d.total};
  if(k==='orders'){
    if(!(d.fecha instanceof Date)||!['EN PREPARACION','EN CAMINO','FINALIZADO','CANCELADO'].includes(d.estado))return;
    Object.assign(out,{fecha:d.fecha,estado:d.estado,usuario:{nombre:u.name,email:u.email,telefono:u.telefono,direccion:u.direccion}});
  }
  return out;
}

async function recover(){
  const {SOURCE_MONGODB_URI:src,MONGODB_URI:dst}=process.env;
  const apply=process.argv.includes('--copy');
  if(!src||apply&&(!dst||dst===src||!process.stdin.isTTY))throw Error();
  const input=new MongoClient(src,{tls:true,serverSelectionTimeoutMS:10000});
  let output,rl;
  try{
    await input.connect();
    const source=input.db(sourceName);
    const selected={products:[],users:[],carts:[],orders:[]};
    if(apply){
      rl=createInterface({input:process.stdin,output:process.stdout});
      console.log('Revisión privada local. Aceptá solo registros del TP sin datos reales, imágenes autorizadas y cuentas de prueba con contraseñas exclusivas. Se omiten notas y se reconstruye el contacto de cada orden con el usuario aprobado.');
    }
    for(const k of names){
      let total=0,valid=0,after=0;
      for await(const d of source.collection(k).find().sort({_id:1})){
        total++;
        if(id(d._id)&&d._id.getTimestamp()>=new Date('2026-07-01T03:00:00Z'))after++;
        const row=filterRecord(k,d,selected);
        if(!row)continue;
        valid++;
        if(apply){
          const {password,...safe}=row;
          console.log(k,d._id.getTimestamp().toISOString().slice(0,10),JSON.stringify(safe));
          if((await rl.question('¿Registro académico apto para la copia? [s/N] ')).trim().toLowerCase()!=='s')continue;
        }
        selected[k].push(row);
      }
      console.log(k,{total,valid,afterJune:after,selected:apply?selected[k].length:undefined});
    }
    if(!apply)return;
    if(!selected.products.length||!selected.users.some(u=>u.role==='admin')||!selected.users.some(u=>u.role==='user'))
      return console.log('Sin cambios. Faltan productos o las cuentas de prueba de ambos roles.');
    if(await rl.question('Escribí COPIAR para crear la copia revisada en ort_pnt2_academico: ')!=='COPIAR')return;
    output=new MongoClient(dst,{tls:true,serverSelectionTimeoutMS:10000});
    await output.connect();
    const db=output.db(targetName);
    if((await db.listCollections({},{nameOnly:true}).toArray()).length) return console.log('Destino ocupado. Sin cambios.');
    const session=output.startSession();
    try{
      await session.withTransaction(async()=>{
        for(const k of names){
          if(selected[k].length)await db.collection(k).insertMany(selected[k],{session});
          if(await db.collection(k).countDocuments({},{session})!==selected[k].length)throw Error();
        }
        await db.collection('users').createIndex({email:1},{unique:true,session});
        await db.collection('recovery').insertOne({_id:'reviewed-v1',ready:true,date:new Date()},{session});
      },{readConcern:{level:'local'},writeConcern:{w:'majority'}});
    }finally{await session.endSession()}
    for(const k of names){
      const count=await db.collection(k).countDocuments();
      if(count!==selected[k].length)throw Error();
      console.log(k,count,'verificados');
    }
  }finally{rl?.close();await input.close();await output?.close()}
}
if(process.argv[1] && (await import('node:url')).pathToFileURL(process.argv[1]).href===import.meta.url)
  recover().catch(()=>{console.error('No se completó la recuperación. Revisá permisos, acceso de red, formato de los documentos y destino vacío.');process.exitCode=1});

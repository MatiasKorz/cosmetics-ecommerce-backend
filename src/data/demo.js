import {ObjectId} from 'mongodb';
import bcrypt from 'bcrypt';
import {randomBytes} from 'node:crypto';

const tones = ['Rosa té','Coral','Granada','Ciruela','Arena','Malva','Rubí','Pétalo','Cereza','Nude','Suave','Clásico'];
const colors = ['ce8794','ec715e','91183c','64385f','ce9b80','9b6988','b52644','f4bccc','821932','b27b69','9dbdc6','c7b4e1'];

// Original vectors. No commercial photos, names or customer records.
export function picture(req,res) {
  const i = Number(req.params.id);
  if (!Number.isInteger(i) || !tones[i]) return res.sendStatus(404);
  const wide = i >= 10;
  res.set('Cache-Control','public,max-age=86400').type('svg').send(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">
  <defs><linearGradient id="g"><stop stop-color="#000" stop-opacity=".25"/><stop offset=".2" stop-color="#fff" stop-opacity=".32"/><stop offset=".36" stop-color="#fff" stop-opacity="0"/><stop offset=".85" stop-color="#000" stop-opacity=".09"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>
  <rect width="480" height="480" fill="#faf4ef"/><circle cx="240" cy="230" r="186" fill="#${colors[i]}" opacity=".13"/>
  <ellipse cx="251" cy="400" rx="111" ry="13" opacity=".09"/>
  <rect x="186" y="59" width="108" height="165" rx="12" fill="#282328"/><rect x="186" y="59" width="108" height="165" rx="12" fill="url(#g)"/>
  <rect x="185" y="188" width="110" height="20" fill="#d6ae85"/>
  <rect id="b" x="139" y="${wide?120:208}" width="202" height="${wide?278:190}" rx="34" fill="#${colors[i]}" stroke="#fff" stroke-width="5"/>
  <rect x="139" y="${wide?120:208}" width="202" height="${wide?278:190}" rx="34" fill="url(#g)"/>
  <rect x="161" y="255" width="158" height="87" rx="3" fill="#fff9f3"/>
  <g text-anchor="middle" fill="#472d34"><text x="240" y="296" font-family="serif" font-size="29" letter-spacing="4">FRIDA</text><text x="240" y="321" font-family="sans-serif" font-size="14">${tones[i]}</text></g></svg>`);
}

export async function seed(db) {
  if (await db.collection('products').findOne({})) return;
  const products = tones.map((tone,i) => {
    const categoria = i < 10 ? 'Esmalte' : 'Quitaesmalte';
    return {_id:new ObjectId(), nombre:categoria+' '+tone,categoria,precio:1450+i*125,unidadesPorBulto:6,imagen:'/demo/images/'+i};
  });
  const users = await Promise.all(['Luna','Sol'].map(async name=>({
    _id:new ObjectId(),name,email:name.toLowerCase()+'@example.invalid',role:'user',
    password:await bcrypt.hash(randomBytes(32).toString('hex'),10),direccion:'Calle Demo 100',telefono:'0000000000'
  })));
  await db.collection('users').insertMany(users);
  await db.collection('orders').insertMany(users.map(({_id,name,email},i)=>{
    const p=products[i], total=p.precio*6;
    return {userId:_id,usuario:{nombre:name,email},fecha:new Date(),estado:i?'FINALIZADO':'EN PREPARACION',total,
      items:[{productId:p._id,nombre:p.nombre,bultos:1,unidadesPorBulto:6,unidadesTotales:6,precioUnidad:p.precio,subtotal:total}]};
  }));
  await db.collection('products').insertMany(products);
}

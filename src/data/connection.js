import { MongoClient } from 'mongodb';

let client, db;

// Never forward driver messages, URIs, credentials or duplicate field values.
function diagnostic(error, stage) {
  const code = error.code ?? error.cause?.code;
  if (code === 18 || /authentication failed|bad auth/i.test(error.message))
    return 'Autenticación rechazada. Revisá el usuario, la contraseña codificada y authSource en MONGODB_URI.';
  if (code === 13) return 'Permisos insuficientes durante ' + stage + '. Verificá readWrite sobre la base académica.';
  if (code === 11000) return 'Hay emails duplicados en users. No se pudo asegurar la unicidad.';
  if (code === 85 || code === 86) return 'El índice existente en users.email tiene otra configuración.';
  if (error.name === 'MongoParseError' || error.name === 'MongoInvalidArgumentError' || code === 'ERR_INVALID_URL')
    return 'Formato de MONGODB_URI inválido. Usá la URI de Drivers de Atlas.';
  if (['ENOTFOUND','ENODATA','EAI_AGAIN'].includes(code) || /querySrv|queryTxt/i.test(error.message))
    return 'No se pudo resolver el host de Atlas. Revisá el nombre del clúster y el DNS.';
  if (/certificate|SSL|TLS/i.test(error.message)) return 'Falló la conexión TLS. Revisá la URI y los certificados.';
  if (error.name === 'MongoServerSelectionError' || error.name === 'MongoNetworkError' ||
      ['ECONNREFUSED','ETIMEDOUT','EACCES'].includes(code))
    return 'No se pudo contactar al clúster. Revisá que esté activo y las IP de salida de Render en Atlas.';
  return 'Falló ' + stage + (Number.isSafeInteger(code) ? ' (código MongoDB ' + code + ')' : '') + '.';
}

export async function connectToDatabase() {
  if (db) return db;
  const uri = process.env.MONGODB_URI?.trim();
  const name = process.env.MONGODB_DB_NAME?.trim();
  if (!uri) throw new Error('MongoDB: falta MONGODB_URI.');
  if (!name) throw new Error('MongoDB: falta MONGODB_DB_NAME.');
  if (name === 'sample_mflix') throw new Error('MongoDB: usá la base independiente ort_pnt2_academico.');

  let stage = 'la conexión al clúster';
  try {
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000,
      ...(process.env.RENDER === 'true' ? { tls: true } : {}) });
    await client.connect();
    const target = client.db(name);
    stage = 'la creación del índice único de users.email';
    await target.collection('users').createIndex({ email: 1 }, { unique: true });
    db = target;
    console.log('MongoDB conectado. Índice de usuarios listo.');
    return db;
  } catch (error) {
    await client?.close().catch(() => {});
    client = undefined;
    throw new Error('MongoDB: ' + diagnostic(error, stage));
  }
}

export function getDb() {
  if (!db) throw new Error('Database unavailable');
  return db;
}

export async function disconnect() {
  await client?.close();
  db = client = undefined;
}

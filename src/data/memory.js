import {ObjectId} from 'mongodb';

// Disposable single-process store for the public guest demo. Atlas uses the native driver.
export function memoryStore() {
  const tables = new Map();
  const matches = (row,filter) => Object.entries(filter).every(([key,value]) => String(row[key]) === String(value));
  return {collection(name) {
    if (!tables.has(name)) tables.set(name,[]);
    const rows = tables.get(name);
    for(let i=rows.length-1;i>=0;i--) if(rows[i].expiresAt <= Date.now()) rows.splice(i,1);
    return {
      findOne(filter) {const row=rows.find(r=>matches(r,filter));return row ? {...row} : null},
      find(filter={}) {
        let result=rows.filter(r=>matches(r,filter));
        return {
          skip(n){result=result.slice(n);return this},
          limit(n){result=result.slice(0,n);return this},
          sort(){result.sort((a,b)=>b.fecha-a.fecha);return this},
          toArray(){return result}
        };
      },
      insertOne(row) {
        if(rows.length>=5000) throw Error('Demo llena');
        row._id ??= new ObjectId();
        rows.push(row);
        return {insertedId:row._id};
      },
      insertMany(list){for(const row of list)this.insertOne(row)},
      updateOne(filter,change){
        const row=rows.find(r=>matches(r,filter));
        if(!row)return {matchedCount:0,modifiedCount:0};
        if(change.$pull) row.items=row.items.filter(item=>!matches(item,change.$pull.items));
        Object.assign(row,change.$set);
        return {matchedCount:1,modifiedCount:1};
      }
    };
  }};
}

import { getDb } from "./connection.js";
import { ObjectId } from "mongodb";

// GET ALL
export async function findAllProducts({ page = 1, limit = 10, category } = {}) {
    const db = getDb();

    const skip = (page - 1) * limit;

    const filter = {};
    if (category){
        filter.categoria = category;
    } 


    const products = await db.collection("products")
        .find(filter,{projection:{nombre:1,categoria:1,precio:1,unidadesPorBulto:1,imagen:1}})
        .skip(skip)
        .limit(limit)
        .toArray();

    return products;
}

// GET BY ID
export async function findProductById(id) {
    const db = getDb();

    return await db.collection("products").findOne({
        _id: new ObjectId(id)
    },{projection:{nombre:1,categoria:1,precio:1,unidadesPorBulto:1,imagen:1}});
}

// INSERT
export async function insertProduct(product) {
    const db = getDb();

    const newProduct = {
        ...product
    };

    const result = await db.collection("products").insertOne(newProduct);

    return result;
}

// UPDATE (replace)
export async function replaceProduct(id, product) {
    const db = getDb();

    const existingProduct = await db.collection("products").findOne({
        _id: new ObjectId(id)
    });

    if (!existingProduct) {
        return null;
    }

    await db.collection("products").updateOne(
        { _id: new ObjectId(id) },
        { $set: product }
    );

    return await db.collection("products").findOne({
        _id: new ObjectId(id)
    });
}
// DELETE
export async function removeProduct(id) {
    const db = getDb();

    const result = await db.collection("products").deleteOne({
        _id: new ObjectId(id)
    });

    return result.deletedCount > 0;
}
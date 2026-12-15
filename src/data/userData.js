import { getDb, connectToDatabase } from "./connection.js";
import { ObjectId } from "mongodb";
import bcrypt from "bcrypt";

export async function findAllUsers({ page = 1, limit = 10 } = {}) {
    const db = getDb();
    const skip = (page - 1) * limit;
    const users = await db.collection("users")
        .find({}, {projection:{name:1,email:1,role:1,telefono:1,direccion:1,guest:1}})
        .skip(skip)
        .limit(limit)
        .toArray();
    return users;
}

export async function findUserById(id) {
    const db = getDb();
    const user = await db.collection("users").findOne({_id: new ObjectId(id)}, {projection:{name:1,email:1,role:1,telefono:1,direccion:1,guest:1}});
    return user;
}

export async function registerUser({name, email, password, telefono, direccion}){
    const db = getDb();
    const existingUser = await db.collection("users").findOne({email});
    if(existingUser) {
        throw new Error("El email ya esta registrado");        
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const role = "user";

const newUser = {
    name,
    email, 
    password: hashedPassword,
    role,
    telefono,
    direccion
};



    const result = await db.collection("users").insertOne(newUser);
    return result;
}

export async function findByCredentials(email, password){
    const db = getDb();
    const user = await db.collection("users").findOne({email},{projection:{email:1,name:1,role:1,password:1,direccion:1,telefono:1}});
    if(!user?.password){
        return null;
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if(!isMatch){
        return null;
    }
    return user;
}

export async function deleteUserFromDB(id) {
    const db = getDb();
    
    const result = await db.collection("users").deleteOne({ _id: new ObjectId(id) });
    
    return result.deletedCount > 0;
}

export async function registerAdmin({name, email, password}){
    const db = getDb();
    
    const existingUser = await db.collection("users").findOne({email});
    if(existingUser) {
        throw new Error("El email ya esta registrado");        
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const role = "admin";

    const newAdmin = {
        name,
        email, 
        password: hashedPassword,
        role
    };

    
    const result = await db.collection("users").insertOne(newAdmin);
    return result;
}

export async function updateUserById(id, data){
    const db = getDb();

    return await db.collection("users").updateOne(
        { _id: new ObjectId(id) },
        {
            $set: data
        }
    );
}
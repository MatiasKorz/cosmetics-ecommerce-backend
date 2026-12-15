import {findUserById} from '../data/userData.js';
import jwt from "jsonwebtoken";

export async function authMiddleware(req, res, next){
    const authHeader = req.headers["authorization"];
    if(!authHeader || !authHeader.startsWith("Bearer ")){
        return res.status(401).json({message: "Token no proporcionado"});        
    }
    const token = authHeader.split(" ")[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET,{algorithms:['HS256']});
        const current=await findUserById(decoded._id);
        if(!current || current.role!==decoded.role || current.expiresAt<=Date.now())return res.sendStatus(401);
        if(current.guest && req.method!=='GET' && !/^\/api\/cart$/i.test(req.baseUrl))return res.sendStatus(403);
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({message: "Token invalido o expirado"});
    }
}



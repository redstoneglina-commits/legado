import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export function parseWorkspaceCredentials(body:Record<string,unknown>):{alias:string;password:string} {
  const alias=typeof body.alias==='string'?body.alias.trim().toLowerCase():'';
  const password=typeof body.password==='string'?body.password:'';
  if(!/^[a-z0-9_-]{3,40}$/.test(alias)||password.length<10||password.length>128) throw Object.assign(new Error('Use um usuário fictício de 3 a 40 letras/números (sem e-mail) e uma senha de 10 a 128 caracteres.'),{httpStatus:422,code:'WORKSPACE_VALIDATION'});
  return {alias,password};
}
export async function hashPassword(password:string):Promise<string>{const salt=randomBytes(16).toString('hex'); const key=await derive(password,salt,64) as Buffer; return `${salt}:${key.toString('hex')}`;}
export async function verifyPassword(password:string,stored:string):Promise<boolean>{const [salt,key]=stored.split(':'); if(!salt||!key||!/^[a-f0-9]{128}$/.test(key))return false; const derived=await derive(password,salt,64) as Buffer; return timingSafeEqual(derived,Buffer.from(key,'hex'));}

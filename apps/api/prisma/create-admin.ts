import 'dotenv/config';
import { applyDatabaseProfile } from '../src/database-profile';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/security';
applyDatabaseProfile();
const db=new PrismaClient();async function run(){const email=process.env.ADMIN_EMAIL?.trim().toLowerCase();const password=process.env.ADMIN_PASSWORD;if(!email||!password||password.length<12||password.length>256)throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12–256 chars)');await db.staff.create({data:{email,name:'Administrator',role:'SUPER_ADMIN',active:true,passwordHash:hashPassword(password)}});console.log('Admin created');}run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());

import {Controller,Get,Post,Patch,Body,Param,Req,UseGuards,BadRequestException,ConflictException,NotFoundException} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
import {hashPassword,roles} from './security';
const select={id:true,email:true,name:true,role:true,active:true} as const;
@Controller('admin/staff') @UseGuards(StaffGuard) @RequireRoles('SUPER_ADMIN')
export class StaffController {
 constructor(private db:PrismaService){}
 @Get() list(){return this.db.staff.findMany({select,orderBy:{email:'asc'}});}
 @Post() async create(@Body() b:any,@Req() req:any){
  if(typeof b?.email!=='string'||b.email.length>254||!/^\S+@\S+\.\S+$/.test(b.email)||typeof b.name!=='string'||!b.name.trim()||b.name.length>120||!roles.some(r=>r===b.role)||typeof b.password!=='string'||b.password.length<12||b.password.length>256)throw new BadRequestException('Invalid staff');
  try{return await this.db.$transaction(async tx=>{const row=await tx.staff.create({data:{email:b.email.trim().toLowerCase(),name:b.name.trim(),role:b.role,active:true,passwordHash:hashPassword(b.password)},select});await tx.auditLog.create({data:{staffId:req.staff.id,action:'STAFF_CREATE:'+row.id}});return row;});}catch(e:any){if(e.code==='P2002')throw new ConflictException('Email exists');throw e;}
 }
 @Patch(':id') async update(@Param('id') id:string,@Body() b:any,@Req() req:any){
  if(id===req.staff.id)throw new BadRequestException('Cannot change own access');
  if(!roles.some(r=>r===b?.role)||typeof b.active!=='boolean')throw new BadRequestException('Invalid access');
  return this.db.$transaction(async tx => {
    const old = await tx.staff.findUnique({ where: { id }, select });
    if (!old) throw new NotFoundException();
    if (old.role === b.role && old.active === b.active) return old;
    const changed = await tx.staff.updateMany({
      where: { id, role: old.role, active: old.active },
      data: { role: b.role, active: b.active },
    });
    if (changed.count !== 1) throw new ConflictException('Staff access was changed. Reload and try again.');
    await tx.staffSession.updateMany({ where: { staffId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'STAFF_ACCESS:' + id } });
    return { ...old, role: b.role, active: b.active };
  });
 }
}

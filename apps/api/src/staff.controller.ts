import {Controller,Get,Post,Patch,Body,Param,Req,UseGuards,BadRequestException,ConflictException,NotFoundException,HttpException,HttpStatus} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {StaffGuard,RequireRoles} from './auth';
import {hashPasswordAsync,PasswordWorkBusy,roles} from './security';
const select={id:true,email:true,name:true,role:true,active:true} as const;

type StaffAccess = { role: string; active: boolean };
function isStaffAccess(value: unknown): value is StaffAccess {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;
  return roles.some(role => role === state.role) && typeof state.active === 'boolean';
}
const accessConflict = () => new ConflictException({
  code: 'STAFF_ACCESS_CHANGED',
  message: 'Quyền truy cập đã thay đổi. Tải lại trước khi lưu.',
});
@Controller('admin/staff') @UseGuards(StaffGuard) @RequireRoles('SUPER_ADMIN')
export class StaffController {
 constructor(private db:PrismaService){}
 @Get() list(){return this.db.staff.findMany({select,orderBy:{email:'asc'}});}
 @Post() async create(@Body() b:any,@Req() req:any){
  if(typeof b?.email!=='string'||b.email.length>254||!/^\S+@\S+\.\S+$/.test(b.email)||typeof b.name!=='string'||!b.name.trim()||b.name.length>120||!roles.some(r=>r===b.role)||typeof b.password!=='string'||b.password.length<12||b.password.length>256)throw new BadRequestException('Invalid staff');
  try{const passwordHash=await hashPasswordAsync(b.password);return await this.db.$transaction(async tx=>{const row=await tx.staff.create({data:{email:b.email.trim().toLowerCase(),name:b.name.trim(),role:b.role,active:true,passwordHash},select});await tx.auditLog.create({data:{staffId:req.staff.id,action:'STAFF_CREATE:'+row.id}});return row;});}catch(e:any){if(e instanceof PasswordWorkBusy)throw new HttpException({code:'RATE_LIMITED',message:'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.'},HttpStatus.TOO_MANY_REQUESTS);if(e.code==='P2002')throw new ConflictException('Email exists');throw e;}
 }
 @Get(':id') async detail(@Param('id') id: string) {
  const row = await this.db.staff.findUnique({ where: { id }, select });
  if (!row) throw new NotFoundException();
  return row;
 }

 @Patch(':id') async update(@Param('id') id: string, @Body() body: unknown, @Req() req: { staff: { id: string } }) {
  if (id === req.staff.id) throw new BadRequestException('Cannot change own access');
  if (!isStaffAccess(body)) throw new BadRequestException('Invalid access');
  const expected = (body as StaffAccess & { expected?: unknown }).expected;
  if (!isStaffAccess(expected)) {
    throw new BadRequestException({
      code: 'STAFF_ACCESS_EXPECTED_REQUIRED',
      message: 'Cần tải lại quyền truy cập trước khi lưu.',
    });
  }
  const { role, active } = body;
  return this.db.$transaction(async tx => {
    const old = await tx.staff.findUnique({ where: { id }, select });
    if (!old) throw new NotFoundException();
    if (old.role !== expected.role || old.active !== expected.active) throw accessConflict();
    if (old.role === role && old.active === active) return old;
    // Compare the reviewed state in the UPDATE itself, not only in the initial read.
    const changed = await tx.staff.updateMany({
      where: { id, role: expected.role, active: expected.active },
      data: { role, active },
    });
    if (changed.count !== 1) throw accessConflict();
    await tx.staffSession.updateMany({ where: { staffId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'STAFF_ACCESS:' + id } });
    return { ...old, role, active };
  });
 }
}

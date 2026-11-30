import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from './prisma.service';
@ApiTags('Catalog')
@Controller()
export class CatalogController {
 constructor(private readonly db: PrismaService) {}
 @Get('products') @ApiOperation({summary:'List active products'})
 list(){return this.db.product.findMany({where:{active:true},include:{inventory:true},orderBy:{id:'asc'}});}
 @Get('products/:id') @ApiOperation({summary:'Get active product'})
 async detail(@Param('id') id:string){const p=await this.db.product.findFirst({where:{id,active:true},include:{inventory:true}});if(!p)throw new NotFoundException('Product not found');return p;}
 @Get('categories') categories(){return this.db.category.findMany({orderBy:[{sortOrder:'asc'},{name:'asc'}]});}
}

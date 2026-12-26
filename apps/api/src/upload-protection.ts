// Apply after auth guards and before the multipart parser. Caps are process-local;
// ingress limits are still required across instances and for unauthenticated traffic.
import { CallHandler, ExecutionContext, HttpException, HttpStatus, Injectable, NestInterceptor, UnauthorizedException } from '@nestjs/common';
import { defer, finalize } from 'rxjs';
import { UploadBudget } from './upload-budget';

export const imageUploadOptions = (fileSize: number) => ({
  limits: { fileSize, files: 1, fields: 0, parts: 2, fieldNameSize: 32, headerPairs: 64 },
});
const budget = new UploadBudget();
@Injectable()
export class UploadConcurrencyInterceptor implements NestInterceptor {
  intercept(context:ExecutionContext,next:CallHandler) {
    const request=context.switchToHttp().getRequest();
    const actor=request.uploadActor ? 'customer:'+request.uploadActor : request.staff?.id ? 'staff:'+request.staff.id : null;
    if(!actor)throw new UnauthorizedException();
    // defer ensures synchronous parser failures and cancellation release the slot.
    return defer(()=>{
      const release=budget.acquire(actor);
      if(!release)throw new HttpException('Đang có nhiều ảnh được tải lên. Vui lòng thử lại.',HttpStatus.TOO_MANY_REQUESTS);
      return defer(()=>next.handle()).pipe(finalize(release));
    });
  }
}

<script setup lang="ts">
import DopAsyncButton from './DopAsyncButton.vue';
import DopTaskHeading from './DopTaskHeading.vue';
import DopTextField from './DopTextField.vue';
import { ShieldCheck } from '@lucide/vue';
import DopPasswordField from './DopPasswordField.vue';
import { onMounted, onBeforeUnmount, nextTick, ref } from 'vue';
import * as customer from '../../services/customer';
import { useFieldValidation } from '../../composables/useFieldValidation';
type Passkey={id:string;label:string;createdAt:string;lastUsedAt:string|null};
const enabled=ref(false),passkeyEnabled=ref(false),keys=ref<Passkey[]>([]),busy=ref(false),notice=ref(''),error=ref(''),loaded=ref(false);
const phase=ref<'idle'|'pending'|'waiting'|'checking'>('idle');
const action=ref<'add'|'remove'|null>(null),selected=ref<Passkey|null>(null),label=ref('Thiết bị của tôi'),password=ref('');
const passwordVisible=ref(false);
let disposed=false,cancelNative:(()=>void)|undefined;
const validation=useFieldValidation(['label','password'] as const,
 field=>field==='label'?(!label.value.trim()?'Nhập tên thiết bị.':''):(!password.value.trim()?'Nhập mật khẩu để xác nhận.':''),
 field=>document.getElementById('auth-method-'+field));
const errors=validation.errors;
const refreshing=ref(false);
async function refresh(){
 if(!passkeyEnabled.value||refreshing.value)return null;
 refreshing.value=true;
 try{const rows=await customer.request<Passkey[]>('/customer/auth-methods/passkeys');if(!disposed){keys.value=rows;loaded.value=true;if(error.value==='Chưa tải được danh sách Passkey. Thử lại.')error.value='';}return rows;}
 catch{if(!disposed)error.value='Chưa tải được danh sách Passkey. Thử lại.';return null;}
 finally{refreshing.value=false;}
}
onMounted(async()=>{
 if(!window.isSecureContext)return;
 try{
  const methods=await customer.request<{passkey:boolean;origin:string|null}>('/customer/auth-methods');
  if(disposed)return;
  passkeyEnabled.value=methods?.passkey===true&&methods.origin===window.location.origin&&!!window.PublicKeyCredential;
  enabled.value=passkeyEnabled.value;
  await refresh();
 }catch{/* disabled/unavailable leaves existing account UI intact */}
});
onBeforeUnmount(()=>{disposed=true;cancelNative?.();password.value='';});
function start(kind:'add'|'remove',key?:Passkey){if(busy.value||refreshing.value)return;action.value=kind;selected.value=key??null;label.value='Thiết bị của tôi';password.value='';passwordVisible.value=false;error.value='';notice.value='';validation.reset();}
function cancel(){action.value=null;selected.value=null;password.value='';passwordVisible.value=false;validation.reset();}
async function confirm(){
 if(busy.value||refreshing.value||!action.value||!(await validation.validateAll(action.value==='add'?['label','password']:['password'])))return;
 if(busy.value||refreshing.value||!action.value)return;
 const kind=action.value,revision=customer.sessionRevision();let affectedId:string|undefined;let sent=false;
 busy.value=true;phase.value='pending';error.value='';notice.value='';
 try{
  if(action.value==='add'){
   const {startRegistration,WebAuthnAbortService}=await import('@simplewebauthn/browser');
   cancelNative=()=>WebAuthnAbortService.cancelCeremony();
   const start=await customer.request<{requestId:string;options:Parameters<typeof startRegistration>[0]['optionsJSON']}>('/customer/auth-methods/passkeys/enroll/options','POST',{label:label.value,password:password.value});
   password.value='';
   if(disposed||customer.sessionRevision()!==revision)return;
   phase.value='waiting';
   const response=await startRegistration({optionsJSON:start.options});
   phase.value='pending';
   if(disposed||customer.sessionRevision()!==revision)throw Error('Phiên đăng nhập đã thay đổi');
   affectedId=response.id;sent=true;
   await customer.request('/customer/auth-methods/passkeys/enroll/verify','POST',{requestId:start.requestId,response});
   notice.value='Đã thêm Passkey.';
  }else if(action.value==='remove'){
   affectedId=selected.value?.id;sent=true;
   await customer.request('/customer/auth-methods/passkeys/revoke','POST',{id:selected.value?.id,password:password.value});
   notice.value='Đã gỡ Passkey. Các lần đăng nhập mới sẽ không dùng được khóa này.';
  }
  cancel();phase.value='checking';await refresh();
 }catch(e){
  if(disposed||customer.sessionRevision()!==revision)return;
  const failure=e as {status?:number;name?:string};
  if(failure.status===403){validation.setServerError('password','Mật khẩu chưa đúng.');}
  else if(failure.status===429)error.value='Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.';
  else if(failure.status===409)error.value='Passkey đã tồn tại hoặc tài khoản đã đủ 10 Passkey.';
  else if(failure.name==='NotAllowedError'||failure.name==='AbortError')error.value='Bạn đã đóng xác thực Passkey. Không có khóa mới được thêm.';
  else error.value='Chưa xác nhận được thay đổi. Kiểm tra danh sách trước khi thử lại.';
  password.value='';phase.value='checking';const rows=await refresh();
  if(sent&&affectedId&&rows&&failure.status!==403&&((kind==='add'&&rows.some(x=>x.id===affectedId))||(kind==='remove'&&!rows.some(x=>x.id===affectedId)))){
    error.value='';notice.value=kind==='add'?'Đã thêm Passkey.':'Đã gỡ Passkey. Các lần đăng nhập mới sẽ không dùng được khóa này.';cancel();
  }
 }finally{cancelNative=undefined;busy.value=false;phase.value='idle';if(errors.password)await validation.focus('password');}
}
const reservePasskeyLabels=['Chờ thiết bị…','Đang kiểm tra…','Đang xác thực…','Tạo Passkey','Xác nhận gỡ'];
const reserveReloadLabels=['Đang tải…','Tải lại'];
</script>
<template>
 <section v-if="enabled" class="customer26-form customer26-security" aria-labelledby="auth-method-title">
  <div class="customer26-section-heading">
   <div><DopTaskHeading id="auth-method-title" :icon="ShieldCheck" title="Bảo mật tài khoản"/>
   <p>Passkey đăng nhập bằng vân tay, khuôn mặt hoặc PIN thiết bị. Mật khẩu vẫn được giữ để khôi phục.</p></div>
   </div>
  <p v-if="passkeyEnabled && loaded && !keys.length">Chưa có Passkey.</p>
  <div v-for="key in keys" :key="key.id" class="customer26-address">
   <div><strong>{{key.label}}</strong><p>{{key.lastUsedAt?'Dùng lần cuối: '+new Date(key.lastUsedAt).toLocaleDateString('vi-VN'):'Chưa sử dụng'}}</p></div>
   <button type="button" class="purchase-btn purchase-btn-danger" :disabled="busy||refreshing||!!action" @click="start('remove',key)">Gỡ</button>
  </div>
  <button v-if="passkeyEnabled && !action" type="button" class="purchase-btn purchase-btn-outline" :disabled="busy||refreshing" @click="start('add')">Thêm Passkey</button>
  <form v-if="action" class="customer26-form customer26-security-editor" novalidate @submit.prevent="confirm">
   <p>{{action==='add'?'Xác nhận mật khẩu để thêm Passkey. Chọn vân tay, khuôn mặt, PIN hoặc điện thoại trong cửa sổ hệ thống.':'Gỡ '+selected?.label+'? Mật khẩu vẫn dùng được.'}}</p>
   <div class="customer26-fields">
   <DopTextField v-if="action==='add'" id="auth-method-label" label="Tên thiết bị" required v-model="label" :error="errors.label" :state="busy?'disabled':'idle'" :maxlength="80" @blur="validation.blur('label')" @change="validation.change('label')"/>
   <DopPasswordField id="auth-method-password" v-model="password" v-model:visible="passwordVisible" mode="current" :minimum="1"
    input-class="checkout-input" :error="errors.password" :disabled="busy" @blur="validation.blur('password')" @input="nextTick(()=>validation.change('password'))"/>
   </div>
   <div class="customer26-form-actions"><button type="button" class="purchase-btn purchase-btn-outline" :disabled="busy" @click="cancel">Hủy</button><DopAsyncButton type="submit" class="purchase-btn" :class="action==='remove'?'purchase-btn-danger':'purchase-btn-primary'" :variant="action==='remove'?'danger':'primary'" :reserve-labels="reservePasskeyLabels" :phase="phase" :disabled="busy||refreshing" icon="key" :label="phase==='waiting'?'Chờ thiết bị…':phase==='checking'?'Đang kiểm tra…':busy?'Đang xác thực…':action==='add'?'Tạo Passkey':'Xác nhận gỡ'"/></div>
  </form>
  <p v-if="error" class="customer26-error" role="alert">{{error}} <DopAsyncButton class="purchase-text-link" variant="ghost" icon="refresh" :disabled="busy" :reserve-labels="reserveReloadLabels" :phase="refreshing?'checking':'idle'" :label="refreshing?'Đang tải…':'Tải lại'" @click="refresh"/></p>
  <p v-if="notice" class="customer26-success" role="status">{{notice}}</p>
 </section>
</template>

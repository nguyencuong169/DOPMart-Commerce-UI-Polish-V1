<script setup lang="ts">
import * as customer from '../services/customer';
import { reloadRemoteCart, reloadRemoteWishlist } from '../runtime/storefront';
import { ref } from 'vue';
import { auth, signInDemo } from '../stores/auth';
import { actions } from '../runtime/storefront';
const isReg=ref(false), visible=ref(false), name=ref(auth.profile.name), contact=ref(auth.profile.phone), password=ref('');
async function submit(){ if(customer.remote){if(customer.busy.value)return;customer.busy.value=true;try{await customer.login(contact.value,password.value,isReg.value?name.value:undefined);const profile=await customer.request<{name:string;email:string;phone:string|null}>('/commerce/profile');Object.assign(auth.profile,{name:profile.name,email:profile.email,phone:profile.phone||''});auth.signedIn=true;await Promise.all([reloadRemoteCart(),reloadRemoteWishlist()]);password.value='';actions.switchView('account');}catch(e){actions.showToast(String(e));}finally{customer.busy.value=false;}return;} if(!contact.value.trim() || password.value.length<6 || (isReg.value&&!name.value.trim())) { actions.showToast('Vui lòng nhập thông tin và mật khẩu tối thiểu 6 ký tự'); return; } signInDemo(contact.value,isReg.value?name.value:undefined); password.value=''; actions.showToast('Đăng nhập mô phỏng thành công'); actions.switchView('account'); }
</script><template><section class="login-view active" id="login-view"><div class="container">
        <div class="login-grid">
          <div>
            <div><span class="slogan-ribbon-yellow">Small Money</span></div>
            <div><span class="slogan-ribbon-red">Big Happy!</span></div>
            <h2 style="font-size: 26px; font-weight: 800; margin-top: 22px; line-height: 1.3;">
              Chào mừng bạn đến với <span style="color: var(--primary);">DOP Mart</span>
            </h2>
            <p style="font-size: 14.5px; color: var(--text-muted); margin-top: 8px; max-width: 440px;">
              Đăng nhập để tích điểm thành viên, lưu địa chỉ giao nhanh 2 giờ và nhận mã ưu đãi độc quyền mỗi tuần.
            </p>
            <div class="login-perks-strip">
              <span>⚡ Giao nhanh 2 giờ</span>
              <span>🎁 Tích điểm đổi quà</span>
              <span>🎟 Freeship đơn 199K</span>
            </div>
          </div>

          <div class="login-card">
            <h2 style="font-size: 22px; font-weight: 800; margin-bottom: 4px;">{{ isReg ? 'Đăng ký thành viên' : 'Đăng nhập tài khoản' }}</h2>
            <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 18px;">
              {{ isReg ? 'Tạo tài khoản DOP Mart chỉ trong 30 giây' : 'Nhập số điện thoại hoặc email của bạn để tiếp tục' }}
            </p>

            <template v-if="isReg">
              <div class="login-input-wrap">
                <span class="login-input-icon">👤</span>
                <input id="auth-name" class="login-input" type="text" placeholder="Họ và tên của bạn" v-model="name" />
              </div>
            </template>

            <div class="login-input-wrap">
              <span class="login-input-icon">📱</span>
              <input id="auth-contact" class="login-input" type="text" placeholder="Email" v-model="contact" />
            </div>

            <div class="login-input-wrap">
              <span class="login-input-icon">🔒</span>
              <input id="auth-pass" class="login-input" :type="visible ? 'text' : 'password'" placeholder="Mật khẩu" v-model="password" required minlength="6" />
              <button type="button" class="login-eye-btn" @click="visible=!visible">{{ visible ? '🙈' : '👁' }}</button>
            </div>

            <button class="btn-pill-primary" style="width: 100%; margin-top: 8px; font-size: 15px;" @click="submit">
              {{ isReg ? 'Tạo tài khoản ngay →' : 'Đăng nhập →' }}
            </button>

            <div class="register-callout-box">
              <span>{{ isReg ? 'Đã có tài khoản DOP Mart?' : 'Chưa có tài khoản DOP Mart?' }}</span>
              <button type="button" class="acc-action-link" @click="isReg=!isReg">
                {{ isReg ? 'Đăng nhập ngay' : 'Đăng ký miễn phí' }}
              </button>
            </div>
          </div>
        </div>
<p v-if="!customer.remote" style="font-size:12px;color:var(--text-muted)">Chế độ demo — không xác thực máy chủ. Không sử dụng mật khẩu thật.</p></div></section></template>
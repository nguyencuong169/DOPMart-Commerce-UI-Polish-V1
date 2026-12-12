<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { CircleCheck } from 'lucide-vue-next'
import FloatField from '@/components/product/FloatField.vue'

interface NewsletterForm {
  firstName: string
  lastName: string
  email: string
  dob: string
  zip: string
}

const form = reactive<NewsletterForm>({
  firstName: 'Anton',
  lastName: '',
  email: '',
  dob: '',
  zip: '',
})

const errors = reactive<Partial<Record<keyof NewsletterForm, string>>>({})
const submitted = ref(false)

function submit(): void {
  errors.firstName = ''
  errors.lastName = ''
  errors.email = ''

  if (!form.firstName.trim()) errors.firstName = 'First name is required.'
  if (!form.lastName.trim()) errors.lastName = 'Last name is required.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }

  if (errors.firstName || errors.lastName || errors.email) return
  submitted.value = true
}

function reset(): void {
  form.firstName = ''
  form.lastName = ''
  form.email = ''
  form.dob = ''
  form.zip = ''
  submitted.value = false
}
</script>

<template>
  <div
    class="flex min-h-dvh w-full items-center justify-center bg-gradient-to-bl from-[#1E75E3] via-[#0D54B5] to-[#06367A] px-7 pb-10 pt-14 sm:px-10 lg:pt-20"
  >
    <div class="w-full max-w-[332px] sm:max-w-[368px]">
      <Transition name="fade" mode="out-in">
        <div v-if="submitted" key="done" class="py-10 text-center text-white">
          <CircleCheck class="mx-auto h-12 w-12 text-white" :stroke-width="1.5" />
          <h1 class="mt-4 font-display text-xl font-bold">You're on the list</h1>
          <p class="mt-2 font-sans text-xs leading-relaxed text-white/75">
            Welcome, {{ form.firstName }}. Updates will arrive at
            <span class="font-medium text-white">{{ form.email }}</span>.
          </p>
          <button type="button" class="pill-outline pill-sm mx-auto mt-7 flex w-[172px]" @click="reset">
            Sign Up Another
          </button>
        </div>

        <div v-else key="form">
          <h1 class="text-center font-display text-[18px] font-bold tracking-[-0.01em] text-white sm:text-[21px]">
            Newsletter
          </h1>

          <form class="mt-6 space-y-3" novalidate @submit.prevent="submit">
            <FloatField
              v-model="form.firstName"
              label="First Name"
              autocomplete="given-name"
              required
              :error="errors.firstName"
            />
            <FloatField
              v-model="form.lastName"
              label="Last Name"
              autocomplete="family-name"
              required
              :error="errors.lastName"
            />
            <FloatField
              v-model="form.email"
              label="Email Address"
              type="email"
              inputmode="email"
              autocomplete="email"
              required
              :error="errors.email"
            />
            <FloatField
              v-model="form.dob"
              label="Date of Birth"
            />
            <FloatField
              v-model="form.zip"
              label="ZIP Code"
              inputmode="numeric"
              autocomplete="postal-code"
            />

            <div class="pt-4 text-center">
              <button type="submit" class="pill-outline mx-auto flex h-[36px] w-[172px]">
                Sign Up Now
              </button>
            </div>

            <p class="pt-4 text-center font-sans text-[9.5px] font-normal leading-[1.55] text-white/50">
              This site is protected by reCAPTCHA and the Google<br />
              <RouterLink to="/legal/privacy" class="text-white/65 transition-colors hover:text-white">Privacy Policy</RouterLink>
              and
              <RouterLink to="/legal/terms" class="text-white/65 transition-colors hover:text-white">Terms of Service</RouterLink>
              apply.
            </p>
          </form>
        </div>
      </Transition>
    </div>
  </div>
</template>

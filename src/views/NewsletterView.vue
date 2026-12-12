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
    <div class="w-full max-w-[332px] sm:max-w-[408px]">
      <Transition name="fade" mode="out-in">
        <div v-if="submitted" key="done" role="status" class="py-10 text-center text-white">
          <CircleCheck class="mx-auto h-12 w-12 text-white" :stroke-width="1.5" />
          <h1 class="mt-4 font-display text-xl font-bold">Demo complete</h1>
          <p class="mt-2 font-sans text-xs leading-relaxed text-white/75">
            Thanks, {{ form.firstName }}. Your entries passed the demo form checks. No subscription was created.
          </p>
          <button type="button" class="pill-outline pill-sm mx-auto mt-7 flex w-[172px]" @click="reset">
            Sign Up Another
          </button>
        </div>

        <div v-else key="form">
          <h1 class="text-center font-display text-[18px] font-bold tracking-[-0.01em] text-white sm:text-[21px]">
            Newsletter
          </h1>

          <p class="mt-3 text-center text-sm text-white/90">Demo form. No subscription is created.</p>
          <form class="mt-5 space-y-3" novalidate @submit.prevent="submit">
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
              <button type="submit" class="pill-outline mx-auto flex !h-11 w-[172px] !text-xs">
                Try Sign Up
              </button>
            </div>

            <p class="pt-4 text-center font-sans text-xs font-normal leading-relaxed text-white/85">
              <RouterLink to="/legal/privacy" class="underline underline-offset-2 transition-colors hover:text-white">Privacy Policy</RouterLink>
              and
              <RouterLink to="/legal/terms" class="underline underline-offset-2 transition-colors hover:text-white">Terms of Use</RouterLink>
            </p>
          </form>
        </div>
      </Transition>
    </div>
  </div>
</template>

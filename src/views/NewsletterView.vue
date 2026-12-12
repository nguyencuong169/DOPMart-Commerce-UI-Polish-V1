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
  <div class="mx-auto flex min-h-dvh max-w-[1440px] items-center justify-center px-6 pb-14 pt-20 sm:px-10 lg:pt-28">
    <div class="w-full max-w-[420px]">
      <Transition name="fade" mode="out-in">
        <div v-if="submitted" key="done" class="py-10 text-center text-white">
          <CircleCheck class="mx-auto h-14 w-14 text-white" :stroke-width="1.5" />
          <h1 class="mt-5 font-display text-2xl font-semibold">You're on the list</h1>
          <p class="mt-2 text-xs leading-relaxed text-white/75 sm:text-sm">
            Welcome, {{ form.firstName }}. Updates will arrive at
            <span class="font-semibold text-white">{{ form.email }}</span>.
          </p>
          <button type="button" class="pill-outline mt-8 px-9 py-3" @click="reset">
            Sign Up Another
          </button>
        </div>

        <div v-else key="form">
          <header class="rise text-center text-white" style="--i: 0">
            <h1 class="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Newsletter</h1>
            <p class="mt-2 text-xs leading-relaxed text-white/75">
              Sign up for new flavor launches, capsule drops, and exclusive Pepsi experiences.
            </p>
          </header>

          <form class="rise mt-7 space-y-3" style="--i: 1" novalidate @submit.prevent="submit">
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

            <div class="pt-4">
              <button type="submit" class="pill-outline w-full py-3.5">
                Sign Up Now
              </button>
            </div>

            <p class="pt-2 text-center text-[10px] leading-relaxed text-white/55">
              This concept form is protected by reCAPTCHA and the Pepsi
              <RouterLink to="/legal/privacy" class="underline hover:text-white">Privacy Policy</RouterLink>
              and
              <RouterLink to="/legal/terms" class="underline hover:text-white">Terms of Service</RouterLink>
              apply.
            </p>
          </form>
        </div>
      </Transition>
    </div>
  </div>
</template>

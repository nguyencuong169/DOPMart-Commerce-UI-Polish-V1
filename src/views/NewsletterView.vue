<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Check, CircleCheck, Send } from 'lucide-vue-next'
import PepsiGlobe from '@/assets/brand/PepsiGlobe.vue'

interface NewsletterForm {
  firstName: string
  lastName: string
  email: string
  dob: string
  zip: string
  consent: boolean
}

const form = reactive<NewsletterForm>({
  firstName: '',
  lastName: '',
  email: '',
  dob: '',
  zip: '',
  consent: true,
})

const submitted = ref(false)
const error = ref('')

function submit(): void {
  error.value = ''
  if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) {
    error.value = 'Please fill in your name and a valid email address.'
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    error.value = 'Enter a valid email address to continue.'
    return
  }
  if (!form.consent) {
    error.value = 'Please confirm you would like to receive Pepsi updates.'
    return
  }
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
  <div class="mx-auto flex min-h-dvh max-w-[1440px] items-center justify-center px-5 pb-16 pt-20 sm:px-8 lg:px-24 lg:pt-24 xl:px-28">
    <div class="grid w-full max-w-4xl overflow-hidden rounded-[28px] bg-[#00336E] shadow-2xl ring-1 ring-white/15 md:grid-cols-[0.85fr_1.15fr]">
      <!-- Left editorial band -->
      <div class="relative flex flex-col justify-between overflow-hidden bg-[#002857] p-8 text-white sm:p-10">
        <div>
          <PepsiGlobe ring class="h-12 w-12" />
          <p class="eyebrow mt-6 text-white/60">Insider Club</p>
          <h1 class="text-display mt-2 text-3xl sm:text-4xl">Get the Latest From Pepsi</h1>
          <p class="mt-4 text-sm leading-relaxed text-white/75">
            First access to limited flavor drops, capsule merch releases, live music tickets, and exclusive promos.
          </p>
        </div>

        <ul class="mt-8 space-y-2.5 text-xs text-white/70">
          <li class="flex items-center gap-2.5"><Check class="h-4 w-4 text-[#E32934]" /> Early merch capsule access</li>
          <li class="flex items-center gap-2.5"><Check class="h-4 w-4 text-[#E32934]" /> Limited edition flavor alerts</li>
          <li class="flex items-center gap-2.5"><Check class="h-4 w-4 text-[#E32934]" /> Zero spam — unsubscribe anytime</li>
        </ul>
      </div>

      <!-- Right form card -->
      <div class="p-8 sm:p-10">
        <Transition name="fade" mode="out-in">
          <div v-if="submitted" key="done" class="flex h-full flex-col items-center justify-center py-8 text-center">
            <CircleCheck class="h-14 w-14 text-emerald-400" :stroke-width="1.6" />
            <h2 class="mt-5 font-display text-2xl font-extrabold text-white">You're on the list!</h2>
            <p class="mt-2 max-w-[30ch] text-sm text-white/70">
              Welcome, {{ form.firstName }}. Watch <span class="font-semibold text-white">{{ form.email }}</span> for upcoming drops.
            </p>
            <button type="button" class="pill-outline mt-8" @click="reset">Sign up another email</button>
          </div>

          <form v-else key="form" class="space-y-4" novalidate @submit.prevent="submit">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="eyebrow mb-1.5 block text-white/65">First Name</span>
                <input
                  v-model="form.firstName"
                  type="text"
                  required
                  autocomplete="given-name"
                  placeholder="Alex"
                  class="w-full rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/15 transition focus:outline-none focus:ring-2 focus:ring-white"
                />
              </label>

              <label class="block">
                <span class="eyebrow mb-1.5 block text-white/65">Last Name</span>
                <input
                  v-model="form.lastName"
                  type="text"
                  required
                  autocomplete="family-name"
                  placeholder="Rivera"
                  class="w-full rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/15 transition focus:outline-none focus:ring-2 focus:ring-white"
                />
              </label>
            </div>

            <label class="block">
              <span class="eyebrow mb-1.5 block text-white/65">Email Address</span>
              <input
                v-model="form.email"
                type="email"
                required
                autocomplete="email"
                placeholder="alex@example.com"
                class="w-full rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/15 transition focus:outline-none focus:ring-2 focus:ring-white"
              />
            </label>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="eyebrow mb-1.5 block text-white/65">Date of Birth</span>
                <input
                  v-model="form.dob"
                  type="date"
                  class="w-full rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white ring-1 ring-white/15 transition focus:outline-none focus:ring-2 focus:ring-white"
                />
              </label>

              <label class="block">
                <span class="eyebrow mb-1.5 block text-white/65">ZIP Code</span>
                <input
                  v-model="form.zip"
                  type="text"
                  inputmode="numeric"
                  autocomplete="postal-code"
                  maxlength="10"
                  placeholder="10577"
                  class="w-full rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/15 transition focus:outline-none focus:ring-2 focus:ring-white"
                />
              </label>
            </div>

            <label class="flex cursor-pointer items-start gap-3 pt-1 text-xs leading-relaxed text-white/70">
              <input
                v-model="form.consent"
                type="checkbox"
                class="mt-0.5 h-4 w-4 rounded border-white/30 bg-[#00224A] accent-[#E32934]"
              />
              <span>Yes, send me updates on new flavors, limited-edition drops, and Pepsi brand news.</span>
            </label>

            <p v-if="error" role="alert" class="rounded-xl bg-[#E32934]/20 px-4 py-2.5 text-xs font-medium text-red-100 ring-1 ring-[#E32934]/50">
              {{ error }}
            </p>

            <button type="submit" class="pill-solid mt-2 w-full py-3.5">
              <Send class="h-3.5 w-3.5" />
              Sign Up Now
            </button>
          </form>
        </Transition>
      </div>
    </div>
  </div>
</template>

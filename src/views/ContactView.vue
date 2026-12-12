<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Mail, MapPin, Phone, CircleCheck } from 'lucide-vue-next'
import FloatField from '@/components/product/FloatField.vue'

const TOPICS = ['Product Feedback', 'Merch Order', 'Partnerships', 'Press & Media'] as const

const form = reactive({
  topic: TOPICS[0] as (typeof TOPICS)[number],
  name: '',
  email: '',
  message: '',
})
const sent = ref(false)
const errors = reactive({ name: '', email: '', message: '' })

function submit(): void {
  errors.name = form.name.trim() ? '' : 'Enter your name.'
  errors.email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ? '' : 'Enter a valid email address.'
  errors.message = form.message.trim() ? '' : 'Enter your message.'

  if (!errors.name && !errors.email && !errors.message) sent.value = true
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-[1440px] items-center px-6 pb-16 pt-20 sm:px-10 lg:px-[11.5%] lg:pt-28">
    <div class="grid w-full gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
      <div class="rise" style="--i: 0">
        <p class="eyebrow text-white/55">Consumer Relations</p>
        <h1 class="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl">
          Contact Us
        </h1>
        <p class="mt-4 max-w-[42ch] text-xs leading-relaxed text-white/75 sm:text-sm">
          Questions about nutrition, regional flavor availability, or a merch order from the Pepsi Shop? Send our team a note.
        </p>

        <dl class="mt-9 space-y-5 text-xs sm:text-sm">
          <div class="flex items-start gap-4">
            <span class="grid h-10 w-10 shrink-0 place-items-center bg-white/[0.12]">
              <MapPin class="h-4 w-4" />
            </span>
            <div>
              <dt class="eyebrow text-white/55">Headquarters</dt>
              <dd class="mt-1 text-white/85">700 Anderson Hill Road, Purchase, NY 10577</dd>
            </div>
          </div>
          <div class="flex items-start gap-4">
            <span class="grid h-10 w-10 shrink-0 place-items-center bg-white/[0.12]">
              <Phone class="h-4 w-4" />
            </span>
            <div>
              <dt class="eyebrow text-white/55">Consumer Support</dt>
              <dd class="tabular mt-1 text-white/85">1-800-433-2652 · Mon–Fri, 9am–5pm EST</dd>
            </div>
          </div>
          <div class="flex items-start gap-4">
            <span class="grid h-10 w-10 shrink-0 place-items-center bg-white/[0.12]">
              <Mail class="h-4 w-4" />
            </span>
            <div>
              <dt class="eyebrow text-white/55">Concept Showcase</dt>
              <dd class="mt-1 text-white/85">hello@pepsi-concept.example</dd>
            </div>
          </div>
        </dl>
      </div>

      <div class="rise" style="--i: 1">
        <Transition name="fade" mode="out-in">
          <div v-if="sent" key="sent" role="status" class="bg-white/[0.08] px-8 py-12 text-center text-white">
            <CircleCheck class="mx-auto h-14 w-14 text-white" :stroke-width="1.5" />
            <h2 class="mt-5 font-display text-2xl font-semibold">Demo complete</h2>
            <p class="mt-2 text-xs leading-relaxed text-white/75 sm:text-sm">
              Thanks, {{ form.name }}. Your note passed the demo form checks. No message was sent.
            </p>
            <button
              type="button"
              class="pill-outline mt-8 px-8 py-3"
              @click="sent = false; form.message = ''"
            >
              Send Another Note
            </button>
          </div>

          <form v-else key="form" class="space-y-3.5" novalidate @submit.prevent="submit">
            <p class="text-sm text-white/90">Demo form. Messages are not sent to Pepsi.</p>
            <div>
              <span class="eyebrow mb-2.5 block text-white/60">Topic</span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="t in TOPICS"
                  :key="t"
                  type="button"
                  class="px-3.5 py-2 font-display text-[11px] font-semibold uppercase tracking-[0.12em] transition"
                  :class="
                    form.topic === t
                      ? 'bg-white text-[#004B93]'
                      : 'bg-white/[0.12] text-white/75 hover:bg-white/[0.2] hover:text-white'
                  "
                  @click="form.topic = t"
                >
                  {{ t }}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FloatField v-model="form.name" label="Your Name" autocomplete="name" required :error="errors.name" />
              <FloatField v-model="form.email" label="Email Address" type="email" autocomplete="email" required :error="errors.email" />
            </div>

            <div class="relative bg-white/[0.14] transition-colors focus-within:bg-white/[0.2]">
              <textarea
                v-model="form.message"
                rows="4"
                placeholder="Your Message" aria-label="Your Message" required :aria-invalid="!!errors.message" :aria-describedby="errors.message ? 'contact-message-error' : undefined"
                class="w-full resize-none bg-transparent px-4 py-3.5 text-sm text-white placeholder-white/60 outline-none"
              />
            </div>

            <p v-if="errors.message" id="contact-message-error" role="alert" class="text-xs font-medium text-white">{{ errors.message }}</p>

            <div class="pt-2">
              <button type="submit" class="pill-outline w-full py-3.5 sm:w-auto sm:px-10">
                Send Message
              </button>
            </div>
          </form>
        </Transition>
      </div>
    </div>
  </div>
</template>

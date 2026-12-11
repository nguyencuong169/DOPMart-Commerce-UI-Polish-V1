<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Mail, MapPin, Phone, CircleCheck, Send } from 'lucide-vue-next'

const TOPICS = ['Product Feedback', 'Merch Order', 'Partnerships', 'Press & Media'] as const

const form = reactive({
  topic: TOPICS[0] as (typeof TOPICS)[number],
  name: '',
  email: '',
  message: '',
})
const sent = ref(false)
const error = ref('')

function submit(): void {
  error.value = ''
  if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
    error.value = 'Please include your name, email, and message.'
    return
  }
  sent.value = true
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-[1440px] items-center px-5 pb-16 pt-20 sm:px-8 lg:px-24 lg:pt-28 xl:px-28">
    <div class="grid w-full gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
      <div>
        <p class="eyebrow text-white/60">Consumer Relations</p>
        <h1 class="text-display mt-2 text-4xl text-white sm:text-5xl">Contact Us</h1>
        <p class="mt-4 max-w-[42ch] text-sm leading-relaxed text-white/75">
          Questions about nutrition, local flavor availability, or a merch order from the Pepsi Shop? Drop our team a note.
        </p>

        <dl class="mt-10 space-y-5 text-sm">
          <div class="flex items-start gap-4">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">
              <MapPin class="h-4 w-4" />
            </span>
            <div>
              <dt class="eyebrow text-white/55">Headquarters</dt>
              <dd class="mt-1 text-white/85">700 Anderson Hill Road, Purchase, NY 10577</dd>
            </div>
          </div>
          <div class="flex items-start gap-4">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">
              <Phone class="h-4 w-4" />
            </span>
            <div>
              <dt class="eyebrow text-white/55">Consumer Support</dt>
              <dd class="tabular mt-1 text-white/85">1-800-433-2652 · Mon–Fri, 9am–5pm EST</dd>
            </div>
          </div>
          <div class="flex items-start gap-4">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">
              <Mail class="h-4 w-4" />
            </span>
            <div>
              <dt class="eyebrow text-white/55">Concept Showcase</dt>
              <dd class="mt-1 text-white/85">hello@pepsi-concept.example</dd>
            </div>
          </div>
        </dl>
      </div>

      <div class="rounded-[28px] bg-[#00336E] p-7 shadow-2xl ring-1 ring-white/15 sm:p-9">
        <Transition name="fade" mode="out-in">
          <div v-if="sent" key="sent" class="flex flex-col items-center py-12 text-center">
            <CircleCheck class="h-14 w-14 text-emerald-400" :stroke-width="1.6" />
            <h2 class="mt-5 font-display text-2xl font-extrabold text-white">Message received</h2>
            <p class="mt-2 max-w-[34ch] text-sm text-white/70">
              Thanks, {{ form.name }}. Your {{ form.topic.toLowerCase() }} note was logged in this interactive demo.
            </p>
            <button
              type="button"
              class="pill-outline mt-8"
              @click="sent = false; form.message = ''"
            >
              Send another note
            </button>
          </div>

          <form v-else key="form" class="space-y-5" novalidate @submit.prevent="submit">
            <div>
              <span class="eyebrow mb-2.5 block text-white/65">Topic</span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="t in TOPICS"
                  :key="t"
                  type="button"
                  class="rounded-full px-4 py-2 text-xs font-semibold ring-1 transition"
                  :class="form.topic === t ? 'bg-white text-[#00336E] ring-white' : 'text-white/75 ring-white/20 hover:ring-white/60'"
                  @click="form.topic = t"
                >
                  {{ t }}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="eyebrow mb-1.5 block text-white/65">Your Name</span>
                <input
                  v-model="form.name"
                  type="text"
                  placeholder="Jordan Lee"
                  class="w-full rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/15 focus:outline-none focus:ring-2 focus:ring-white"
                />
              </label>
              <label class="block">
                <span class="eyebrow mb-1.5 block text-white/65">Email</span>
                <input
                  v-model="form.email"
                  type="email"
                  placeholder="jordan@example.com"
                  class="w-full rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/15 focus:outline-none focus:ring-2 focus:ring-white"
                />
              </label>
            </div>

            <label class="block">
              <span class="eyebrow mb-1.5 block text-white/65">Message</span>
              <textarea
                v-model="form.message"
                rows="4"
                placeholder="Tell us what's on your mind..."
                class="w-full resize-none rounded-xl bg-[#00224A] px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/15 focus:outline-none focus:ring-2 focus:ring-white"
              />
            </label>

            <p v-if="error" role="alert" class="rounded-xl bg-[#E32934]/20 px-4 py-2.5 text-xs font-medium text-red-100 ring-1 ring-[#E32934]/50">
              {{ error }}
            </p>

            <button type="submit" class="pill-solid w-full py-3.5">
              <Send class="h-3.5 w-3.5" />
              Send Message
            </button>
          </form>
        </Transition>
      </div>
    </div>
  </div>
</template>

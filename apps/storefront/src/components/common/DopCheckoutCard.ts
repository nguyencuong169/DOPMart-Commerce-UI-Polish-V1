import { defineComponent, h } from 'vue';

// A mobile disclosure owns its heading and content within one surface.
// Other designs retain the original DOM and desktop V1 uses display:contents.
export default defineComponent({
  name: 'DopCheckoutCard',
  inheritAttrs: false,
  props: { enabled: Boolean },
  setup(props, { slots, attrs }) {
    return () => props.enabled
      ? h('div', { ...attrs, class: ['dop-checkout-card', attrs.class] }, slots.default?.())
      : slots.default?.();
  },
});

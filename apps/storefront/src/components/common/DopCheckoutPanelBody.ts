import { defineComponent, h } from 'vue';

// In other storefront designs render the original DOM, not an extra wrapper.
export default defineComponent({
  name: 'DopCheckoutPanelBody',
  inheritAttrs: false,
  props: { enabled: Boolean, expanded: Boolean, id: { type: String, required: true } },
  setup(props, { slots, attrs }) {
    return () => props.enabled
      ? h('div', { ...attrs, id: props.id, class: ['dop-checkout-panel-body', attrs.class], 'data-expanded': props.expanded }, slots.default?.())
      : slots.default?.();
  },
});

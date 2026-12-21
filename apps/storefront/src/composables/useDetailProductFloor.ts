import { computed, shallowRef, watch, type Ref } from 'vue';
import { detailProductFloor } from '../utils/productFloor';
import { resolveProductImageUrl } from '../utils/productArtwork';

export function useDetailProductFloor(stage: Ref<HTMLElement | null>, imagePath: Ref<string | null | undefined>) {
  const source = computed(() => resolveProductImageUrl(imagePath.value));
  const floor = shallowRef<ReturnType<typeof detailProductFloor>>();
  watch([stage, source], ([container, url], _prev, cleanup) => {
    floor.value = undefined;
    const image = container?.querySelector<HTMLImageElement>(':scope > img');
    if (!container || !image || !url) return;
    function clear() { floor.value = undefined; }
    function measure() {
      if (!image || !image.complete || !image.naturalWidth ||
          image.offsetParent !== container || image.getAttribute('src') !== url || image.currentSrc !== image.src) return;
      // Offset layout is the resting position. Animated bounds would make the floor move
      // along with the bob, and its existing fade/scale already accounts for lift.
      floor.value = detailProductFloor(url, {
        left: image.offsetLeft, top: image.offsetTop,
        width: image.offsetWidth, height: image.offsetHeight,
        naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight,
      });
    }
    image.addEventListener('load', measure);
    image.addEventListener('error', clear);
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    resize?.observe(container);
    resize?.observe(image);
    measure();
    cleanup(() => {
      resize?.disconnect();
      image.removeEventListener('load', measure);
      image.removeEventListener('error', clear);
    });
  }, { flush: 'post', immediate: true });
  return floor;
}

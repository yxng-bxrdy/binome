<script lang="ts">
  // "Binôme" printed twice, pink and blue, slightly out of register.
  let { size = 'm' }: { size?: 's' | 'm' | 'xl' } = $props();
</script>

<span class="mark {size}" aria-label="Binôme">
  <span class="pink" aria-hidden="true">Binôme</span>
  <span class="blue" aria-hidden="true">Binôme</span>
</span>

<style>
  .mark {
    position: relative;
    display: inline-grid;
    font-family: var(--font-display);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 0.9;
    font-variation-settings: 'wdth' 92;
  }
  .mark > span {
    grid-area: 1 / 1;
    mix-blend-mode: var(--blend);
  }
  .pink { color: var(--pink); transform: translate(-0.045em, 0.035em); }
  .blue { color: var(--blue); transform: translate(0.03em, -0.02em); }
  .s { font-size: 1.5rem; }
  .m { font-size: 2.4rem; }
  .xl { font-size: clamp(4.5rem, 24vw, 9rem); }
</style>

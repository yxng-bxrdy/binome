<script lang="ts">
  // A person's initial in a small gradient disc: pink for Raphaël, blue for Noan.
  import { store } from '../lib/store.svelte.ts';
  let { slug, size = 32 }: { slug: string | null | undefined; size?: number } = $props();
  const name = $derived(slug === 'claude' ? 'Claude' : slug ? store.name(slug) : '');
</script>

<span class="av {slug}" style="--s: {size}px" aria-hidden="true">{name.charAt(0)}</span>

<style>
  .av {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: var(--s);
    height: var(--s);
    border-radius: 50%;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: calc(var(--s) * 0.46);
    color: #fff;
    background: linear-gradient(145deg, #8a8fa3, #4a4f6a);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.25), 0 2px 6px -2px rgb(0 0 0 / 0.35);
  }
  .raphael {
    background: linear-gradient(145deg, #ff7bbd, #e8338a);
  }
  .noan {
    background: linear-gradient(145deg, #5aa6ff, #1f62d0);
  }
  .claude {
    background: linear-gradient(145deg, #4a4f6a, #1f2440);
  }
</style>

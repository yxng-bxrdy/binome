<script lang="ts">
  // A placement's rating: phone signal bars (1 to 5) in the rating's color,
  // red for très mauvais through green for très bon.
  import { LEVEL_WORDS } from '../lib/engine.ts';
  import type { Level } from '../lib/types.ts';

  let { level, word = true, size = 'm' }: { level: Level; word?: boolean; size?: 's' | 'm' | 'l' } = $props();
</script>

<span class="signal {size}" class:pill={word} style="--c: var(--l{level})" aria-label="Placement : {LEVEL_WORDS[level].toLowerCase()}">
  <span class="bars" aria-hidden="true">
    {#each [1, 2, 3, 4, 5] as i}
      <i class:on={i <= level} style="height: {30 + i * 14}%; --d: {i * 45}ms"></i>
    {/each}
  </span>
  {#if word}<span class="word">{LEVEL_WORDS[level]}</span>{/if}
</span>

<style>
  .signal {
    display: inline-flex;
    align-items: center;
    gap: 0.45em;
    white-space: nowrap;
  }
  .pill {
    padding: 0.2em 0.65em 0.2em 0.5em;
    border-radius: 999px;
    background: color-mix(in srgb, var(--c) 16%, transparent);
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 55%, transparent);
  }
  .bars {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 0.95em;
  }
  .s .bars { height: 0.8em; gap: 1.5px; }
  .l .bars { height: 1.3em; gap: 3px; }
  i {
    display: block;
    width: 3.5px;
    border-radius: 1px;
    background: color-mix(in srgb, currentColor 22%, transparent);
  }
  .s i { width: 3px; }
  .l i { width: 5px; border-radius: 1.5px; }
  i.on {
    background: var(--c);
    transform-origin: bottom;
    animation: rise 0.4s var(--ease) var(--d) both;
  }
  @keyframes rise {
    from { transform: scaleY(0.15); opacity: 0.3; }
  }
  .word {
    font-size: 0.875em;
    font-weight: 700;
    color: var(--ink);
  }
  .l .word { font-size: 1em; }
</style>

<script lang="ts">
  // A placement's rating drawn as phone signal bars: 1 bar = très mauvais, 5 = très bon.
  import { LEVEL_WORDS } from '../lib/engine.ts';
  import type { Level } from '../lib/types.ts';

  let { level, word = true, size = 'm' }: { level: Level; word?: boolean; size?: 's' | 'm' | 'l' } = $props();
</script>

<span class="signal {size}" class:weak={level <= 2} aria-label="Placement : {LEVEL_WORDS[level].toLowerCase()}">
  <span class="bars" aria-hidden="true">
    {#each [1, 2, 3, 4, 5] as i}
      <i class:on={i <= level} style="height: {30 + i * 14}%"></i>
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
    color: var(--ink);
  }
  .bars {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 0.95em;
  }
  .s .bars { height: 0.8em; gap: 1.5px; }
  .l .bars { height: 1.4em; gap: 3px; }
  i {
    display: block;
    width: 3.5px;
    border-radius: 1px;
    background: var(--rule);
  }
  .s i { width: 3px; }
  .l i { width: 5.5px; border-radius: 1.5px; }
  i.on { background: currentColor; }
  .weak { color: var(--bad); }
  .word {
    font-size: 0.875em;
    font-weight: 600;
  }
  .l .word { font-size: 1em; }
</style>

<script lang="ts">
  // iOS-style segmented control: the white thumb slides to the chosen option.
  let {
    options,
    value = $bindable(),
    label,
  }: { options: { value: string; label: string; badge?: number }[]; value: string; label: string } = $props();
  const index = $derived(Math.max(0, options.findIndex((o) => o.value === value)));
</script>

<div class="seg" role="tablist" aria-label={label} style="--n: {options.length}; --i: {index}">
  <span class="thumb" aria-hidden="true"></span>
  {#each options as o (o.value)}
    <button role="tab" aria-selected={value === o.value} onclick={() => (value = o.value)}>
      {o.label}{#if o.badge}<i class="b">{o.badge}</i>{/if}
    </button>
  {/each}
</div>

<style>
  .seg {
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    padding: 3px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ink) 8%, transparent);
    isolation: isolate;
  }
  .thumb {
    position: absolute;
    z-index: -1;
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: calc((100% - 6px) / var(--n));
    border-radius: 9px;
    background: var(--sheet);
    box-shadow: 0 1px 1px rgb(0 0 0 / 0.06), 0 3px 8px -2px rgb(0 0 0 / 0.18);
    transform: translateX(calc(var(--i) * 100%));
    transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1);
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    min-height: 34px;
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--ink-2);
    transition: color 0.2s;
  }
  button[aria-selected='true'] {
    color: var(--ink);
    font-weight: 650;
  }
  .b {
    font-style: normal;
    font-size: 0.7rem;
    font-weight: 700;
    min-width: 17px;
    padding: 0 4px;
    line-height: 17px;
    border-radius: 9px;
    background: var(--pink);
    color: #fff;
  }
</style>

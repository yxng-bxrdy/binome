<script lang="ts">
  // Bottom sheet on phones, side panel on large screens.
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { ios } from '../lib/motion.ts';
  import type { Snippet } from 'svelte';

  let { open, onclose, title, children }: { open: boolean; onclose: () => void; title: string; children: Snippet } = $props();

  let panel = $state<HTMLElement>();
  const wide = typeof matchMedia !== 'undefined' && matchMedia('(min-width: 900px)').matches;

  $effect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onclose();
    addEventListener('keydown', key);
    queueMicrotask(() => panel?.focus());
    document.body.style.overflow = 'hidden';
    return () => {
      removeEventListener('keydown', key);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  });

  // drag the handle down to close
  let dragY = $state(0);
  let startY = $state(0);
  const down = (e: PointerEvent) => {
    startY = e.clientY;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!startY) return;
    const d = e.clientY - startY;
    // follows the finger downwards, resists upwards like on iOS
    dragY = d >= 0 ? d : -Math.sqrt(-d) * 2;
  };
  const up = () => {
    if (dragY > 90) onclose();
    dragY = 0;
    startY = 0;
  };
</script>

{#if open}
  <div class="backdrop" in:fade={{ duration: 260 }} out:fade={{ duration: 200 }} onclick={onclose} aria-hidden="true"></div>
  <div
    class="panel"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    tabindex="-1"
    bind:this={panel}
    style:transform={dragY ? `translateY(${dragY}px)` : undefined}
    style:transition={startY ? 'none' : undefined}
    in:fly={wide ? { x: 460, duration: 480, easing: ios, opacity: 1 } : { y: 700, duration: 520, easing: ios, opacity: 1 }}
    out:fly={wide ? { x: 460, duration: 280, easing: cubicOut, opacity: 1 } : { y: 700, duration: 300, easing: cubicOut, opacity: 1 }}
  >
    <div class="handle" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} aria-hidden="true"><span></span></div>
    <header>
      <h2>{title}</h2>
      <button class="close" onclick={onclose} aria-label="Fermer">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
    </header>
    <div class="body">
      {@render children()}
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgb(12 14 28 / 0.32);
    backdrop-filter: blur(3px);
    -webkit-backdrop-filter: blur(3px);
    z-index: 40;
  }
  .panel {
    position: fixed;
    z-index: 41;
    left: 0;
    right: 0;
    bottom: 0;
    max-height: calc(100dvh - var(--safe-t) - 28px);
    display: flex;
    flex-direction: column;
    background: var(--sheet);
    border-radius: var(--r-l) var(--r-l) 0 0;
    box-shadow: 0 -1px 0 var(--rule), 0 -18px 50px rgb(20 22 40 / 0.18);
    outline: none;
    transition: transform 0.35s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .handle {
    display: grid;
    place-items: center;
    height: 22px;
    touch-action: none;
    cursor: grab;
  }
  .handle span {
    width: 42px;
    height: 5px;
    border-radius: 3px;
    background: var(--rule);
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.25rem 1.25rem 0.75rem;
  }
  h2 {
    font-size: 1.6rem;
    font-variation-settings: 'wdth' 85;
  }
  .close {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    margin: -6px -8px 0 0;
    border-radius: 50%;
    color: var(--ink-2);
  }
  .body {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 1.25rem calc(1.5rem + var(--safe-b));
  }
  @media (min-width: 900px) {
    .panel {
      left: auto;
      top: 12px;
      right: 12px;
      bottom: 12px;
      width: 440px;
      max-height: none;
      border-radius: var(--r-l);
    }
    .handle {
      visibility: hidden;
      height: 14px;
    }
  }
</style>

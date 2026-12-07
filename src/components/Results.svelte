<script lang="ts">
  // "Le chiffre qui dira oui ou non": the test from the call guide, filled in by every call.
  import { store } from '../lib/store.svelte.ts';

  const test = $derived(store.data.settings.call_guide?.test);
  const calls = $derived(
    store.data.tasks.filter(
      (t) => t.kind === 'appel' && t.status === 'done' && (!test?.since || t.updated_at.slice(0, 10) >= test.since),
    ),
  );
  const w = $derived({
    sampleLabel: test?.sample.label ?? "Ont demandé l'exemple",
    sample: test?.sample.phrase ?? "demandent l'exemple",
    sampleList: test?.sample.list ?? 'Exemples à envoyer',
    payLabel: test?.pay.label ?? 'Paieraient',
    pay: test?.pay.phrase ?? "disent qu'elles paieraient",
    chores: test?.chores?.label ?? 'Les tâches de paperasse citées',
  });
  const reached = $derived(calls.filter((t) => t.outcome === 'joint'));
  const sample = $derived(test ? reached.filter((t) => t.answers?.[test.sample.field] === true) : []);
  const pay = $derived(test ? reached.filter((t) => test.pay.values.includes(String(t.answers?.[test.pay.field] ?? ''))) : []);
  const unreachable = $derived(calls.filter((t) => t.outcome === 'injoignable').length);
  const refused = $derived(calls.filter((t) => t.outcome === 'refus').length);

  // chores named at the "paperasse" question, grouped
  const chores = $derived.by(() => {
    if (!test?.chores) return [];
    const m = new Map<string, { label: string; n: number }>();
    for (const t of reached) {
      const v = String(t.answers?.[test.chores.field] ?? '').trim();
      if (!v) continue;
      const k = v.toLowerCase().replace(/^(les?|la|l')\s*/, '');
      const e = m.get(k) ?? { label: v, n: 0 };
      e.n++;
      m.set(k, e);
    }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 4);
  });

  const success = $derived(!!test && sample.length >= test.sample.goal && pay.length >= test.pay.goal);
  const failed = $derived(!!test && !success && reached.length >= test.reached);
  const emails = $derived(sample.filter((t) => t.answers?.email));

  const rows = $derived(
    test
      ? [
          { label: 'Personnes jointes', n: reached.length, goal: test.reached },
          { label: w.sampleLabel, n: sample.length, goal: test.sample.goal },
          { label: w.payLabel, n: pay.length, goal: test.pay.goal },
        ]
      : [],
  );
</script>

{#if test}
  <section class="results" class:success class:failed>
    <h2>{test.label}</h2>
    <p class="verdict">
      {#if success}
        Test réussi : sur {reached.length} personnes jointes, {sample.length} {w.sample} et {pay.length} {w.pay}. L'idée tient.
      {:else if failed}
        Test raté sur {reached.length} personnes jointes : moins de {test.sample.goal} {w.sample}, ou moins de {test.pay.goal} {w.pay}.
      {:else}
        Réussi si, sur {test.reached} personnes jointes, au moins {test.sample.goal} {w.sample} et {test.pay.goal} {w.pay}.
      {/if}
    </p>

    <div class="meters">
      {#each rows as r}
        <div class="meter" class:done={r.n >= r.goal}>
          <span class="label">{r.label}</span>
          <span class="num tabular"><b>{r.n}</b> / {r.goal}</span>
          <span class="track" aria-hidden="true"><i style="width: {Math.min(100, (r.n / r.goal) * 100)}%"></i></span>
        </div>
      {/each}
    </div>

    {#if unreachable || refused}
      <p class="small">{unreachable} injoignable{unreachable > 1 ? 's' : ''}, {refused} pas intéressé{refused > 1 ? 's' : ''}.</p>
    {/if}

    {#if chores.length}
      <div class="chores">
        <h3>{w.chores}</h3>
        <ul>
          {#each chores as c}
            <li class:hot={test.chores && c.n >= test.chores.goal}>
              <span>{c.label}</span><span class="tabular">{c.n} fois{#if test.chores && c.n >= test.chores.goal}, une piste à creuser{/if}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if emails.length}
      <div class="chores">
        <h3>{w.sampleList}</h3>
        <ul>
          {#each emails as t (t.id)}
            <li><span>{t.title.replace(/^Appeler\s+/, '')}</span><a href="mailto:{t.answers?.email}">{t.answers?.email}</a></li>
          {/each}
        </ul>
      </div>
    {/if}
  </section>
{/if}

<style>
  .results {
    display: grid;
    gap: 0.8rem;
    padding: 1.1rem 1.1rem 1.2rem;
    margin-top: 0.75rem;
    border-radius: var(--r-l);
    background: var(--sheet);
    box-shadow: inset 0 0 0 1.5px var(--ink);
      box-shadow: inset 0 0 0 1px var(--rule), var(--sheen), var(--shadow-2);
  }
  .results.success {
    box-shadow: inset 0 0 0 2px var(--l5);
    background: color-mix(in srgb, var(--l5) 8%, var(--sheet));
  }
  .results.failed {
    box-shadow: inset 0 0 0 2px var(--l1);
    background: color-mix(in srgb, var(--l1) 7%, var(--sheet));
  }
  h2 {
    font-size: 1.3rem;
    font-variation-settings: 'wdth' 88;
  }
  h3 {
    font-size: 0.95rem;
    font-family: var(--font-ui);
    letter-spacing: 0;
  }
  .verdict {
    font-size: 0.92rem;
    color: var(--ink-2);
  }
  .success .verdict,
  .failed .verdict {
    color: var(--ink);
    font-weight: 600;
  }
  .meters {
    display: grid;
    gap: 0.6rem;
  }
  .meter {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.25rem 0.5rem;
    align-items: baseline;
  }
  .label {
    font-size: 0.92rem;
  }
  .num {
    font-size: 0.9rem;
    color: var(--ink-2);
  }
  .num b {
    font-family: var(--font-display);
    font-size: 1.25rem;
    color: var(--ink);
  }
  .track {
    grid-column: 1 / -1;
    height: 8px;
    border-radius: 4px;
    background: var(--rule);
    overflow: hidden;
  }
  .track i {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--ink);
    transition: width 0.4s var(--ease);
  }
  .meter.done .track i {
    background: var(--l5);
  }
  .small {
    font-size: 0.85rem;
    color: var(--muted);
  }
  ul {
    list-style: none;
    margin: 0.35rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.3rem;
  }
  li {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.9rem;
  }
  li span:last-child,
  li a {
    color: var(--ink-2);
    white-space: nowrap;
  }
  li.hot span:last-child {
    color: var(--l5);
    font-weight: 700;
  }
</style>

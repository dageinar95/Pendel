<script lang="ts">
  // The top of the screen: "Fra" and "Til" search fields, with a round button
  // on their right edge that swaps them.
  import {
    recentPlacesToShow,
    type PlaceChoice,
    type PlaceShortcut,
    type Route,
    type RouteSide,
    type StopChoice,
  } from '../settings'
  import PlacePicker from './PlacePicker.svelte'

  interface Props {
    route: Route
    /** All recently used stops; the ones currently in the route are hidden here. */
    recent: StopChoice[]
    /** "🏠 Hjem" / "💼 Jobb", offered at the top of both lists. */
    shortcuts: PlaceShortcut[]
    onchange: (side: RouteSide, place: PlaceChoice) => void
    onflip: () => void
  }

  let { route, recent, shortcuts, onchange, onflip }: Props = $props()

  const recentToShow = $derived(recentPlacesToShow(recent, route))

  // True while one of the fields is being searched in. The flip button is hidden
  // then, because the field's "Avbryt" button appears where the flip button sits.
  let searching = $state(false)
</script>

<div class="route-bar">
  <PlacePicker
    label="Fra"
    placeholder="Velg hvor du reiser fra"
    value={route.from}
    recent={recentToShow}
    {shortcuts}
    onchange={(place) => onchange('from', place)}
    oneditingchange={(editing) => (searching = editing)}
  />
  <PlacePicker
    label="Til"
    placeholder="Velg hvor du skal"
    value={route.to}
    recent={recentToShow}
    {shortcuts}
    onchange={(place) => onchange('to', place)}
    oneditingchange={(editing) => (searching = editing)}
  />
  {#if !searching}
    <button class="flip" aria-label="Bytt fra og til" onclick={onflip}>⇅</button>
  {/if}
</div>

<style>
  .route-bar {
    /* The flip button is positioned relative to this box. */
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-bottom: 1rem;
    /* Room on the right of both fields' text, so it never runs under the flip button.
       Custom properties (--name) pass down into child components, so PlacePicker sees it. */
    --bar-padding-right: 3.5rem;
  }

  .flip {
    /* Lifted out of the normal flow and drawn on top of the fields' right edge,
       halfway between "Fra" and "Til". */
    position: absolute;
    right: 0.5rem;
    top: 50%;
    transform: translateY(-50%); /* move up by half its own height, to be truly centred */
    /* 44px: Apple's recommended minimum size for something you tap. */
    width: 2.75rem;
    height: 2.75rem;
    /* A border in the page colour makes the button look cut into the fields. */
    border: 3px solid var(--bg);
    border-radius: 50%;
    background: var(--surface);
    color: var(--text);
    font-size: 1.25rem;
  }

  .flip:active {
    background: #334155;
  }
</style>

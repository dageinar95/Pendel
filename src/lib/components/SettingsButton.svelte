<script lang="ts">
  // The round button with a cog icon that opens the settings page.
  let { onclick }: { onclick: () => void } = $props()
</script>

<button class="settings-button" aria-label="Innstillinger" {onclick}>
  <!-- A cog with 8 teeth and a round hole, drawn as SVG (vector graphics, sharp at any size).
       viewBox sets a 24x24 drawing grid; fill="currentColor" paints it in the button's text colour.
       fill-rule="evenodd" makes the inner circle a hole instead of a filled dot. -->
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path
      fill="currentColor"
      fill-rule="evenodd"
      d="M19.96 10.02 L22.85 10.19 L22.85 13.81 L19.96 13.98 L19.03 16.23 L20.95 18.40 L18.40 20.95
         L16.23 19.03 L13.98 19.96 L13.81 22.85 L10.19 22.85 L10.02 19.96 L7.77 19.03 L5.60 20.95
         L3.05 18.40 L4.97 16.23 L4.04 13.98 L1.15 13.81 L1.15 10.19 L4.04 10.02 L4.97 7.77
         L3.05 5.60 L5.60 3.05 L7.77 4.97 L10.02 4.04 L10.19 1.15 L13.81 1.15 L13.98 4.04
         L16.23 4.97 L18.40 3.05 L20.95 5.60 L19.03 7.77 Z
         M8.60 12 a3.4 3.4 0 1 0 6.80 0 a3.4 3.4 0 1 0 -6.80 0 Z"
    />
  </svg>
</button>

<style>
  .settings-button {
    flex-shrink: 0;
    /* Centre the icon inside the round button. */
    display: flex;
    align-items: center;
    justify-content: center;
    /* 44px: Apple's recommended minimum size for something you tap. */
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
  }

  .settings-button:active {
    background: rgb(255 255 255 / 0.08);
  }
</style>

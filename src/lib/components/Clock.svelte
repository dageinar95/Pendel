<script lang="ts">
  // A clock time such as 08:13, where the hours and/or minutes that differ from
  // the timetable are coloured, so it's clear the time already includes a delay.
  import { clockParts } from '../time'

  interface Props {
    /** The time to show, including real-time delays. */
    expected: Date
    /** The scheduled time, to compare with. */
    aimed: Date
  }

  let { expected, aimed }: Props = $props()

  const parts = $derived(clockParts(expected, aimed))
</script>

<!-- class:changed={...} adds the class "changed" only while the condition is true.
     Everything is on one line on purpose: line breaks between the tags would show as spaces. -->
<time><span class:changed={parts.hoursChanged}>{parts.hours}</span>:<span class:changed={parts.minutesChanged}>{parts.minutes}</span></time>

<style>
  .changed {
    color: var(--warning);
  }
</style>

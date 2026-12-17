// Adapt the ZIP's practice notice and the closed sharing menu for a teacher's own note.
export function adapt({ n, j }) {
  if (n !== 16) return;
  const notice = document.querySelector('.dc-wrap [data-do="sendAudio"]')?.parentElement.nextElementSibling;
  if (notice?.matches('.d-note')) {
    notice.textContent = 'Zvuk ostaje u ovoj kartici dok ga izričito ne podijeliš. Tekst bilješke ostaje privatan dok ne potvrdiš slanje komentara studentu.';
  }
  if (j !== 2) return;

  const remove = document.querySelector('.dc-message:has(.dc-pre) [data-do="removeVoice"]');
  if (!remove || remove.parentElement.querySelector('[data-do="voiceActions"]')) return;
  remove.insertAdjacentHTML('beforebegin', window.D30.button(
    'voiceActions', 'Dijeljenje', 'ChevronDown', 'quiet', 'aria-expanded="false"'
  ));

  // Keep the new third action in the same row on narrow cards.
  const style = document.createElement('style');
  style.textContent = `
    .d30 .dc-message:has([data-do=voiceActions]) { container: voice-card / inline-size }
    .d30 .dc-message .d-between:has([data-do=voiceActions]) { flex-wrap: nowrap }
    @container voice-card (max-width: 352px) {
      .d30 .dc-message .d-between:has([data-do=voiceActions]) .d-btn { min-height: 43px }
    }
    @container voice-card (max-width: 310px) {
      .d30 .dc-message .d-between:has([data-do=voiceActions]) { gap: 5px }
      .d30 .dc-message .d-between:has([data-do=voiceActions]) .d-btn { padding-inline: 3px; gap: 4px }
    }
  `;
  document.head.append(style);
}

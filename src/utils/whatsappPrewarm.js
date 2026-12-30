import api from './api';

let lastPrewarmAt = 0;
let inFlightPromise = null;
const PREWARM_COOLDOWN_MS = 4 * 60 * 1000; // 4 minutes

/**
 * Silently pings /api/groups/whatsapp-status when a user lands on a report page
 * so a sleeping Render WhatsApp bridge wakes up in the background BEFORE the
 * user clicks the WhatsApp share button.
 */
export const prewarmWhatsAppGateway = ({ force = false } = {}) => {
  const now = Date.now();
  if (!force && (inFlightPromise || now - lastPrewarmAt < PREWARM_COOLDOWN_MS)) {
    return inFlightPromise;
  }

  lastPrewarmAt = now;
  inFlightPromise = api
    .get('/groups/whatsapp-status', { timeout: 12000 })
    .catch(() => null)
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
};

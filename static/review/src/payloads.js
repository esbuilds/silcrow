// The decide payloads the split review sends. Each is the exact shape the classic panel sends to the same resolver
// (src/frontend/panel.jsx; test/v19e-custom-ui-parity.test.js holds them equal), so both panels make the same
// server change. The adapter adds rev.
export const relevance = (pageAri, responsive, reason) => ({ pageAri, relevance: { responsive, reason } });
export const release = pageAri => ({ pageAri, disclosure: { release: true } });
export const withhold = (pageAri, exemptionId, explanation) => ({ pageAri, disclosure: { release: false, exemptionId, explanation } });
export const redact = (pageAri, redactions, exemptionId, explanation) => ({ pageAri, disclosure: { release: true, redactions, exemptionId, explanation } });
export const clearRelease = pageAri => ({ pageAri, disclosure: null });

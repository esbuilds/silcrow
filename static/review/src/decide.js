// What a decide answer does to the screen. A refusal with no view (no Resolve issues, the permission check failed)
// changes no data on screen; one with a view (stale rev, bad input) shows the server's current data. Either way the
// typed reason stays until a save is accepted.
export function afterDecide(view, reason, res) {
  if (!res || res.error) return { view: res?.issueKey ? res : view, reason, error: res?.error || 'Silcrow didn\'t answer. Nothing was saved.' };
  return { view: res, reason: '', error: '' };
}

// One next step, at the top of the panel (V20 item C): the blocker the Send box computes (nextOf in ./snapshot.js, on the
// server), under the same title, with the one button that deals with it. Pure, and free of node:crypto, so the panel can
// import it. Nothing here counts or decides anything again. One thing is added: a search the saved scope allows and that
// never ran on this request comes first. It doesn't hold Send, and the box says so.
import { gateTitle } from './copy.js';

// action.id: both, graph or keyword runs that search; go moves the keyboard focus to the next control (nextFocus in
// src/frontend/focus.js). It never lands on the Send button: the press that moves it could be repeated, and send.
const go = label => ({ id: 'go', label });

export function nextStep(next, { attested = false, canGraph = false, canKeyword = false, graphRan = true, keywordRan = true } = {}) {
  const step = (action, text = null, tone = 'information') => ({ title: gateTitle(next, attested), text, tone, action });
  const n = next?.count;
  if (['records', 'leads', 'other', 'declaration', 'ready'].includes(next?.state)) {
    const unrun = (title, id, label) => ({ title, tone: 'information', action: { id, label },
      text: `Pages only this search would find aren't in the list. Send doesn't wait for it. After it: ${gateTitle(next, attested).replace(/\.$/, '')}.` });
    if (canGraph && !graphRan) return unrun("The Teamwork Graph hasn't been searched yet", 'graph', 'Search the graph');
    if (canKeyword && !keywordRan) return unrun("The keyword search hasn't run yet", 'keyword', 'Run keyword search');
  }
  switch (next?.state) {
    case 'search-required':
      return canGraph && canKeyword ? step({ id: 'both', label: 'Run both searches' })
        : canGraph ? step({ id: 'graph', label: 'Search the graph' })
        : canKeyword ? step({ id: 'keyword', label: 'Run keyword search' })
        : step(null, 'Add a custodian or a keyword phrase to the scope below, save it, then search.');
    case 'review-failed':
      return step({ id: 'graph', label: 'Search the graph again' },
        `${n} graph ${n === 1 ? 'query' : 'queries'} failed, so this search is incomplete. To send without ${n === 1 ? 'it' : 'them'}, read the warning above Send and acknowledge it there.`, 'warning');
    case 'records': return step(go('Go to the next record'));
    case 'leads': return step(go('Go to the next lead'));
    case 'stopped': return step(go('Go to the Send box'), 'A phrase you redacted can still be read elsewhere. The places are listed in the Send box, just above your role.', 'warning');
    case 'declaration': return attested ? step(go('Go to Send'), null, 'success') : step(go('Go to the search declaration'));
    case 'ready': return step(go('Go to Send'), null, 'success');
    case 'other': return next.over ? step(null, 'Change a decision in the records below, or answer this request outside Silcrow.', 'warning') : step(null, "It's under Collection tasks, below the records."); // the delay form and the custodians' tasks
    default: return null; // sending, sent, or no search record yet
  }
}

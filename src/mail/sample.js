// A fictional mailbox for the sample request, so a judge can open one without exporting their own. Every person, address
// and event is made up; ashford.example can't exist. The clerk's press attaches it to the custodian's task as an ordinary
// file, and it's opened by the same code as any other .mbox. key(ref): this site's key for a corpus work item.
// Kept in one place so what should match is easy to check: test/mailbox.test.js holds the expected list.
const ppl = {
  cassi: 'Cassi Owens <cassi.owens@ashford.example>', jen: 'Jennifer Evans <jennifer.evans@ashford.example>', mitch: 'Mitch Davis <mitch.davis@ashford.example>',
  ryan: 'Ryan Lee <ryan.lee@ashford.example>', kevin: 'Kevin Campbell <kevin.campbell@ashford.example>', alana: 'Alana Grant <alana.grant@ashford.example>',
  tess: 'Tess Moreno <tess.moreno@mail.example>', sales: 'Corridor Systems <news@corridorsystems.example>',
};
// [id, reply to, from, to, date, subject, text]
export const sampleMail = key => [
  ['a1', null, 'tess', 'cassi', '2026-09-22T12:14:00Z', 'The light at 5th and Main', 'Hello,\n\nI cross 5th and Main with my son every morning. The light on Fifth stays red for almost three minutes and people have started driving through it. Can someone look at it?\n\nTess Moreno\n22 Alder Court, Ashford\n502-555-0142'],
  ['a2', 'a1', 'cassi', 'jen', '2026-09-22T14:02:00Z', 'Fwd: The light at 5th and Main', `Jennifer, this is the third one this month. I put it with the others on ${key('W12')}.\n\nCassi`],
  ['a3', 'a2', 'jen', 'cassi', '2026-09-22T15:31:00Z', 'Re: Fwd: The light at 5th and Main', 'Third one that reached you. My count is eleven since August. I told the director on the 9th and was asked to hold off until the budget meeting.\n\nJennifer'],
  ['a4', 'a3', 'cassi', 'jen', '2026-09-22T15:48:00Z', 'Re: Fwd: The light at 5th and Main', 'Eleven? Then somebody should have told me before the 14th. I am changing it this week, budget meeting or not.\n\nCassi'],
  ['b1', null, 'cassi', 'mitch', '2026-10-01T13:05:00Z', 'Controller visit Friday', `Mitch, can you be at the cabinet at 7 on Friday? It's the ${key('W11')} change, 120 down to 90. Bring the old laptop, the new one won't talk to the cabinet.\n\nCassi`],
  ['b2', 'b1', 'mitch', 'cassi', '2026-10-01T13:40:00Z', 'Re: Controller visit Friday', "I'll be there. For the record, the cabinet log shows it has been running the 2019 weekend plan on weekdays since the July power cut. Nobody reset it.\n\nMitch"],
  ['b3', 'b2', 'cassi', 'mitch', '2026-10-02T11:52:00Z', 'Re: Controller visit Friday', 'Done, 90 seconds as of 7:20. Please save that log somewhere before it rolls over.\n\nCassi'],
  ['c1', null, 'jen', 'cassi', '2026-10-06T18:20:00Z', 'Council packet', 'Council wants one page on Main Street signal timing for the 20th. What changed, when, and what it cost. Can you draft it?\n\nJennifer'],
  ['c2', 'c1', 'cassi', 'jen', '2026-10-07T12:10:00Z', 'Re: Council packet', 'Draft by Monday. Cost is one morning of two people.\n\nCassi'],
  ['d1', null, 'ryan', 'cassi', '2026-09-03T12:00:00Z', 'Plow route binders', 'The binders for the north routes are in the break room. Take one if you drive this winter.\n\nRyan'],
  ['d2', 'd1', 'cassi', 'ryan', '2026-09-03T12:30:00Z', 'Re: Plow route binders', 'Got mine, thanks.'],
  ['e1', null, 'kevin', 'cassi', '2026-09-10T16:00:00Z', 'Fuel card receipts', 'You still owe me two receipts from August. Card ends 4471.\n\nKevin'],
  ['e2', 'e1', 'cassi', 'kevin', '2026-09-11T11:15:00Z', 'Re: Fuel card receipts', 'On your desk.'],
  ['f1', null, 'sales', 'cassi', '2026-09-15T09:00:00Z', 'Webinar: adaptive signals in 30 minutes', '<p>Join our <b>free</b> webinar on adaptive signals.</p><p>Thursday at noon.</p>'],
  ['g1', null, 'alana', 'cassi', '2026-09-28T13:00:00Z', 'Password reset', 'Your voicemail PIN was reset. Pick a new one by Friday.\n\nAlana'],
  ['h1', null, 'jen', 'cassi', '2026-10-13T17:00:00Z', 'Birthday lunch', 'Lunch for Mitch on Thursday, the place on Main Street with the good pie. Signal me if you are coming.\n\nJennifer'],
  ['h2', 'h1', 'cassi', 'jen', '2026-10-13T17:05:00Z', 'Re: Birthday lunch', 'I am in.'],
  ['i1', null, 'ryan', 'cassi', '2026-10-19T12:45:00Z', 'County exercise', 'The county moved the tabletop exercise to November 12. Can you cover the radio desk?\n\nRyan'],
  ['j1', null, 'cassi', 'alana', '2026-10-21T14:25:00Z', 'Printer again', 'Second floor east is jammed again. It ate the leaf crew schedule.\n\nCassi'],
  ['j2', 'j1', 'alana', 'cassi', '2026-10-21T15:00:00Z', 'Re: Printer again', 'New rollers come Tuesday. Use room 110 until then.\n\nAlana'],
  ['k1', null, 'cassi', 'mitch', '2026-08-12T13:00:00Z', 'Summer counts', `Counts for ${key('W11')} are in. Longest queue on Main is 14 cars at 5:10 pm.\n\nCassi`],
];
export const SAMPLE_MBOX_NAME = 'cassi-owens-mail-sample.mbox';

export function sampleMbox(key) {
  const id = x => `<${x}@ashford.example>`, mail = sampleMail(key), parent = new Map(mail.map(m => [m[0], m[1]]));
  const chain = x => (parent.get(x) ? [...chain(parent.get(x)), parent.get(x)] : []);
  return mail.map(([n, reply, from, to, at, subject, text]) => {
    const date = new Date(at).toUTCString().replace('GMT', '+0000'), html = text.startsWith('<p>');
    return [
      `From ${ppl[from].match(/<(.+)>/)[1]} ${new Date(at).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+) GMT$/, '$1 $3 $2 $5 $4')}`,
      `From: ${ppl[from]}`, `To: ${ppl[to]}`, `Date: ${date}`, `Subject: ${subject}`, `Message-ID: ${id(n)}`,
      ...(reply ? [`In-Reply-To: ${id(reply)}`, `References: ${chain(n).map(id).join(' ')}`] : []),
      'X-Fictional: yes, made up for the Silcrow sample', 'MIME-Version: 1.0', `Content-Type: text/${html ? 'html' : 'plain'}; charset=utf-8`, 'Content-Transfer-Encoding: 8bit', '',
      text.replace(/^(>*From )/gm, '>$1'), '', '',
    ].join('\n');
  }).join('');
}

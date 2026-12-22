// The released file: a header, then the body (already redacted by the caller when the clerk listed phrases).
export const mailFile = ({ requestKey, title, file, exportedOn, body, redactedUnder }) => [
  title,
  `One email from ${file.filename}, which ${file.attachedBy} attached to ${file.taskKey}. Released ${exportedOn} in response to request ${requestKey}. Shown as plain text. Files attached to the email are listed by name and are not part of this file.`,
  ...(redactedUnder ? [`Parts of this record are redacted under ${redactedUnder}. Each redaction is marked in brackets where the text was.`] : []),
  '----------------------------------------',
  body,
  '',
].join('\n');

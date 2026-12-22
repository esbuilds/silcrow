# Security policy

Silcrow is a Forge app that runs on Atlassian's infrastructure. It has no servers, databases or API keys of its own: its data lives in Forge storage and in each installing site's own Jira and Confluence. It isn't listed on the Atlassian Marketplace; it's installed from a direct install link.

## Reporting a vulnerability

Please report security problems privately through GitHub's "Report a vulnerability" form on this repository's Security tab (https://github.com/esbuilds/silcrow/security/advisories/new). Don't open a public issue for a security problem.

Include what you found, how to reproduce it, and which version you saw it on (Jira Settings, Apps, Connected apps shows the version).

## What happens next

1. I confirm I've received the report within 2 business days (Monday to Friday, US Pacific).
2. I reproduce it and rate its severity with CVSS.
3. I fix it, test it, and deploy the fix to production. A fix ships as a minor version, which Forge applies automatically within each site's installed major version, so nobody has to reinstall. A major version, such as one that changes permissions, normally waits for each site admin to approve the upgrade ([Forge app versions](https://developer.atlassian.com/platform/forge/versions/)).
4. I aim for the timelines in Atlassian's Marketplace security bug fix policy (https://developer.atlassian.com/platform/marketplace/security-bugfix-policy/), though Silcrow isn't a Marketplace app.

## If there's an incident

If a vulnerability is exploited, or a site's data may have been exposed, I will:

- stop the harm first (roll back or disable the affected feature with a deploy);
- tell Atlassian through its developer support (an ECOHELP ticket), and publish an advisory on this repository's Security tab saying what happened, what data was involved and what site admins should do;
- write down the cause and the fix, and add a test so it can't come back.

## Scope

In scope: the Silcrow app code in this repository and what it writes into Jira and Confluence. Out of scope: Atlassian's platform itself (report those to Atlassian's own bug bounty) and the fictional demo data.

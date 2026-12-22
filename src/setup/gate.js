// The setup page's two module entries (manifest.yml responsive-setup and responsive-get-started). The shared
// resolver serves the issue panel, the docket and the public log too, so every setup-only write checks the module
// key the platform gives the call, not what the page sends.
export const SETUP_MODULES = new Set(['responsive-setup', 'responsive-get-started']);

export const SETUP_ONLY_LINE = 'Only the Silcrow setup page can do this.';

export const isSetupCall = context => SETUP_MODULES.has(context?.moduleKey);

// Wraps a resolver handler so it runs only from the setup page; anywhere else it returns a plain error.
export const setupOnly = handler => async args => (isSetupCall(args?.context) ? handler(args) : { error: SETUP_ONLY_LINE });

// The LOG_SPACE value written by pick is a Confluence space key: letters and digits, starting with a letter, at most 255.
const SPACE_KEY = /^[A-Z][A-Z0-9]{0,254}$/;
export const validSpaceKey = key => typeof key === 'string' && SPACE_KEY.test(key);

import { base } from '@freitty/eslint-config';

// The seed is a CLI script and prints its invariant report to stdout on purpose — each of
// those lines carries an explicit disable. Server code logs through Nest's Logger, so an
// un-annotated console.* under src/ is a mistake rather than a choice.
export default [...base, { rules: { 'no-console': 'error' } }];

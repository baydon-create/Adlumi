// Build flavour. The repo (loaded unpacked by the team) is the team build.
// scripts/package.sh sets this to false and removes hq.js for the public
// Chrome Web Store package, which then never talks to Muhra HQ.
export const TEAM_BUILD = true;

const {parseCliArgs} = require('./helpers');

// Parse args before *and* after a `--` divider.
// This lets us pass args that some tools (ex: Rollup) reject,
// by placing the args *after* a `--` divider.
//   Ex: npx rollup -- --swgArg=1234
module.exports = parseCliArgs(process.argv.slice(2));

#!/usr/bin/env node
// scripts/perf/summarize.mjs — tableau lisible des JSON de measure-vitals.mjs : node scripts/perf/summarize.mjs a.json [b.json…]
import { readFileSync } from 'node:fs';

const n = (v, d = 0) => (v == null ? '–' : Number(v).toFixed(d));
for (const file of process.argv.slice(2)) {
  console.log(`\n# ${file}`);
  console.log('label\tpage\tvp\tnet\tLCP\tFCP\tCLS\tINP\tKo\timg\tjs\treq\tidle ms/s\tstyle\ti/s\tcartes\timgs\tfilter\tblend\tmask\tbackdrop\twill-chg\tinf visibles\tpoll');
  for (const x of JSON.parse(readFileSync(file, 'utf-8'))) {
    console.log([x.label, x.path, x.vp, x.net, n(x.lcp), n(x.fcp), n(x.cls, 3), n(x.inp), n(x.kbTotal), n(x.kbImg), n(x.kbJs), n(x.nReq),
      n(x.idleTaskMsPerS), n(x.idleStyleMsPerS), n(x.idleFps), x.cards, x.imgCount, x.filter, x.blend, x.maskImage, x.backdropFilter,
      x.willChange, x.animInfOnScreen, x.pollRequests].join('\t'));
  }
}

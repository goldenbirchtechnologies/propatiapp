import { loadEnvConfig } from '@next/env';
import { discoverRemita } from '../src/lib/remita/discovery';

loadEnvConfig(process.cwd(), true);
discoverRemita()
  .then((report) => {
    console.log(JSON.stringify(report, null, 2));
    if (
      !report.stampDuty.ok ||
      !report.electricity.ok ||
      report.stampDuty.data.failures.length ||
      report.electricity.data.failures.length
    )
      process.exitCode = 1;
  })
  .catch(() => {
    console.error('Unable to run Remita discovery.');
    process.exitCode = 1;
  });

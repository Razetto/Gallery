// Usage: npm run db:migrate [-- --remote]
import { d1 } from './cf.mjs';

console.log(d1(['migrations', 'apply'], [], process.argv.includes('--remote')));

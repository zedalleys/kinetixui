import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import base from '../../packages/ui/vitest.config';
const cacheRoot=process.env.KINETIX_P12_TEST_CACHE??fileURLToPath(new URL('./.cache',import.meta.url));
export default {...base,cacheDir:join(cacheRoot,'vite'),test:{...base.test,cache:false,fsModuleCachePath:join(cacheRoot,'modules'),maxWorkers:2}};

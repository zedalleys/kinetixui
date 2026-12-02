import {mergeConfig} from 'vitest/config';
import base from '../../packages/ui/vitest.config';
export default mergeConfig(base,{cacheDir:'/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P12-coordinator/experiments/react-vitest-cache',test:{cache:false,fsModuleCachePath:'/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/M6.14-P12-coordinator/experiments/react-fs-cache',maxWorkers:2}});

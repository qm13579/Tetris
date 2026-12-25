import { createWebPlatform } from './web.js';
import { createWeappPlatform } from './weapp.js';

export function createPlatform() {
  // __WEAPP__ 由 vite define 注入，在打包时会被常量折叠
  return __WEAPP__ ? createWeappPlatform() : createWebPlatform();
}

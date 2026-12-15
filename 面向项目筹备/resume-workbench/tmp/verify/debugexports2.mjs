import { stripBulletMarker, BULLET_PATTERN, splitBulletBlock } from '../../src/lib/projectImport.ts';
const x='① 多语言方案：设计 i18n 词条治理流程；';
console.log('PATTERN', BULLET_PATTERN, BULLET_PATTERN.test(x), JSON.stringify(stripBulletMarker(x)));
console.log('SPLIT', splitBulletBlock(x));

/* Registers scripts/empire-node-loader.mjs for `node --import`. */
import { register } from 'node:module';

register('./empire-node-loader.mjs', import.meta.url);

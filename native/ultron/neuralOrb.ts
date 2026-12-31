/** ULTRON v3 neural orb, rendered with WebGL2. */
import { PARAM_INDEX } from './orbStates';

const TAU = Math.PI * 2;
const LOOP_S = 24.2;
const REF_GRAIN_DENSITY = 288000 / (1080 * 1080);
const REF_DUST_DENSITY = 12000 / (1080 * 1080);

export type OrbFrame = {
  t: number; dt: number; params: Float32Array; stateAge: number;
  amp: number; listen: number; sinceWake: number; sinceDone: number; accent: string;
};

// Keep the existing shader pipeline and renderer implementation intact.

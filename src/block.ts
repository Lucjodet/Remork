// One stone block, a metre each way, for walls and kerbs drawn by the hundred.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { light } from './device'
export const block = (steps: number, round: number) => (light ? new T.BoxGeometry(1, 1, 1) : new RoundedBoxGeometry(1, 1, 1, steps, round))

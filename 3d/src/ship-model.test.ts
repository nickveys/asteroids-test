import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TEXTURE } from '../../shared/game/constants.js';
import { fitShipModel } from './ship-model.js';

function fittedBox(): THREE.Box3 {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 3));
  mesh.position.set(1, 2, 3); // offset, as in a raw glTF node
  const group = fitShipModel(mesh);
  group.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(group);
}

describe('fitShipModel', () => {
  it('scales the longest axis to TEXTURE.SHIP_HEIGHT and preserves aspect', () => {
    const size = fittedBox().getSize(new THREE.Vector3());
    expect(size.y).toBeCloseTo(TEXTURE.SHIP_HEIGHT);
    expect(size.x).toBeCloseTo((TEXTURE.SHIP_HEIGHT / 3) * 2);
    expect(size.z).toBeCloseTo((TEXTURE.SHIP_HEIGHT / 3) * 0.5);
  });

  it('centres the model on the origin', () => {
    expect(fittedBox().getCenter(new THREE.Vector3())).toEqual({ x: 0, y: 0, z: 0 } as THREE.Vector3);
  });

  it('uses the ZYX rotation order on the outer group', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    expect(fitShipModel(mesh).rotation.order).toBe('ZYX');
  });
});
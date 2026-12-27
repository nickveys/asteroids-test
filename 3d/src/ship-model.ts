import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TEXTURE } from '../../shared/game/constants.js';
import shipUrl from './assets/ship.glb?url';
import { createFlame } from './models.js';

/**
 * Fit a loaded model into the game's ship frame: longest axis becomes
 * TEXTURE.SHIP_HEIGHT, centred on the origin, with the model's +Z
 * (nose) mapped to +Y and its thin axis mapped to Z. The returned
 * outer group keeps the 'ZYX' order so yaw/roll applied by the game
 * behave as with the procedural ship.
 */
export function fitShipModel(model: THREE.Object3D, targetLength = TEXTURE.SHIP_HEIGHT): THREE.Group {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const centre = bounds.getCenter(new THREE.Vector3());
  const scale = targetLength / Math.max(size.x, size.y, size.z);

  const scaled = new THREE.Group();
  scaled.scale.setScalar(scale);
  scaled.position.set(-centre.x * scale, -centre.y * scale, -centre.z * scale);
  scaled.add(model);

  const oriented = new THREE.Group();
  oriented.rotation.x = -Math.PI / 2; // +Z nose -> +Y, thin +Y -> -Z
  oriented.add(scaled);

  const group = new THREE.Group();
  group.rotation.order = 'ZYX';
  group.add(oriented);
  return group;
}

/** Load the Quaternius CC0 ship, fitted and with a tail flame attached. */
export async function loadShip(): Promise<THREE.Group> {
  const { scene } = await new GLTFLoader().loadAsync(shipUrl);
  const group = fitShipModel(scene);
  group.add(createFlame(TEXTURE.SHIP_HEIGHT / 2));
  return group;
}
import * as THREE from 'three';
import { BACKGROUND, COLOR, WORLD } from '../../shared/game/constants.js';
import nebulaUrl from '../../shared/assets/nebula.png?url';
import starfieldUrl from '../../shared/assets/starfield.png?url';
import starsMidUrl from '../../shared/assets/stars-mid.png?url';
import { THREE3D } from './constants.js';

export interface World3D {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  /** Background planes, scrolled in world update (nebula, starfield, stars-mid). */
  layers: { mesh: THREE.Mesh; texture: THREE.Texture; rate: number }[];
}

const TEXTURES: Record<string, string> = {
  nebula: nebulaUrl,
  starfield: starfieldUrl,
  'stars-mid': starsMidUrl,
};
const RATES: Record<string, number> = {
  nebula: BACKGROUND.SCROLL_NEBULA,
  starfield: BACKGROUND.SCROLL_STARFIELD,
  'stars-mid': BACKGROUND.SCROLL_STARS_MID,
};

export function createWorld(container: HTMLElement): World3D {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, THREE3D.MAX_PIXEL_RATIO));
  renderer.setSize(WORLD.WIDTH, WORLD.HEIGHT, false);
  renderer.setClearColor(COLOR.BACKGROUND);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLOR.BACKGROUND);
  const camera = new THREE.OrthographicCamera(
    -WORLD.WIDTH / 2, WORLD.WIDTH / 2, WORLD.HEIGHT / 2, -WORLD.HEIGHT / 2, 1, 1000,
  );
  camera.position.set(0, 0, THREE3D.CAMERA_Z);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight(0xffffff, THREE3D.AMBIENT_INTENSITY));
  const directional = new THREE.DirectionalLight(0xffffff, THREE3D.DIRECTIONAL_INTENSITY);
  directional.position.set(200, 300, 400);
  scene.add(directional);

  const loader = new THREE.TextureLoader();
  const layers = THREE3D.BACKGROUND_LAYERS.map((layer) => {
    const texture = loader.load(TEXTURES[layer.texture]!);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD.WIDTH, WORLD.HEIGHT),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: layer.alpha }),
    );
    mesh.position.z = layer.z;
    scene.add(mesh);
    return { mesh, texture, rate: RATES[layer.texture] ?? 0 };
  });

  const fit = (): void => {
    const scale = Math.min(window.innerWidth / WORLD.WIDTH, window.innerHeight / WORLD.HEIGHT);
    renderer.domElement.style.width = `${Math.floor(WORLD.WIDTH * scale)}px`;
    renderer.domElement.style.height = `${Math.floor(WORLD.HEIGHT * scale)}px`;
  };
  fit();
  window.addEventListener('resize', fit);

  return { renderer, scene, camera, layers };
}

export function scrollBackground(world: World3D, deltaSeconds: number): void {
  for (const layer of world.layers) layer.texture.offset.x += (layer.rate * deltaSeconds) / WORLD.WIDTH;
}
/**
 * 이름표 (시청, 공원, 역 …) + "나" 말풍선
 *
 * three.js 의 CSS2DRenderer 를 써서 3D 위치에 HTML 이름표를 붙인다.
 * 모양(CSS)은 TownDiorama.module.css 에 있고, 클래스 이름만 받아서 쓴다.
 */
import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { toRoofTopHeight } from './buildBuildings';

const LABEL_ICONS = { cityhall: '🏛️', building: '🏢', park: '🌳', station: '🚇' };

/**
 * @param {HTMLElement} container 이름표 층을 붙일 요소
 * @param {object} data 지도 데이터
 * @param {object} classNames { layer, label, cityhall, building, park, station, me }
 */
export function createLabels(container, data, classNames = {}) {
  const renderer = new CSS2DRenderer();
  renderer.domElement.className = classNames.layer || '';
  container.appendChild(renderer.domElement);

  const group = new THREE.Group();
  group.name = 'labels';

  for (const label of data.labels) {
    const element = document.createElement('div');
    element.className = [classNames.label, classNames[label.k]].filter(Boolean).join(' ');
    element.textContent = `${LABEL_ICONS[label.k] || '📍'} ${label.n}`;

    const object = new CSS2DObject(element);
    // 건물은 지붕 위, 공원·역은 땅에서 조금 위
    const y = label.k === 'park' || label.k === 'station' ? 12 : toRoofTopHeight(label.y, label.k === 'cityhall' ? 'cityhall' : 'building', label.hs) + 9;
    object.position.set(label.x, y, label.z);
    object.center.set(0.5, 1); // 이름표 아래 꼭지가 그 위치를 가리키도록
    group.add(object);
  }

  // "나" 말풍선 (매 프레임 위치를 옮긴다)
  const meElement = document.createElement('div');
  meElement.className = classNames.me || '';
  meElement.textContent = '나';
  const meLabel = new CSS2DObject(meElement);
  meLabel.center.set(0.5, 1);
  group.add(meLabel);

  function setSize(width, height) {
    renderer.setSize(width, height);
  }

  function setVisible(visible) {
    renderer.domElement.style.display = visible ? '' : 'none';
  }

  function setMePosition(position) {
    if (!position) {
      meLabel.visible = false;
      return;
    }
    meLabel.visible = true;
    meLabel.position.set(position.x, position.y + 4.4, position.z); // 머리 위 표시(약 3.4m)보다 조금 위
  }

  function render(scene, camera) {
    if (renderer.domElement.style.display === 'none') return;
    renderer.render(scene, camera);
  }

  function dispose() {
    renderer.domElement.remove();
  }

  return { group, setSize, setVisible, setMePosition, render, dispose };
}

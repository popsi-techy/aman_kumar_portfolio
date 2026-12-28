/** Run in the page (dev server), with a MuseSet that sits at the desk and has been drawn once. Returns what tools/bake.mjs needs. */
export function exportScene(THREE, set, { ATLAS, SUN, SHADOW }) {
  const triangles = [], owner = [], colours = [], charts = [], v = new THREE.Vector3(), n = new THREE.Vector3();
  const add = (geometry, matrix, colour) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, at = g.attributes.position, id = colours.push(colour) - 1;
    for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(matrix); triangles.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5)); if (i % 3 === 0) owner.push(id); }
    return g;
  };
  set.scene.updateMatrixWorld(true);
  for (const part of [set.study, set.rig.object]) part.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.geometry.isInstancedBufferGeometry) return;
    // Waggle and the chair move, so soft stand-ins take their place below.
    for (let p = o; p; p = p.parent) if (!p.visible || p === set.rig.root) return;
    if (o.material.isMeshBasicMaterial) return;
    const simple = o.userData.simple, c = o.userData.bake ?? o.material.color.toArray(), g = add(simple ?? o.geometry, o.matrixWorld, c), { position, normal, uv1 } = g.attributes;
    if (!uv1) return;
    const turn = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      charts.push(...v.toArray(), ...n.toArray(), uv1.getX(i), uv1.getY(i));
    }
  });
  const ball = (at, size, colour) => add(new THREE.SphereGeometry(1, 24, 16), new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion(), new THREE.Vector3(...size)), colour);
  ball([0, 1, 0.05], [0.53, 0.45, 0.48], [0.7, 0.38, 0.08]);
  ball([0, 0.4, 0], [0.55, 0.44, 0.52], [0.4, 0.22, 0.06]);
  const tint = (hex, k) => new THREE.Color(hex).multiplyScalar(k).toArray();
  return {
    triangles, owner, colours, charts, atlas: ATLAS,
    sun: { from: [-3.1, 2.75, 3.5], to: [0, 0.6, 0], half: SHADOW.half, across: [[-1.62, -0.66], [-0.56, 1.62]], down: [[-1.6, 0.99], [1.08, 1.75]], day: tint(SUN.dayTint, SUN.day), night: tint(SUN.nightTint, SUN.night) },
    lamps: [[1.0, 1.5], [1.234, 1.095]].map(([x, y]) => ({ at: [x, y + 0.171, -1.105], w: 0.15, d: 0.03, n: [0, -0.86, -0.51], radiance: [120, 60, 18] })),
  };
}

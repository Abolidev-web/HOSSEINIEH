/* جلوه سه‌بعدی ظریف برای هیرو — ستاره هندسی طلایی + ذرات نور
   سبک و بهینه برای گوشی‌های میان‌رده؛ در صورت عدم پشتیبانی، بی‌صدا رد می‌شود. */

export function initHero3D(canvas) {
  if (!canvas) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.innerWidth < 640;

  import('/assets/vendor/three.module.min.js')
    .then((THREE) => {
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isMobile });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
      camera.position.set(0, 0, 9);

      const gold = 0xc9a227;
      const goldLight = 0xe7d193;

      // ستاره هندسی (دو هشت‌وجهی درهم‌تنیده)
      const group = new THREE.Group();
      const geo1 = new THREE.OctahedronGeometry(2.4, 0);
      const geo2 = new THREE.OctahedronGeometry(2.4, 0);
      const wire = new THREE.MeshBasicMaterial({ color: gold, wireframe: true, transparent: true, opacity: 0.5 });
      const wire2 = new THREE.MeshBasicMaterial({ color: goldLight, wireframe: true, transparent: true, opacity: 0.28 });
      const m1 = new THREE.Mesh(geo1, wire);
      const m2 = new THREE.Mesh(geo2, wire2);
      m2.rotation.y = Math.PI / 4;
      m2.scale.setScalar(0.72);
      group.add(m1, m2);

      // حلقه‌های مداری
      const ringGeo = new THREE.TorusGeometry(3.4, 0.015, 8, 120);
      const ringMat = new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.35 });
      const ring1 = new THREE.Mesh(ringGeo, ringMat);
      ring1.rotation.x = Math.PI / 2.4;
      const ring2 = new THREE.Mesh(ringGeo, ringMat.clone());
      ring2.material.opacity = 0.2;
      ring2.rotation.x = Math.PI / 1.7;
      ring2.rotation.y = 0.6;
      group.add(ring1, ring2);
      scene.add(group);

      // ذرات نور طلایی
      const count = isMobile ? 90 : 220;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 16;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: goldLight,
        size: 0.045,
        transparent: true,
        opacity: 0.75,
        sizeAttenuation: true,
      });
      const points = new THREE.Points(pGeo, pMat);
      scene.add(points);

      let mx = 0;
      let my = 0;
      const onMove = (e) => {
        mx = (e.clientX / window.innerWidth - 0.5) * 2;
        my = (e.clientY / window.innerHeight - 0.5) * 2;
      };
      if (!reduceMotion) window.addEventListener('pointermove', onMove, { passive: true });

      const resize = () => {
        const w = canvas.clientWidth || canvas.parentElement.clientWidth;
        const h = canvas.clientHeight || canvas.parentElement.clientHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      window.addEventListener('resize', resize);

      let visible = true;
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
      }).observe(canvas);

      const clock = new THREE.Clock();
      const tick = () => {
        requestAnimationFrame(tick);
        if (!visible) return;
        const t = clock.getElapsedTime();
        if (!reduceMotion) {
          group.rotation.y = t * 0.12 + mx * 0.35;
          group.rotation.x = Math.sin(t * 0.18) * 0.18 + my * 0.2;
          group.position.y = Math.sin(t * 0.5) * 0.12;
          ring1.rotation.z = t * 0.1;
          ring2.rotation.z = -t * 0.07;
          points.rotation.y = t * 0.02;
        }
        renderer.render(scene, camera);
      };
      tick();
    })
    .catch(() => {
      /* در صورت خطا، هیرو بدون جلوه سه‌بعدی نمایش داده می‌شود */
    });
}

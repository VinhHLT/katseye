// Ứng dụng chính

let selected = [];
let isRainy = false;
let isJam = false;
let routingToken = 0;
let map;
let points;
let markers = {};
let localBlockedSegments = [];
let localJamSegments = [];
let localFloodSegments = [];

const startApp = async () => {
  if (!window.L) {
    showLeafletError();
    return;
  }

  map = initializeMap();
  if (!map) return;

  const { defaultIcon, selectedIcon } = createIcons();

  points = generateAllPoints();

  localBlockedSegments = JSON.parse(JSON.stringify(blockedSegments));
  localJamSegments = JSON.parse(JSON.stringify(jamSegments));
  localFloodSegments = JSON.parse(JSON.stringify(floodSegments));

  const selectionBadge = document.getElementById("selectionBadge");
  const selectionText = document.getElementById("selectionText");
  const distanceText = document.getElementById("distanceText");
  const pointList = document.getElementById("pointList");
  const segmentList = document.getElementById("segmentList");
  const floodList = document.getElementById("floodList");
  const toggleRainBtn = document.getElementById("toggleRainBtn");
  const rainStatus = document.getElementById("rainStatus");
  const jamList = document.getElementById("jamList");
  const toggleJamBtn = document.getElementById("toggleJamBtn");
  const jamStatus = document.getElementById("jamStatus");
  const activateAllBtn = document.getElementById("activateAll");
  const clearBlocksBtn = document.getElementById("clearBlocksBtn");
  const clearBtn = document.getElementById("clearBtn");

  const fetchRoute = async () => {
    if (selected.length !== 2) return;
    const [a, b] = selected;
    const url = `https://router.project-osrm.org/route/v1/driving/${a.coords[1]},${a.coords[0]};${b.coords[1]},${b.coords[0]}?overview=full&geometries=geojson&alternatives=3`;
    selectionText.textContent = "Đang tính đường...";
    distanceText.textContent = "";
    const token = ++routingToken;

    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) throw new Error("OSRM trả về lỗi");
      const data = await res.json();
      if (!data.routes || !data.routes.length)
        throw new Error("Không tìm thấy đường phù hợp");
      if (token !== routingToken) return;

      const activeConstraints = [
        ...localBlockedSegments.filter((s) => s.active),
        ...(isRainy
          ? localFloodSegments.filter(
              (s) => s.active && s.severity === "heavy"
            )
          : []),
        ...(isJam ? localJamSegments.filter((s) => s.active) : [])
      ];

      const nonBlocked = data.routes.filter(
        (r) => !routeIntersectsConstraints(r.geometry, activeConstraints)
      );
      if (!nonBlocked.length) {
        selectionText.textContent = "Đang thử tìm đường vòng tránh đoạn cấm...";
        const detourRoute = await findDetourRoute(a, b, activeConstraints);
        if (!detourRoute) {
          clearRoute(map);
          selectionText.textContent =
            "Không thể tìm đường tránh các đoạn cấm (quá thời gian hoặc không có lối). Thử bỏ bớt đoạn cấm hoặc chọn cặp điểm khác.";
          distanceText.textContent = "";
          return;
        }
        distanceText.textContent = drawRoute(map, detourRoute.geometry, {
          distance: detourRoute.distance,
          duration: detourRoute.duration
        });
        selectionText.textContent = `Đường vòng tránh cấm từ ${a.name} đến ${b.name}`;
        if (!routeWithinDistrict(detourRoute.geometry)) {
          distanceText.textContent += " (tuyến vượt ra ngoài Hai Bà Trưng)";
        }
        return;
      }

      const viableInDistrict = nonBlocked.filter((r) =>
        routeWithinDistrict(r.geometry)
      );
      const pool = viableInDistrict.length ? viableInDistrict : nonBlocked;
      const picked = pool.reduce(
        (min, r) => (r.distance < min.distance ? r : min),
        pool[0]
      );
      distanceText.textContent = drawRoute(map, picked.geometry, {
        distance: picked.distance,
        duration: picked.duration
      });
      selectionText.textContent = `Đường ngắn nhất (tránh đoạn cấm) từ ${a.name} đến ${b.name}`;
      if (!routeWithinDistrict(picked.geometry)) {
        distanceText.textContent += " (tuyến vượt ra ngoài Hai Bà Trưng)";
      }
    } catch (err) {
      clearRoute(map);
      const aborted = err?.name === "AbortError";
      selectionText.textContent = aborted
        ? "Tính đường quá lâu, hãy thử lại (kiểm tra mạng hoặc giảm số đoạn cấm)."
        : "Không tìm được đường phù hợp. Thử lại hoặc chọn cặp điểm khác.";
      distanceText.textContent = "";
      console.error(err);
    }
  };

  const toggleSelection = (pt) => {
    const exists = selected.find((p) => p.id === pt.id);
    if (exists) {
      selected = selected.filter((p) => p.id !== pt.id);
    } else {
      if (selected.length >= 2) {
        selected = [selected[1], pt];
      } else {
        selected.push(pt);
      }
    }
    updateMarkerIcons(points, selected, markers, defaultIcon, selectedIcon);
    updateSelectionUI(selected, selectionBadge, selectionText, distanceText);
    if (selected.length === 2) {
      fetchRoute();
    } else {
      clearRoute(map);
    }
  };

  points.forEach((pt) => {
    const marker = L.marker(pt.coords, { icon: defaultIcon })
      .addTo(map)
      .bindPopup(
        `<strong>${pt.name}</strong><br/>Nhấn để chọn làm điểm đi/đến.`
      );
    marker.on("click", () => toggleSelection(pt));
    markers[pt.id] = marker;
  });

  await Promise.all(
    localBlockedSegments.map((s) => ensureSegmentGeometry(s).catch(() => null))
  );

  renderList(pointList, points);
  renderBlocks(segmentList, localBlockedSegments);
  renderFloods(floodList, localFloodSegments, isRainy);
  renderJams(jamList, localJamSegments, isJam);
  updateSelectionUI(selected, selectionBadge, selectionText, distanceText);

  clearBtn.addEventListener("click", () => {
    selected = [];
    clearRoute(map);
    updateMarkerIcons(points, selected, markers, defaultIcon, selectedIcon);
    updateSelectionUI(selected, selectionBadge, selectionText, distanceText);
  });

  toggleRainBtn.addEventListener("click", async () => {
    try {
      isRainy = !isRainy;
      toggleRainBtn.textContent = isRainy ? "Tắt trời mưa" : "Bật trời mưa";
      rainStatus.textContent = isRainy
        ? "Đang mưa - ưu tiên tránh ngập"
        : "Trời khô ráo";
      rainStatus.style.background = isRainy
        ? "linear-gradient(135deg, #3b82f6, #22c55e)"
        : "linear-gradient(135deg, #64748b, #475569)";
      await toggleFloodLayers(map, localFloodSegments, isRainy);
      renderFloods(floodList, localFloodSegments, isRainy);
      if (selected.length === 2) fetchRoute();
    } catch (err) {
      console.error(err);
    }
  });

  toggleJamBtn.addEventListener("click", async () => {
    try {
      isJam = !isJam;
      toggleJamBtn.textContent = isJam ? "Tắt đường tắc" : "Bật đường tắc";
      jamStatus.textContent = isJam
        ? "Đang ưu tiên tránh tắc"
        : "Không kẹt xe";
      jamStatus.style.background = isJam
        ? "linear-gradient(135deg, #a855f7, #7c3aed)"
        : "linear-gradient(135deg, #64748b, #475569)";
      await toggleJamLayers(map, localJamSegments, isJam);
      renderJams(jamList, localJamSegments, isJam);
      if (selected.length === 2) fetchRoute();
    } catch (err) {
      console.error(err);
    }
  });

  segmentList.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-seg]");
    if (!btn) return;
    const id = btn.getAttribute("data-seg");
    const seg = localBlockedSegments.find((s) => s.id === id);
    if (!seg) return;
    seg.active = !seg.active;
    toggleBlockedLayers(map, localBlockedSegments, id, seg.active).catch(
      (err) => console.error(err)
    );
    renderBlocks(segmentList, localBlockedSegments);
    if (selected.length === 2) fetchRoute();
  });

  activateAllBtn.addEventListener("click", async () => {
    for (const seg of localBlockedSegments) {
      if (!seg.active) {
        seg.active = true;
        await toggleBlockedLayers(map, localBlockedSegments, seg.id, true);
      }
    }
    renderBlocks(segmentList, localBlockedSegments);
    if (selected.length === 2) fetchRoute();
  });

  clearBlocksBtn.addEventListener("click", async () => {
    for (const seg of localBlockedSegments) {
      if (seg.active) {
        seg.active = false;
        await toggleBlockedLayers(map, localBlockedSegments, seg.id, false);
      }
    }
    renderBlocks(segmentList, localBlockedSegments);
    if (selected.length === 2) fetchRoute();
  });
};

(async () => {
  try {
    await loadCssSequential(leafletCssSources);
    await loadJsSequential(leafletJsSources);
    await startApp();
  } catch (err) {
    console.error(err);
    showLeafletError();
  }
})();

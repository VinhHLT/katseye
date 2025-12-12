// Các hàm tiện ích
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function fetchWithTimeout(url, timeout = CONFIG.FETCH_TIMEOUT) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
}

function findNearestNode(lat, lon, nodes) {
  let nearest = null;
  let minDist = Infinity;
  nodes.forEach(node => {
    const dist = haversineDistance(lat, lon, node.properties.lat, node.properties.lon);
    if (dist < minDist) {
      minDist = dist;
      nearest = node;
    }
  });
  return nearest;
}

function buildGraph(nodes, edges, ignoreBanned = false) {
  const graph = new Map();
  const nodeMap = new Map();
  nodes.forEach(node => {
    nodeMap.set(node.properties.osmid, node);
    graph.set(node.properties.osmid, []);
  });
  edges.forEach(edge => {
    const u = edge.properties.u;
    const v = edge.properties.v;
    const length = edge.properties.length || 0;
    const costFactor = edge.properties.cost_factor || 1.0;
    const banned = edge.properties.banned || false;
    const isManualBan = edge.properties.isManualBan || false;
    
    // TUYỆT ĐỐI KHÔNG đi qua đường cấm (banned hoặc isManualBan)
    const shouldSkip = banned || isManualBan;
    
    if (!shouldSkip) {
      const cost = length * costFactor;
      if (graph.has(u)) {
        graph.get(u).push({ node: v, cost, edge });
      }
      if (!edge.properties.oneway && graph.has(v)) {
        graph.get(v).push({ node: u, cost, edge });
      }
    }
  });
  return { graph, nodeMap };
}

function heuristic(node1, node2, nodeMap) {
  const n1 = nodeMap.get(node1);
  const n2 = nodeMap.get(node2);
  if (!n1 || !n2) return 0;
  return haversineDistance(n1.properties.lat, n1.properties.lon, n2.properties.lat, n2.properties.lon);
}

function formatDistance(meters) {
  if (meters < 1000) {
    return Math.round(meters) + ' m';
  }
  return (meters / 1000).toFixed(2) + ' km';
}

function formatDuration(seconds) {
  const mins = Math.round(seconds / 60);
  if (mins < 60) {
    return mins + ' phút';
  }
  const hours = Math.floor(mins / 60);
  const remainMins = mins % 60;
  return hours + ' giờ ' + remainMins + ' phút';
}

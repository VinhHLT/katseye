// Load dữ liệu GeoJSON

let nodesData = null;
let edgesData = null;
let graphData = null;

async function loadData() {
  try {
    console.log('Đang tải dữ liệu...');
    
    // Load nodes
    const nodesResponse = await fetchWithTimeout(CONFIG.NODES_FILE);
    if (!nodesResponse.ok) throw new Error('Không thể tải nodes.geojson');
    const nodesJson = await nodesResponse.json();
    nodesData = nodesJson.features;
    console.log(`✓ Đã tải ${nodesData.length} nodes`);
    
    // Load edges
    const edgesResponse = await fetchWithTimeout(CONFIG.EDGES_FILE);
    if (!edgesResponse.ok) throw new Error('Không thể tải edges.geojson');
    const edgesJson = await edgesResponse.json();
    edgesData = edgesJson.features;
    console.log(`✓ Đã tải ${edgesData.length} edges`);
    
    // Build graph
    graphData = buildGraph(nodesData, edgesData);
    console.log(`✓ Đã xây dựng graph với ${graphData.graph.size} nodes`);
    
    return { nodesData, edgesData, graphData };
  } catch (error) {
    console.error('Lỗi tải dữ liệu:', error);
    throw error;
  }
}

function getNodesData() {
  return nodesData;
}

function getEdgesData() {
  return edgesData;
}

function getGraphData() {
  return graphData;
}

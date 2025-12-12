// Thuật toán A* tìm đường đi ngắn nhất

class PriorityQueue {
  constructor() {
    this.items = [];
  }
  
  enqueue(item, priority) {
    this.items.push({ item, priority });
    this.items.sort((a, b) => a.priority - b.priority);
  }
  
  dequeue() {
    return this.items.shift()?.item;
  }
  
  isEmpty() {
    return this.items.length === 0;
  }
}

/**
 * Thuật toán A* tìm đường đi ngắn nhất
 * @param {number} startNodeId - ID nút bắt đầu
 * @param {number} endNodeId - ID nút kết thúc
 * @param {Map} graph - Graph dạng adjacency list
 * @param {Map} nodeMap - Map các nodes theo ID
 * @returns {Object} - { path: [nodeIds], distance: meters, edges: [edges] }
 */
function astar(startNodeId, endNodeId, graph, nodeMap) {
  if (!graph.has(startNodeId) || !graph.has(endNodeId)) {
    return null;
  }
  
  // Priority queue: lưu [nodeId, fScore]
  const openSet = new PriorityQueue();
  openSet.enqueue(startNodeId, 0);
  
  // Map lưu node đã đi qua
  const cameFrom = new Map();
  const edgeFrom = new Map(); // Lưu edge đã đi
  
  // g(n): chi phí thực từ start đến n
  const gScore = new Map();
  gScore.set(startNodeId, 0);
  
  // f(n) = g(n) + h(n)
  const fScore = new Map();
  fScore.set(startNodeId, heuristic(startNodeId, endNodeId, nodeMap));
  
  const closedSet = new Set();
  
  while (!openSet.isEmpty()) {
    const current = openSet.dequeue();
    
    if (current === endNodeId) {
      // Tìm thấy đường đi
      return reconstructPath(cameFrom, edgeFrom, current, gScore.get(current));
    }
    
    closedSet.add(current);
    
    const neighbors = graph.get(current) || [];
    
    for (const { node: neighbor, cost, edge } of neighbors) {
      if (closedSet.has(neighbor)) continue;
      
      const tentativeGScore = gScore.get(current) + cost;
      
      if (!gScore.has(neighbor) || tentativeGScore < gScore.get(neighbor)) {
        // Tìm thấy đường tốt hơn đến neighbor
        cameFrom.set(neighbor, current);
        edgeFrom.set(neighbor, edge);
        gScore.set(neighbor, tentativeGScore);
        
        const h = heuristic(neighbor, endNodeId, nodeMap);
        const f = tentativeGScore + h;
        fScore.set(neighbor, f);
        
        openSet.enqueue(neighbor, f);
      }
    }
  }
  
  // Không tìm thấy đường đi
  return null;
}

/**
 * Tái tạo đường đi từ cameFrom map
 */
function reconstructPath(cameFrom, edgeFrom, current, totalDistance) {
  const path = [current];
  const edges = [];
  
  let node = current;
  while (cameFrom.has(node)) {
    const prevNode = cameFrom.get(node);
    path.unshift(prevNode);
    
    // Lấy edge từ prevNode -> node
    if (edgeFrom.has(node)) {
      edges.unshift(edgeFrom.get(node));
    }
    
    node = prevNode;
  }
  
  console.log('reconstructPath:', {
    pathLength: path.length,
    edgesLength: edges.length,
    distance: totalDistance
  });
  
  return {
    path,
    edges,
    distance: totalDistance
  };
}

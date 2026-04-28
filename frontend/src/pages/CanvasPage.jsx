import { useEffect, useRef, useState, useCallback } from 'react';
import { Stage, Layer, Line, Circle, Group, Rect, Text } from 'react-konva';
import {
  MousePointer2, Pencil, Square, ZoomIn, ZoomOut, Maximize2,
  Undo2, Redo2, Trash2, Info,
} from 'lucide-react';
import Layout from '../components/Layout';
import { ToastContainer, showToast } from '../components/ui/Toast';
import { useCanvasState } from '../hooks/useCanvasState';

const SNAP_RADIUS = 12;
const NODE_RADIUS = 6;
const NODE_HOVER_RADIUS = 9;
const FILL_OPACITY = 0.18;
const GRID_SIZE = 20;

function screenToCanvas(pos, stageRef) {
  const stage = stageRef.current;
  if (!stage) return pos;
  const transform = stage.getAbsoluteTransform().copy().invert();
  return transform.point(pos);
}

export default function CanvasPage() {
  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [mouseCanvas, setMouseCanvas] = useState(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef(null);
  const [contextMenu, setContextMenu] = useState(null);

  // Rect preset
  const [rectWidth, setRectWidth] = useState('400');
  const [rectDepth, setRectDepth] = useState('600');

  const { state, dispatch, dispatchDirect, undo, redo, canUndo, canRedo } = useCanvasState();
  const { polygons, activeNodes, mode, selectedId, hoveredNodeIdx, hoveredPolygonId } = state;

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ width: el.offsetWidth, height: el.offsetHeight });
    });
    ro.observe(el);
    setSize({ width: el.offsetWidth, height: el.offsetHeight });
    return () => ro.disconnect();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space') setSpaceDown(true);

      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
      if (e.key === 'Escape') {
        dispatchDirect({ type: 'CANCEL_DRAW' });
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        // Delete selected polygon
        dispatch({ type: 'DELETE_POLYGON', polygonId: selectedId });
        showToast('Polygon deleted', 'success');
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [undo, redo, dispatchDirect, dispatch, selectedId]);

  // Close context menu on click
  useEffect(() => {
    const handler = () => setContextMenu(null);
    window.addEventListener('click', handler);
    return () => window.removeEventListener('click', handler);
  }, []);

  const getCursor = () => {
    if (spaceDown || isPanning) return 'grabbing';
    if (mode === 'draw') return 'crosshair';
    if (hoveredNodeIdx !== null) return 'move';
    return 'default';
  };

  const handleWheel = useCallback((e) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    const oldScale = scale;
    const direction = e.evt.deltaY > 0 ? -1 : 1;
    const newScale = Math.min(5, Math.max(0.1, oldScale * (1 + direction * 0.08)));
    const mousePos = { x: (pointer.x - stagePos.x) / oldScale, y: (pointer.y - stagePos.y) / oldScale };
    const newPos = { x: pointer.x - mousePos.x * newScale, y: pointer.y - mousePos.y * newScale };
    setScale(newScale);
    setStagePos(newPos);
  }, [scale, stagePos]);

  const handleMouseDown = useCallback((e) => {
    setContextMenu(null);
    const isMiddle = e.evt.button === 1;
    if (isMiddle || spaceDown) {
      setIsPanning(true);
      panStart.current = { x: e.evt.clientX - stagePos.x, y: e.evt.clientY - stagePos.y };
      return;
    }
  }, [spaceDown, stagePos]);

  const handleMouseMove = useCallback((e) => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    const canvasPoint = screenToCanvas(pointer, stageRef);
    setMouseCanvas(canvasPoint);

    if (isPanning && panStart.current) {
      setStagePos({ x: e.evt.clientX - panStart.current.x, y: e.evt.clientY - panStart.current.y });
    }
  }, [isPanning]);

  const handleMouseUp = useCallback((e) => {
    if (isPanning) {
      setIsPanning(false);
      panStart.current = null;
    }
  }, [isPanning]);

  const handleStageClick = useCallback((e) => {
    if (isPanning) return;
    if (e.evt.button !== 0) return;
    if (spaceDown) return;
    if (mode !== 'draw') {
      dispatchDirect({ type: 'SET_SELECTED', id: null });
      return;
    }

    const stage = stageRef.current;
    const pointer = stage.getPointerPosition();
    const pt = screenToCanvas(pointer, stageRef);

    // Snap to first node?
    if (activeNodes.length >= 3) {
      const first = activeNodes[0];
      const dx = pt.x - first.x;
      const dy = pt.y - first.y;
      if (Math.sqrt(dx * dx + dy * dy) < SNAP_RADIUS / scale) {
        dispatch({ type: 'CLOSE_POLYGON' });
        showToast('Polygon closed', 'success');
        return;
      }
    }

    dispatch({ type: 'ADD_DRAW_NODE', point: { x: pt.x, y: pt.y } });
  }, [isPanning, spaceDown, mode, activeNodes, scale, dispatch, dispatchDirect]);

  const handleNodeDragMove = useCallback((polygonId, nodeIdx, e) => {
    const pos = e.target.position();
    dispatch({ type: 'MOVE_NODE', polygonId, nodeIdx, x: pos.x, y: pos.y });
  }, [dispatch]);

  const handleNodeRightClick = useCallback((polygonId, nodeIdx, e) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    const pointer = stage.getPointerPosition();
    setContextMenu({ polygonId, nodeIdx, x: pointer.x, y: pointer.y, type: 'node' });
  }, []);

  const handlePolygonRightClick = useCallback((polygonId, e) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    const pointer = stage.getPointerPosition();
    setContextMenu({ polygonId, x: pointer.x, y: pointer.y, type: 'polygon' });
  }, []);

  const fitToView = useCallback(() => {
    if (!polygons.length && !activeNodes.length) return;
    const allNodes = [
      ...polygons.flatMap(p => p.nodes),
      ...activeNodes,
    ];
    if (!allNodes.length) return;
    const xs = allNodes.map(n => n.x);
    const ys = allNodes.map(n => n.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const padding = 80;
    const fitScaleX = (size.width - padding * 2) / (maxX - minX || 1);
    const fitScaleY = (size.height - padding * 2) / (maxY - minY || 1);
    const newScale = Math.min(fitScaleX, fitScaleY, 4);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setScale(newScale);
    setStagePos({ x: size.width / 2 - cx * newScale, y: size.height / 2 - cy * newScale });
  }, [polygons, activeNodes, size]);

  const addRect = useCallback(() => {
    const w = parseFloat(rectWidth);
    const d = parseFloat(rectDepth);
    if (!w || !d || w <= 0 || d <= 0) {
      showToast('Enter valid width and depth values', 'error');
      return;
    }
    const cx = (size.width / 2 - stagePos.x) / scale;
    const cy = (size.height / 2 - stagePos.y) / scale;
    const hw = w / 2, hd = d / 2;
    const nodes = [
      { x: cx - hw, y: cy - hd },
      { x: cx + hw, y: cy - hd },
      { x: cx + hw, y: cy + hd },
      { x: cx - hw, y: cy + hd },
    ];
    dispatch({ type: 'ADD_RECT_POLYGON', nodes });
    showToast(`Rectangle ${w}×${d} added`, 'success');
  }, [rectWidth, rectDepth, size, stagePos, scale, dispatch]);

  // Draw guide line from last node to mouse
  const guidePoints = (mode === 'draw' && activeNodes.length > 0 && mouseCanvas)
    ? [activeNodes[activeNodes.length - 1].x, activeNodes[activeNodes.length - 1].y, mouseCanvas.x, mouseCanvas.y]
    : null;

  const polyColors = ['#2563EB', '#7C3AED', '#0891B2', '#059669', '#D97706'];
  const getColor = (id) => {
    const idx = polygons.findIndex(p => p.id === id);
    return polyColors[idx % polyColors.length];
  };

  return (
    <Layout>
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Toolbar */}
        <div className="bg-white border-b border-gray-200 px-4 py-2 flex items-center gap-2 flex-wrap">
          {/* Mode buttons */}
          <div className="flex items-center gap-1 border border-gray-200 rounded-lg p-0.5">
            <ToolBtn
              active={mode === 'select'}
              onClick={() => dispatchDirect({ type: 'SET_MODE', mode: 'select' })}
              title="Select (V)"
            >
              <MousePointer2 className="w-4 h-4" />
            </ToolBtn>
            <ToolBtn
              active={mode === 'draw'}
              onClick={() => dispatchDirect({ type: 'SET_MODE', mode: 'draw' })}
              title="Draw polygon (D)"
            >
              <Pencil className="w-4 h-4" />
            </ToolBtn>
          </div>

          <div className="w-px h-6 bg-gray-200" />

          {/* Rect preset */}
          <div className="flex items-center gap-1.5">
            <Square className="w-4 h-4 text-gray-400" />
            <span className="text-xs text-gray-500 font-medium">Rect:</span>
            <input
              type="number"
              value={rectWidth}
              onChange={e => setRectWidth(e.target.value)}
              className="w-16 px-2 py-1 text-xs border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary-500"
              placeholder="W"
            />
            <span className="text-xs text-gray-400">×</span>
            <input
              type="number"
              value={rectDepth}
              onChange={e => setRectDepth(e.target.value)}
              className="w-16 px-2 py-1 text-xs border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary-500"
              placeholder="D"
            />
            <button
              onClick={addRect}
              className="px-2.5 py-1 bg-primary-600 text-white text-xs font-medium rounded-md hover:bg-primary-700 transition-colors"
            >
              Add
            </button>
          </div>

          <div className="w-px h-6 bg-gray-200" />

          {/* Undo / Redo */}
          <ToolBtn onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">
            <Undo2 className="w-4 h-4" />
          </ToolBtn>
          <ToolBtn onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">
            <Redo2 className="w-4 h-4" />
          </ToolBtn>

          <div className="w-px h-6 bg-gray-200" />

          {/* Zoom */}
          <ToolBtn onClick={() => setScale(s => Math.min(5, s * 1.2))} title="Zoom In">
            <ZoomIn className="w-4 h-4" />
          </ToolBtn>
          <span className="text-xs text-gray-500 tabular-nums w-10 text-center">
            {Math.round(scale * 100)}%
          </span>
          <ToolBtn onClick={() => setScale(s => Math.max(0.1, s / 1.2))} title="Zoom Out">
            <ZoomOut className="w-4 h-4" />
          </ToolBtn>
          <ToolBtn onClick={fitToView} title="Fit to View">
            <Maximize2 className="w-4 h-4" />
          </ToolBtn>

          {selectedId && (
            <>
              <div className="w-px h-6 bg-gray-200" />
              <ToolBtn
                onClick={() => { dispatch({ type: 'DELETE_POLYGON', polygonId: selectedId }); showToast('Deleted', 'success'); }}
                title="Delete selected"
                danger
              >
                <Trash2 className="w-4 h-4" />
              </ToolBtn>
            </>
          )}

          <div className="ml-auto flex items-center gap-1.5 text-xs text-gray-400">
            <Info className="w-3.5 h-3.5" />
            <span>
              {mode === 'draw'
                ? activeNodes.length < 3
                  ? `Place node ${activeNodes.length + 1} (need 3+) — Esc to cancel`
                  : `Click first node to close — Esc to cancel`
                : 'Click polygon or node to select — scroll to zoom — Space+drag to pan'}
            </span>
          </div>
        </div>

        {/* Canvas */}
        <div ref={containerRef} className="flex-1 relative overflow-hidden bg-gray-100">
          <Stage
            ref={stageRef}
            width={size.width}
            height={size.height}
            scaleX={scale}
            scaleY={scale}
            x={stagePos.x}
            y={stagePos.y}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onClick={handleStageClick}
            style={{ cursor: getCursor() }}
          >
            {/* Grid layer */}
            <Layer listening={false}>
              <GridLayer size={size} stagePos={stagePos} scale={scale} gridSize={GRID_SIZE} />
            </Layer>

            {/* Polygons layer */}
            <Layer>
              {polygons.map((poly) => {
                const color = getColor(poly.id);
                const flatPoints = poly.nodes.flatMap(n => [n.x, n.y]);
                const isSelected = selectedId === poly.id;
                return (
                  <Group key={poly.id}>
                    {/* Fill */}
                    <Line
                      points={flatPoints}
                      closed
                      fill={color + (isSelected ? '33' : '22')}
                      stroke={color}
                      strokeWidth={(isSelected ? 2.5 : 1.5) / scale}
                      dash={poly.isVoid ? [6 / scale, 3 / scale] : undefined}
                      onClick={(e) => {
                        if (mode === 'select') {
                          e.cancelBubble = true;
                          dispatchDirect({ type: 'SET_SELECTED', id: poly.id });
                        }
                      }}
                      onContextMenu={(e) => handlePolygonRightClick(poly.id, e)}
                      hitStrokeWidth={8 / scale}
                    />
                    {/* Nodes */}
                    {poly.nodes.map((node, ni) => {
                      const isHovered = hoveredPolygonId === poly.id && hoveredNodeIdx === ni;
                      return (
                        <Circle
                          key={ni}
                          x={node.x}
                          y={node.y}
                          radius={(isHovered ? NODE_HOVER_RADIUS : NODE_RADIUS) / scale}
                          fill={isHovered ? '#fff' : color}
                          stroke={color}
                          strokeWidth={2 / scale}
                          draggable={mode === 'select'}
                          onMouseEnter={() => dispatchDirect({ type: 'SET_HOVERED_NODE', idx: ni, polygonId: poly.id })}
                          onMouseLeave={() => dispatchDirect({ type: 'CLEAR_HOVERED' })}
                          onDragMove={(e) => handleNodeDragMove(poly.id, ni, e)}
                          onContextMenu={(e) => handleNodeRightClick(poly.id, ni, e)}
                          onClick={(e) => { e.cancelBubble = true; dispatchDirect({ type: 'SET_SELECTED', id: poly.id }); }}
                        />
                      );
                    })}
                    {/* Area label */}
                    {isSelected && (
                      <Text
                        x={centroid(poly.nodes).x}
                        y={centroid(poly.nodes).y}
                        text={`${shoelace(poly.nodes).toFixed(0)} px²`}
                        fontSize={12 / scale}
                        fill={color}
                        offsetX={20}
                        offsetY={8}
                        listening={false}
                      />
                    )}
                  </Group>
                );
              })}

              {/* Active draw nodes */}
              {activeNodes.length > 0 && (
                <Group>
                  {activeNodes.length >= 2 && (
                    <Line
                      points={activeNodes.flatMap(n => [n.x, n.y])}
                      stroke="#6366F1"
                      strokeWidth={2 / scale}
                      listening={false}
                    />
                  )}
                  {guidePoints && (
                    <Line
                      points={guidePoints}
                      stroke="#6366F1"
                      strokeWidth={1.5 / scale}
                      dash={[5 / scale, 3 / scale]}
                      listening={false}
                    />
                  )}
                  {activeNodes.map((node, ni) => {
                    const isFirst = ni === 0;
                    const canClose = activeNodes.length >= 3;
                    return (
                      <Circle
                        key={ni}
                        x={node.x}
                        y={node.y}
                        radius={(isFirst && canClose ? NODE_HOVER_RADIUS : NODE_RADIUS) / scale}
                        fill={isFirst && canClose ? '#6366F1' : '#fff'}
                        stroke="#6366F1"
                        strokeWidth={2 / scale}
                        listening={false}
                      />
                    );
                  })}
                </Group>
              )}
            </Layer>
          </Stage>

          {/* Context menu */}
          {contextMenu && (
            <div
              className="absolute z-40 bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[140px]"
              style={{ left: contextMenu.x, top: contextMenu.y }}
              onClick={e => e.stopPropagation()}
            >
              {contextMenu.type === 'node' && (
                <button
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                  onClick={() => {
                    dispatch({ type: 'DELETE_NODE', polygonId: contextMenu.polygonId, nodeIdx: contextMenu.nodeIdx });
                    setContextMenu(null);
                    showToast('Node removed', 'success');
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove node
                </button>
              )}
              {contextMenu.type === 'polygon' && (
                <>
                  <button
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                    onClick={() => {
                      dispatchDirect({ type: 'SET_SELECTED', id: contextMenu.polygonId });
                      setContextMenu(null);
                    }}
                  >
                    Select
                  </button>
                  <button
                    className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                    onClick={() => {
                      dispatch({ type: 'DELETE_POLYGON', polygonId: contextMenu.polygonId });
                      setContextMenu(null);
                      showToast('Polygon deleted', 'success');
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete polygon
                  </button>
                </>
              )}
            </div>
          )}

          {/* Empty state hint */}
          {polygons.length === 0 && mode === 'select' && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary-50 flex items-center justify-center">
                  <Pencil className="w-7 h-7 text-primary-400" />
                </div>
                <p className="text-sm font-medium text-gray-600">No sections yet</p>
                <p className="text-xs text-gray-400 mt-1">Select the Draw tool or add a Rectangle preset</p>
              </div>
            </div>
          )}
        </div>

        {/* Status bar */}
        <div className="bg-white border-t border-gray-200 px-4 py-1.5 flex items-center gap-4 text-xs text-gray-500">
          <span>{polygons.length} polygon{polygons.length !== 1 ? 's' : ''}</span>
          {mouseCanvas && (
            <span>x: {mouseCanvas.x.toFixed(1)}, y: {mouseCanvas.y.toFixed(1)}</span>
          )}
          {selectedId && (
            <span className="text-primary-600 font-medium">
              Selected: {polygons.find(p => p.id === selectedId)?.nodes.length ?? 0} nodes
            </span>
          )}
          <span className="ml-auto">Scroll = zoom · Space+drag = pan · Del = delete selected</span>
        </div>
      </div>
      <ToastContainer />
    </Layout>
  );
}

/* ---- Toolbar button helper ---- */
function ToolBtn({ children, active, onClick, disabled, title, danger }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`p-1.5 rounded-md transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${
        danger
          ? 'text-red-500 hover:bg-red-50'
          : active
          ? 'bg-primary-100 text-primary-700'
          : 'text-gray-600 hover:bg-gray-100'
      }`}
    >
      {children}
    </button>
  );
}

/* ---- Grid rendered via canvas rects (lightweight) ---- */
function GridLayer({ size, stagePos, scale, gridSize }) {
  const startX = Math.floor(-stagePos.x / scale / gridSize) * gridSize;
  const startY = Math.floor(-stagePos.y / scale / gridSize) * gridSize;
  const cols = Math.ceil(size.width / scale / gridSize) + 2;
  const rows = Math.ceil(size.height / scale / gridSize) + 2;

  const lines = [];
  for (let c = 0; c <= cols; c++) {
    const x = startX + c * gridSize;
    lines.push(
      <Line
        key={`v${c}`}
        points={[x, startY, x, startY + rows * gridSize]}
        stroke="#e5e7eb"
        strokeWidth={0.5 / scale}
        listening={false}
      />
    );
  }
  for (let r = 0; r <= rows; r++) {
    const y = startY + r * gridSize;
    lines.push(
      <Line
        key={`h${r}`}
        points={[startX, y, startX + cols * gridSize, y]}
        stroke="#e5e7eb"
        strokeWidth={0.5 / scale}
        listening={false}
      />
    );
  }
  return <>{lines}</>;
}

/* ---- Geometry helpers ---- */
function centroid(nodes) {
  const n = nodes.length;
  return {
    x: nodes.reduce((s, p) => s + p.x, 0) / n,
    y: nodes.reduce((s, p) => s + p.y, 0) / n,
  };
}

function shoelace(nodes) {
  let area = 0;
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += nodes[i].x * nodes[j].y;
    area -= nodes[j].x * nodes[i].y;
  }
  return Math.abs(area) / 2;
}

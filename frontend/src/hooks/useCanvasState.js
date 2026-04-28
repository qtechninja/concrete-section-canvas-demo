import { useReducer, useCallback } from 'react';

const INITIAL = {
  polygons: [],
  activeNodes: [],   // nodes being placed in draw mode
  mode: 'select',    // 'select' | 'draw'
  selectedId: null,
  hoveredNodeIdx: null,
  hoveredPolygonId: null,
};

function reducer(state, action) {
  switch (action.type) {
    case 'SET_MODE':
      return { ...state, mode: action.mode, activeNodes: [], selectedId: null };

    case 'ADD_DRAW_NODE':
      return { ...state, activeNodes: [...state.activeNodes, action.point] };

    case 'CLOSE_POLYGON': {
      if (state.activeNodes.length < 3) return { ...state, activeNodes: [], mode: 'select' };
      const poly = {
        id: Date.now().toString(),
        type: action.polyType || 'solid',
        nodes: state.activeNodes,
        isVoid: action.isVoid || false,
      };
      return {
        ...state,
        polygons: [...state.polygons, poly],
        activeNodes: [],
        mode: 'select',
        selectedId: poly.id,
      };
    }

    case 'CANCEL_DRAW':
      return { ...state, activeNodes: [], mode: 'select' };

    case 'MOVE_NODE': {
      const polygons = state.polygons.map(p =>
        p.id !== action.polygonId ? p : {
          ...p,
          nodes: p.nodes.map((n, i) =>
            i !== action.nodeIdx ? n : { ...n, x: action.x, y: action.y }
          ),
        }
      );
      return { ...state, polygons };
    }

    case 'DELETE_NODE': {
      const polygons = state.polygons.map(p => {
        if (p.id !== action.polygonId) return p;
        const nodes = p.nodes.filter((_, i) => i !== action.nodeIdx);
        if (nodes.length < 3) return null;
        return { ...p, nodes };
      }).filter(Boolean);
      return { ...state, polygons };
    }

    case 'DELETE_POLYGON': {
      const polygons = state.polygons.filter(p => p.id !== action.polygonId);
      return { ...state, polygons, selectedId: state.selectedId === action.polygonId ? null : state.selectedId };
    }

    case 'ADD_RECT_POLYGON': {
      const poly = {
        id: Date.now().toString(),
        type: 'solid',
        nodes: action.nodes,
        isVoid: false,
      };
      return { ...state, polygons: [...state.polygons, poly], selectedId: poly.id };
    }

    case 'SET_SELECTED':
      return { ...state, selectedId: action.id };

    case 'SET_HOVERED_NODE':
      return { ...state, hoveredNodeIdx: action.idx, hoveredPolygonId: action.polygonId };

    case 'CLEAR_HOVERED':
      return { ...state, hoveredNodeIdx: null, hoveredPolygonId: null };

    case 'RESTORE':
      return { ...action.snapshot };

    default:
      return state;
  }
}

export function useCanvasState() {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const [history, setHistory] = useReducer((h, action) => {
    if (action.type === 'push') return { past: [...h.past, action.snapshot], future: [] };
    if (action.type === 'undo' && h.past.length > 0) {
      const past = h.past.slice(0, -1);
      return { past, future: [h.past[h.past.length - 1], ...h.future] };
    }
    if (action.type === 'redo' && h.future.length > 0) {
      const [next, ...future] = h.future;
      return { past: [...h.past, next], future };
    }
    return h;
  }, { past: [], future: [] });

  const dispatchWithHistory = useCallback((action) => {
    const snapshotActions = ['CLOSE_POLYGON', 'MOVE_NODE', 'DELETE_NODE', 'DELETE_POLYGON', 'ADD_RECT_POLYGON'];
    if (snapshotActions.includes(action.type)) {
      setHistory({ type: 'push', snapshot: { ...state, mode: 'select', activeNodes: [] } });
    }
    dispatch(action);
  }, [state]);

  const undo = useCallback(() => {
    if (history.past.length === 0) return;
    const snapshot = history.past[history.past.length - 1];
    setHistory({ type: 'undo' });
    dispatch({ type: 'RESTORE', snapshot });
  }, [history]);

  const redo = useCallback(() => {
    if (history.future.length === 0) return;
    const snapshot = history.future[0];
    setHistory({ type: 'redo' });
    dispatch({ type: 'RESTORE', snapshot });
  }, [history]);

  return {
    state,
    dispatch: dispatchWithHistory,
    dispatchDirect: dispatch,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}

# MVP Plan: Concrete Section Canvas Demo

## Description
Interactive 2D canvas demo built with React + Konva.js demonstrating custom polygon drawing, node editing, and zoom/pan controls — covering Milestone 1 scope exactly.

## Tech Stack
- **frontend**: React + Vite + TypeScript + Konva.js + Tailwind CSS
- **backend**: None (frontend-only per spec)
- **database**: None (state managed in-component)
- **testing**: None

## Features
1. Custom polygon drawing — click canvas to place nodes, click first node to close and fill the section
2. Node manipulation — drag nodes to reposition, hover highlight + Delete key or right-click to remove
3. Canvas controls — scroll to zoom, middle-click/space+drag to pan, Fit to View button recenters geometry
4. Rectangle preset — width/depth parameter inputs auto-generate a section polygon on the canvas
5. Undo/redo — Ctrl+Z / Ctrl+Y with full history stack, Escape cancels active draw operation

## Pages
- Canvas Demo

## API Endpoints


## Data Models
### SectionPolygon
Fields: id, type, nodes, isVoid

### Point
Fields: id, x, y

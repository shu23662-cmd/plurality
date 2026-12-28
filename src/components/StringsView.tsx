import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Link2, RotateCcw, Search, X } from 'lucide-react';
import {
  DiaryPage,
  GraphEdge,
  GraphNode,
  GraphNodeKind,
  NoteItem,
  PalaceObject,
  RoomId,
  WorkspaceMode,
} from '../types/plurality';
import { PALACE_ROOMS } from '../lib/constants';
import { extractWikiLinkTitles } from '../lib/vaultService';
import { COLOR_THEMES, usePreferences } from '../lib/preferences';

interface StringsViewProps {
  notes: NoteItem[];
  diaryPages: DiaryPage[];
  palaceObjects: PalaceObject[];
  onConnectNotes: (sourceNoteId: string, targetNoteId: string) => Promise<void>;
  onConnectDiaryToNote: (pageId: string, noteId: string) => Promise<void>;
  onJumpToMode: (
    mode: WorkspaceMode,
    context?: { noteId?: string; pageId?: string; roomId?: RoomId },
  ) => void;
}

interface SimNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned?: boolean;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 200;
  const g = parseInt(clean.slice(2, 4), 16) || 164;
  const b = parseInt(clean.slice(4, 6), 16) || 92;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function StringsView({
  notes,
  diaryPages,
  palaceObjects,
  onConnectNotes,
  onConnectDiaryToNote,
  onJumpToMode,
}: StringsViewProps) {
  const { resolvedDark, theme } = usePreferences();
  const accentHex = useMemo(() => {
    const found = COLOR_THEMES.find((t) => t.id === theme) || COLOR_THEMES[0];
    return resolvedDark ? found.swatchDark : found.swatchLight;
  }, [resolvedDark, theme]);

  const diaryHex = resolvedDark ? '#DE8F80' : '#B84A39';
  const roomHex = resolvedDark ? '#7CC2AE' : '#22745E';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [showNotes, setShowNotes] = useState(true);
  const [showDiary, setShowDiary] = useState(true);
  const [showRooms, setShowRooms] = useState(true);
  const [search, setSearch] = useState('');
  const [linkMode, setLinkMode] = useState(false);
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const { nodes: rawNodes, edges: rawEdges } = useMemo(() => {
    const nodeMap = new Map<string, GraphNode>();
    const edges: GraphEdge[] = [];
    const edgeSet = new Set<string>();

    const addEdge = (a: string, b: string, kind: GraphEdge['kind']) => {
      if (a === b) return;
      if (!nodeMap.has(a) || !nodeMap.has(b)) return;
      const key = a < b ? `${a}::${b}::${kind}` : `${b}::${a}::${kind}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      edges.push({ id: key, source: a, target: b, kind });
    };

    const noteTitleToId = new Map<string, string>();
    notes.forEach((n) => noteTitleToId.set(n.title.trim().toLowerCase(), n.id));

    if (showNotes) {
      notes.forEach((n) => {
        nodeMap.set(`note:${n.id}`, {
          id: `note:${n.id}`,
          kind: 'note',
          label: n.title,
          refId: n.id,
          subtitle: n.folder || 'Inbox',
          color: accentHex,
          degree: 0,
        });
      });
    }

    if (showDiary) {
      diaryPages.forEach((p) => {
        nodeMap.set(`diary:${p.id}`, {
          id: `diary:${p.id}`,
          kind: 'diary',
          label: p.title || `Spread ${p.pageNumber}`,
          refId: p.id,
          subtitle: `Diary · ${p.dateLabel || `Page ${p.pageNumber}`}`,
          color: diaryHex,
          degree: 0,
        });
      });
    }

    if (showRooms) {
      PALACE_ROOMS.forEach((r) => {
        nodeMap.set(`room:${r.id}`, {
          id: `room:${r.id}`,
          kind: 'room',
          label: r.name,
          refId: r.id,
          subtitle: 'Memory Palace Room',
          color: roomHex,
          degree: 0,
        });
      });
    }

    if (showNotes) {
      notes.forEach((n) => {
        n.linkedNoteIds.forEach((tid) => addEdge(`note:${n.id}`, `note:${tid}`, 'note-link'));
        extractWikiLinkTitles(n.content).forEach((t) => {
          const tid = noteTitleToId.get(t.toLowerCase());
          if (tid) addEdge(`note:${n.id}`, `note:${tid}`, 'note-link');
        });
      });
    }

    if (showDiary && showNotes) {
      diaryPages.forEach((p) => {
        p.linkedNoteIds.forEach((tid) => addEdge(`diary:${p.id}`, `note:${tid}`, 'diary-link'));
        extractWikiLinkTitles(`${p.leftText}\n${p.rightText}`).forEach((t) => {
          const tid = noteTitleToId.get(t.toLowerCase());
          if (tid) addEdge(`diary:${p.id}`, `note:${tid}`, 'diary-link');
        });
      });
    }

    if (showRooms && showNotes) {
      palaceObjects.forEach((obj) => {
        addEdge(`room:${obj.roomId}`, `note:${obj.noteId}`, 'palace-link');
      });
    }

    edges.forEach((e) => {
      const s = nodeMap.get(e.source);
      const t = nodeMap.get(e.target);
      if (s) s.degree += 1;
      if (t) t.degree += 1;
    });

    return { nodes: Array.from(nodeMap.values()), edges };
  }, [notes, diaryPages, palaceObjects, showNotes, showDiary, showRooms, accentHex, diaryHex, roomHex]);

  const simNodesRef = useRef<SimNode[]>([]);
  const simEdgesRef = useRef<GraphEdge[]>([]);
  const viewRef = useRef({ panX: 0, panY: 0, zoom: 1 });
  const dragRef = useRef<{
    type: 'node' | 'pan' | null;
    nodeId: string | null;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({ type: null, nodeId: null, lastX: 0, lastY: 0, moved: false });

  useEffect(() => {
    const prevMap = new Map(simNodesRef.current.map((n) => [n.id, n]));
    const count = rawNodes.length;
    const nextNodes: SimNode[] = rawNodes.map((n, i) => {
      const existing = prevMap.get(n.id);
      if (existing) {
        return { ...existing, ...n };
      }
      const angle = (i / Math.max(1, count)) * Math.PI * 2;
      const radius = n.kind === 'room' ? 240 : n.kind === 'diary' ? 160 : 95 + (i % 3) * 42;
      return {
        ...n,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
      };
    });
    simNodesRef.current = nextNodes;
    simEdgesRef.current = rawEdges;
  }, [rawNodes, rawEdges]);

  const stateRef = useRef({
    search,
    hoveredNodeId,
    selectedNodeId,
    linkMode,
    linkSourceId,
    resolvedDark,
    accentHex,
    diaryHex,
    roomHex,
  });
  stateRef.current = {
    search,
    hoveredNodeId,
    selectedNodeId,
    linkMode,
    linkSourceId,
    resolvedDark,
    accentHex,
    diaryHex,
    roomHex,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 800;
    let height = 600;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(300, rect.width);
      height = Math.max(240, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    const renderFrame = () => {
      const nodes = simNodesRef.current;
      const edges = simEdgesRef.current;
      const { panX, panY, zoom } = viewRef.current;
      const {
        search: qRaw,
        hoveredNodeId: hoverId,
        selectedNodeId: selId,
        linkSourceId: srcId,
        resolvedDark: isDark,
        accentHex: accent,
        diaryHex: dColor,
        roomHex: rColor,
      } = stateRef.current;
      const q = qRaw.trim().toLowerCase();

      const byId = new Map(nodes.map((n) => [n.id, n]));
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!a.pinned) {
          a.vx += -a.x * 0.0022;
          a.vy += -a.y * 0.0022;
        }
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy + 25;
          const force = 2600 / distSq;
          const dist = Math.sqrt(distSq);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (!a.pinned) {
            a.vx -= fx;
            a.vy -= fy;
          }
          if (!b.pinned) {
            b.vx += fx;
            b.vy += fy;
          }
        }
      }

      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const restLen = e.kind === 'palace-link' ? 145 : e.kind === 'diary-link' ? 125 : 110;
        const pull = (dist - restLen) * 0.015;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        if (!a.pinned) {
          a.vx += fx;
          a.vy += fy;
        }
        if (!b.pinned) {
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.pinned) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx *= 0.84;
        n.vy *= 0.84;
        n.x += n.vx;
        n.y += n.vy;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = isDark ? '#0C0D11' : '#F3F4F8';
      ctx.fillRect(0, 0, width, height);

      const step = 48 * zoom;
      if (step >= 18) {
        ctx.fillStyle = hexToRgba(accent, isDark ? 0.09 : 0.14);
        const ox = (((width / 2 + panX) % step) + step) % step;
        const oy = (((height / 2 + panY) % step) + step) % step;
        for (let gx = ox; gx < width; gx += step) {
          for (let gy = oy; gy < height; gy += step) {
            ctx.fillRect(gx, gy, 1.5, 1.5);
          }
        }
      }

      ctx.translate(width / 2 + panX, height / 2 + panY);
      ctx.scale(zoom, zoom);

      const focusId = hoverId || selId || srcId;
      const connectedSet = new Set<string>();
      if (focusId) {
        connectedSet.add(focusId);
        edges.forEach((e) => {
          if (e.source === focusId) connectedSet.add(e.target);
          if (e.target === focusId) connectedSet.add(e.source);
        });
      }

      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;

        const isHighlighted = focusId ? e.source === focusId || e.target === focusId : false;
        const dim = focusId && !isHighlighted;

        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const bend = Math.min(28, len * 0.14);
        const cx = mx - (dy / len) * bend;
        const cy = my + (dx / len) * bend;

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);

        const baseHex = e.kind === 'note-link' ? accent : e.kind === 'diary-link' ? dColor : rColor;
        ctx.strokeStyle = hexToRgba(
          baseHex,
          dim ? 0.08 : isHighlighted ? 0.92 : isDark ? 0.36 : 0.42,
        );
        ctx.lineWidth = isHighlighted ? 2.2 : 1.2;
        ctx.stroke();
      }

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const matchesSearch =
          !q || n.label.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q);
        const isFocus = n.id === focusId;
        const isNear = !focusId || connectedSet.has(n.id);
        const alpha = (!matchesSearch ? 0.2 : 1) * (isNear ? 1 : 0.25);

        const baseR = n.kind === 'room' ? 11.5 : n.kind === 'diary' ? 8.5 : 6.5;
        const radius = baseR + Math.min(7, n.degree * 1.15);

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isFocus || n.id === srcId) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, radius + 7, 0, Math.PI * 2);
          ctx.strokeStyle = n.id === srcId ? accent : n.color;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        ctx.beginPath();
        if (n.kind === 'room') {
          const s = radius * 1.1;
          ctx.moveTo(n.x, n.y - s);
          ctx.lineTo(n.x + s, n.y);
          ctx.lineTo(n.x, n.y + s);
          ctx.lineTo(n.x - s, n.y);
          ctx.closePath();
        } else if (n.kind === 'diary') {
          const s = radius * 0.9;
          ctx.rect(n.x - s, n.y - s, s * 2, s * 2);
        } else {
          ctx.arc(n.x, n.y, radius, 0, Math.PI * 2);
        }
        ctx.fillStyle = isDark ? '#14161C' : '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = isFocus ? 2.4 : 1.85;
        ctx.strokeStyle = n.color;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(n.x, n.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.fill();

        ctx.font =
          n.kind === 'room'
            ? '600 12px "Plus Jakarta Sans", system-ui, sans-serif'
            : '500 11.5px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = isDark
          ? isFocus
            ? '#ECEEF4'
            : 'rgba(236,238,244,0.84)'
          : isFocus
            ? '#15171E'
            : 'rgba(21,23,30,0.82)';
        const labelText = n.label.length > 26 ? `${n.label.slice(0, 25)}…` : n.label;
        ctx.fillText(labelText, n.x, n.y + radius + 7);

        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const { panX, panY, zoom } = viewRef.current;
    return {
      x: (sx - rect.width / 2 - panX) / zoom,
      y: (sy - rect.height / 2 - panY) / zoom,
    };
  };

  const hitTest = (clientX: number, clientY: number): SimNode | null => {
    const p = screenToWorld(clientX, clientY);
    const nodes = simNodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r = (n.kind === 'room' ? 14 : 11) + Math.min(8, n.degree * 1.15);
      const dx = p.x - n.x;
      const dy = p.y - n.y;
      if (dx * dx + dy * dy <= (r + 5) * (r + 5)) {
        return n;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (hit) {
      hit.pinned = true;
      dragRef.current = {
        type: 'node',
        nodeId: hit.id,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    } else {
      dragRef.current = {
        type: 'pan',
        nodeId: null,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag.type) {
      const hit = hitTest(e.clientX, e.clientY);
      setHoveredNodeId(hit ? hit.id : null);
      e.currentTarget.style.cursor = hit ? 'pointer' : 'grab';
      return;
    }

    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    if (drag.type === 'pan') {
      viewRef.current.panX += dx;
      viewRef.current.panY += dy;
    } else if (drag.type === 'node' && drag.nodeId) {
      const p = screenToWorld(e.clientX, e.clientY);
      const n = simNodesRef.current.find((x) => x.id === drag.nodeId);
      if (n) {
        n.x = p.x;
        n.y = p.y;
      }
    }
  };

  const handlePointerUp = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.nodeId) {
      const n = simNodesRef.current.find((x) => x.id === drag.nodeId);
      if (n) n.pinned = false;
    }
    const wasClick = !drag.moved;
    const clickedId = drag.nodeId;
    dragRef.current = { type: null, nodeId: null, lastX: 0, lastY: 0, moved: false };
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!wasClick) return;
    if (!clickedId) {
      setSelectedNodeId(null);
      if (linkMode) setLinkSourceId(null);
      return;
    }

    if (linkMode) {
      if (!linkSourceId) {
        setLinkSourceId(clickedId);
      } else if (linkSourceId === clickedId) {
        setLinkSourceId(null);
      } else {
        const a = rawNodes.find((n) => n.id === linkSourceId);
        const b = rawNodes.find((n) => n.id === clickedId);
        if (a && b) {
          if (a.kind === 'note' && b.kind === 'note') {
            await onConnectNotes(a.refId, b.refId);
          } else if (a.kind === 'diary' && b.kind === 'note') {
            await onConnectDiaryToNote(a.refId, b.refId);
          } else if (a.kind === 'note' && b.kind === 'diary') {
            await onConnectDiaryToNote(b.refId, a.refId);
          }
        }
        setLinkSourceId(null);
      }
      return;
    }

    setSelectedNodeId(clickedId);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    viewRef.current.zoom = Math.max(0.42, Math.min(2.4, viewRef.current.zoom * factor));
  };

  const selectedNode = rawNodes.find((n) => n.id === selectedNodeId) || null;
  const connectedNodes = useMemo(() => {
    if (!selectedNode) return [];
    const ids = new Set<string>();
    rawEdges.forEach((e) => {
      if (e.source === selectedNode.id) ids.add(e.target);
      if (e.target === selectedNode.id) ids.add(e.source);
    });
    return rawNodes.filter((n) => ids.has(n.id));
  }, [rawNodes, rawEdges, selectedNode]);

  const handleResetView = () => {
    viewRef.current = { panX: 0, panY: 0, zoom: 1 };
  };

  const openSelected = (node: GraphNode) => {
    if (node.kind === 'note') onJumpToMode('notes', { noteId: node.refId });
    else if (node.kind === 'diary') onJumpToMode('diary', { pageId: node.refId });
    else onJumpToMode('palace', { roomId: node.refId as RoomId });
  };

  const kindToggle = (
    kind: GraphNodeKind,
    active: boolean,
    label: string,
    color: string,
    toggle: () => void,
  ) => (
    <button
      key={kind}
      type="button"
      onClick={toggle}
      className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
        active
          ? 'bg-[var(--surface-container)] text-[var(--text-primary)]'
          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
      }`}
    >
      <span
        className="inline-block h-2 w-2"
        style={{
          backgroundColor: active ? color : 'transparent',
          border: `1.5px solid ${color}`,
          borderRadius: kind === 'note' ? '9999px' : '2px',
          transform: kind === 'room' ? 'rotate(45deg)' : undefined,
        }}
      />
      <span>{label}</span>
    </button>
  );

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[var(--app-bg)]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => void handlePointerUp(e)}
        onPointerCancel={(e) => {
          const drag = dragRef.current;
          if (drag.nodeId) {
            const n = simNodesRef.current.find((x) => x.id === drag.nodeId);
            if (n) n.pinned = false;
          }
          dragRef.current = { type: null, nodeId: null, lastX: 0, lastY: 0, moved: false };
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onWheel={handleWheel}
        className="block h-full w-full touch-none"
      />

      {/* Quiet top-left title & counts */}
      <div className="pointer-events-none fixed top-[74px] left-6 z-10">
        <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">Strings</h2>
        <p className="font-mono-tabular text-xs text-[var(--text-secondary)]">
          {rawNodes.length} nodes · {rawEdges.length} strings
        </p>
      </div>

      {/* Selected Node Preview Card */}
      {selectedNode && !linkMode && (
        <div className="m3-elevated fixed top-[74px] right-5 z-20 w-72 rounded-[24px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--text-secondary)]">{selectedNode.subtitle}</p>
              <h3 className="font-display mt-0.5 truncate text-xl font-semibold text-[var(--text-primary)]">
                {selectedNode.label}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNodeId(null)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
              aria-label="Close node preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 border-t border-[var(--outline-subtle)] pt-3">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Connected ({connectedNodes.length})
            </p>
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {connectedNodes.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No strings attached yet.</p>
              ) : (
                connectedNodes.map((cn) => (
                  <button
                    key={cn.id}
                    type="button"
                    onClick={() => setSelectedNodeId(cn.id)}
                    className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--surface-container)]"
                  >
                    <span className="truncate">{cn.label}</span>
                    <span className="ml-2 text-[10px] text-[var(--text-muted)]">{cn.kind}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSelected(selectedNode)}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <span>
              Open in{' '}
              {selectedNode.kind === 'note'
                ? 'Notes'
                : selectedNode.kind === 'diary'
                  ? 'Diary'
                  : 'Palace'}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Link mode hint */}
      {linkMode && (
        <div className="m3-elevated fixed top-[74px] left-1/2 z-20 -translate-x-1/2 rounded-full px-5 py-2 text-xs font-medium text-[var(--accent-text)] whitespace-nowrap">
          {linkSourceId
            ? 'Click a second note or diary node to weave a string'
            : 'Click a note or diary node to start a new string'}
        </div>
      )}

      {/* Bottom Compact One UI 9 Pill Toolbar */}
      <div className="m3-elevated fixed bottom-20 left-1/2 z-20 flex max-w-[94vw] -translate-x-1/2 items-center gap-2 overflow-x-auto rounded-full px-3 py-2 md:bottom-5">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find node..."
            className="w-32 rounded-full bg-[var(--surface-container)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:w-36"
          />
        </div>

        <div className="h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

        <div className="flex items-center gap-1">
          {kindToggle('note', showNotes, 'Notes', accentHex, () => setShowNotes((v) => !v))}
          {kindToggle('diary', showDiary, 'Diary', diaryHex, () => setShowDiary((v) => !v))}
          {kindToggle('room', showRooms, 'Rooms', roomHex, () => setShowRooms((v) => !v))}
        </div>

        <div className="h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

        <button
          type="button"
          onClick={() => {
            setLinkMode((v) => !v);
            setLinkSourceId(null);
          }}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            linkMode
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
              : 'bg-[var(--surface-container)] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{linkMode ? 'Done Linking' : 'Weave String'}</span>
        </button>

        <button
          type="button"
          onClick={handleResetView}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)] shrink-0"
          title="Center view"
          aria-label="Center view"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

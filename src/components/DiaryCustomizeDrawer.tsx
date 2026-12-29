import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FileText,
  ImagePlus,
  Leaf,
  Loader2,
  Plus,
  RotateCcw,
  RotateCw,
  Sun,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BOOKMARK_COLORS,
  COVER_COLORS,
  CoverPattern,
  CoverSticker,
  DiaryCustomization,
  DiaryPageImage,
  FoilStyle,
  POT_COLORS,
  PlantSize,
  PlantSpecies,
  PotShape,
  QualityTier,
  STICKER_PALETTE,
  StickerIconId,
  SunRayLevel,
  compressPageImage,
} from '../types/diaryCustomization';
import { renderBookCoverTexture } from '../lib/diaryProps';
import { LoadedPdfSummary, loadPdfSummary, renderPdfPageToImage } from '../lib/pdfImport';
import { DiaryPhotoAttachment, PageSide } from '../types/plurality';

interface DiaryCustomizeDrawerProps {
  customization: DiaryCustomization;
  cloudPhotos: DiaryPhotoAttachment[];
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
  currentPageId: string | null;
  activeSide: PageSide;
  onChangeSide: (side: PageSide) => void;
  onUpdate: (updater: (prev: DiaryCustomization) => DiaryCustomization) => void;
  onAddCloudPhoto: (
    pageId: string,
    input: { pageSide: PageSide; dataUrl: string; x: number; y: number; width: number; rotation: number; caption: string },
  ) => Promise<void>;
  onUpdateCloudPhoto: (
    pageId: string,
    photoId: string,
    patch: Pick<DiaryPhotoAttachment, 'pageSide' | 'x' | 'y' | 'width' | 'rotation' | 'caption'>,
  ) => void;
  onDeleteCloudPhoto: (pageId: string, photoId: string) => Promise<void>;
  onClose: () => void;
  onPreviewClosedCover?: () => void;
  onInsertText?: (side: PageSide, text: string) => void;
}

type DrawerTab = 'cover' | 'plant' | 'images' | 'scene';

const FOIL_OPTIONS: { id: FoilStyle; label: string }[] = [
  { id: 'brass', label: 'Brass' },
  { id: 'silver', label: 'Silver' },
  { id: 'rose', label: 'Rose Gold' },
  { id: 'blind', label: 'Embossed' },
];

const PATTERN_OPTIONS: { id: CoverPattern; label: string }[] = [
  { id: 'plain', label: 'Plain' },
  { id: 'frame', label: 'Frame' },
  { id: 'botanical', label: 'Botanical' },
  { id: 'constellation', label: 'Stars' },
  { id: 'grid', label: 'Grid' },
];

const POT_SHAPES: { id: PotShape; label: string }[] = [
  { id: 'terracotta', label: 'Terracotta' },
  { id: 'ceramic', label: 'Ceramic' },
  { id: 'brass', label: 'Brass Stand' },
  { id: 'slate', label: 'Slate Cube' },
];

const SPECIES_OPTIONS: { id: PlantSpecies; label: string }[] = [
  { id: 'monstera', label: 'Monstera' },
  { id: 'succulent', label: 'Succulent' },
  { id: 'fern', label: 'Fern' },
  { id: 'bonsai', label: 'Bonsai' },
];

const SIZE_OPTIONS: { id: PlantSize; label: string }[] = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Medium' },
  { id: 'lg', label: 'Large' },
];

const SUN_OPTIONS: { id: SunRayLevel; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'soft', label: 'Soft' },
  { id: 'golden', label: 'Golden' },
];

const QUALITY_OPTIONS: { id: QualityTier; label: string; hint: string }[] = [
  { id: 'auto', label: 'Auto', hint: 'Matches device power' },
  { id: 'high', label: 'High', hint: 'Crispest ink & shadows' },
  { id: 'smooth', label: 'Smooth', hint: 'Fastest on mobile' },
];

export function DiaryCustomizeDrawer({
  customization,
  cloudPhotos,
  syncStatus,
  currentPageId,
  activeSide,
  onChangeSide,
  onUpdate,
  onAddCloudPhoto,
  onUpdateCloudPhoto,
  onDeleteCloudPhoto,
  onClose,
  onPreviewClosedCover,
  onInsertText,
}: DiaryCustomizeDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('cover');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(
    customization.cover.stickers[0]?.id ?? null,
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loadedPdf, setLoadedPdf] = useState<LoadedPdfSummary | null>(null);
  const [pdfPageNum, setPdfPageNum] = useState(1);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || tab !== 'cover') return;
    renderBookCoverTexture(canvas, customization.cover);
  }, [customization.cover, tab]);

  const selectedSticker =
    customization.cover.stickers.find((s) => s.id === selectedStickerId) || null;

  const localPdfImages = currentPageId
    ? customization.images.filter((img) => img.pageId === currentPageId && img.kind === 'pdf')
    : [];
  const totalSpreadCount = cloudPhotos.length + localPdfImages.length;

  const handleAddSticker = (icon: StickerIconId, tint: string) => {
    const id = `stk_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const count = customization.cover.stickers.length;
    const x = 0.24 + ((count * 0.19) % 0.56);
    const y = count % 2 === 0 ? 0.28 : 0.78;
    const nextSticker: CoverSticker = {
      id,
      icon,
      x,
      y,
      scale: 0.95,
      rotation: ((count % 3) - 1) * 0.12,
      tint,
    };
    onUpdate((prev) => ({
      ...prev,
      cover: {
        ...prev.cover,
        stickers: [...prev.cover.stickers, nextSticker].slice(0, 12),
      },
    }));
    setSelectedStickerId(id);
  };

  const handlePreviewClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!selectedStickerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0.1, Math.min(0.9, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.1, Math.min(0.9, (e.clientY - rect.top) / rect.height));
    onUpdate((prev) => ({
      ...prev,
      cover: {
        ...prev.cover,
        stickers: prev.cover.stickers.map((s) =>
          s.id === selectedStickerId ? { ...s, x: nx, y: ny } : s,
        ),
      },
    }));
  };

  const updateSelectedSticker = (patch: Partial<CoverSticker>) => {
    if (!selectedStickerId) return;
    onUpdate((prev) => ({
      ...prev,
      cover: {
        ...prev.cover,
        stickers: prev.cover.stickers.map((s) =>
          s.id === selectedStickerId ? { ...s, ...patch } : s,
        ),
      },
    }));
  };

  const handleRemoveSticker = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      cover: {
        ...prev.cover,
        stickers: prev.cover.stickers.filter((s) => s.id !== id),
      },
    }));
    if (selectedStickerId === id) {
      setSelectedStickerId(null);
    }
  };

  const handleAddBookmark = () => {
    if (customization.bookmarks.length >= 3) return;
    const nextColor = BOOKMARK_COLORS[customization.bookmarks.length % BOOKMARK_COLORS.length];
    onUpdate((prev) => ({
      ...prev,
      bookmarks: [
        ...prev.bookmarks,
        {
          id: `bm_${Date.now()}`,
          color: nextColor.hex,
          offsetX: (prev.bookmarks.length - 1) * 0.14,
          label: nextColor.name,
        },
      ].slice(0, 3),
    }));
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentPageId) return;
    if (cloudPhotos.length >= 6) {
      setUploadError('This spread already has 6 cloud-synced photos. Remove one to add another.');
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await compressPageImage(file, 560, 125000);
      const count = cloudPhotos.filter((i) => i.pageSide === activeSide).length;
      await onAddCloudPhoto(currentPageId, {
        pageSide: activeSide,
        dataUrl,
        x: 0.5,
        y: Math.min(0.76, 0.42 + count * 0.2),
        width: 0.52,
        rotation: count % 2 === 0 ? -0.04 : 0.04,
        caption: '',
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not add photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSelectPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setPdfNotice(null);
    setPdfBusy(true);
    try {
      const summary = await loadPdfSummary(file);
      setLoadedPdf(summary);
      setPdfPageNum(1);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not open PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handlePinPdfPage = async (alsoInsertText: boolean) => {
    if (!loadedPdf || !currentPageId) return;
    setUploadError(null);
    setPdfNotice(null);
    setPdfBusy(true);
    try {
      const rendered = await renderPdfPageToImage(loadedPdf, pdfPageNum, 620);
      const count = totalSpreadCount;
      const item: DiaryPageImage = {
        id: `pdf_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        pageId: currentPageId,
        side: activeSide,
        dataUrl: rendered.dataUrl,
        x: 0.5,
        y: Math.min(0.74, 0.44 + (count % 3) * 0.16),
        width: 0.62,
        rotation: 0,
        caption: `${rendered.fileName.slice(0, 20)} · p.${rendered.pageNumber}`,
        kind: 'pdf',
        pdfMeta: {
          fileName: rendered.fileName,
          pageNumber: rendered.pageNumber,
          totalPages: rendered.totalPages,
        },
      };
      onUpdate((prev) => ({
        ...prev,
        images: [...prev.images, item].slice(-18),
      }));
      if (alsoInsertText && rendered.textSnippet && onInsertText) {
        onInsertText(activeSide, rendered.textSnippet);
        setPdfNotice(`Pinned PDF page ${rendered.pageNumber} and inserted text.`);
      } else {
        setPdfNotice(`Pinned PDF page ${rendered.pageNumber} onto the ${activeSide} page.`);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not render PDF page.');
    } finally {
      setPdfBusy(false);
    }
  };

  const updateImage = (id: string, patch: Partial<DiaryPageImage>) => {
    onUpdate((prev) => ({
      ...prev,
      images: prev.images.map((img) => (img.id === id ? { ...img, ...patch } : img)),
    }));
  };

  const removeImage = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      images: prev.images.filter((img) => img.id !== id),
    }));
  };

  return (
    <div className="m3-elevated fixed bottom-[164px] left-1/2 z-20 w-[min(780px,94vw)] -translate-x-1/2 rounded-[28px] p-4 md:bottom-[104px]">
      {/* Header + Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--outline-subtle)] pb-3">
        <div className="flex items-center gap-1 overflow-x-auto rounded-full bg-[var(--surface-container)] p-0.5 text-xs">
          {(
            [
              { id: 'cover', label: 'Cover & Ribbons', icon: Bookmark },
              { id: 'plant', label: 'Plant Pot', icon: Leaf },
              { id: 'images', label: 'Photos & PDF', icon: ImagePlus },
              { id: 'scene', label: 'Light & Speed', icon: Sun },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden text-[11px] font-medium text-[var(--text-muted)] sm:inline whitespace-nowrap">
            {syncStatus === 'syncing'
              ? 'Syncing...'
              : syncStatus === 'synced'
                ? 'Synced to cloud'
                : syncStatus === 'offline'
                  ? 'Saved offline'
                  : syncStatus === 'error'
                    ? 'Sync paused'
                    : ''}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customize panel"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="mt-3 max-h-[42vh] overflow-y-auto pr-1">
        {tab === 'cover' && (
          <div className="grid gap-4 md:grid-cols-[176px_1fr]">
            {/* Interactive Cover Preview */}
            <div className="flex flex-col items-center gap-2">
              <canvas
                ref={previewCanvasRef}
                onClick={handlePreviewClick}
                className="w-36 cursor-crosshair rounded-lg border border-[var(--outline-subtle)] shadow-md md:w-44"
                style={{ aspectRatio: '3 / 4' }}
                title="Click to move the selected sticker"
              />
              <p className="text-center text-[10px] leading-tight text-[var(--text-muted)]">
                Tap preview to place selected sticker
              </p>
              {onPreviewClosedCover && (
                <button
                  type="button"
                  onClick={onPreviewClosedCover}
                  className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-text)] hover:opacity-90"
                >
                  View Closed Book
                </button>
              )}
            </div>

            {/* Cover Controls */}
            <div className="space-y-3 text-xs">
              {/* Cover Color */}
              <div>
                <div className="mb-1.5 font-semibold text-[var(--text-secondary)]">Cover Material</div>
                <div className="flex flex-wrap items-center gap-2">
                  {COVER_COLORS.map((c) => {
                    const active = customization.cover.color.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() =>
                          onUpdate((p) => ({ ...p, cover: { ...p.cover, color: c.hex } }))
                        }
                        title={c.name}
                        className="flex items-center gap-1.5 rounded-full bg-[var(--surface-container)] py-1 pl-1 pr-2.5 text-[11px] text-[var(--text-primary)]"
                        style={{
                          outline: active ? '2px solid var(--accent)' : '1px solid var(--outline-subtle)',
                        }}
                      >
                        <span
                          className="h-4 w-4 rounded-full"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title & Subtitle */}
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={customization.cover.title}
                  maxLength={22}
                  onChange={(e) =>
                    onUpdate((p) => ({ ...p, cover: { ...p.cover, title: e.target.value } }))
                  }
                  placeholder="Cover title..."
                  className="rounded-full bg-[var(--surface-container)] px-3.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
                <input
                  type="text"
                  value={customization.cover.subtitle}
                  maxLength={32}
                  onChange={(e) =>
                    onUpdate((p) => ({ ...p, cover: { ...p.cover, subtitle: e.target.value } }))
                  }
                  placeholder="Subtitle..."
                  className="rounded-full bg-[var(--surface-container)] px-3.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </div>

              {/* Foil & Pattern */}
              <div className="flex flex-wrap gap-3">
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">Foil</div>
                  <div className="flex flex-wrap gap-1">
                    {FOIL_OPTIONS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          onUpdate((p) => ({ ...p, cover: { ...p.cover, foil: f.id } }))
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          customization.cover.foil === f.id
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">Pattern</div>
                  <div className="flex flex-wrap gap-1">
                    {PATTERN_OPTIONS.map((pat) => (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() =>
                          onUpdate((p) => ({ ...p, cover: { ...p.cover, pattern: pat.id } }))
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          customization.cover.pattern === pat.id
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Stickers */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Stickers ({customization.cover.stickers.length}/12)
                  </span>
                  {selectedSticker && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Smaller"
                        onClick={() =>
                          updateSelectedSticker({
                            scale: Math.max(0.6, +(selectedSticker.scale - 0.15).toFixed(2)),
                          })
                        }
                        className="rounded-full bg-[var(--surface-container)] p-1 text-[var(--text-primary)]"
                      >
                        <ZoomOut className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Larger"
                        onClick={() =>
                          updateSelectedSticker({
                            scale: Math.min(1.6, +(selectedSticker.scale + 0.15).toFixed(2)),
                          })
                        }
                        className="rounded-full bg-[var(--surface-container)] p-1 text-[var(--text-primary)]"
                      >
                        <ZoomIn className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Rotate left"
                        onClick={() =>
                          updateSelectedSticker({ rotation: selectedSticker.rotation - 0.2 })
                        }
                        className="rounded-full bg-[var(--surface-container)] p-1 text-[var(--text-primary)]"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Rotate right"
                        onClick={() =>
                          updateSelectedSticker({ rotation: selectedSticker.rotation + 0.2 })
                        }
                        className="rounded-full bg-[var(--surface-container)] p-1 text-[var(--text-primary)]"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Remove sticker"
                        onClick={() => handleRemoveSticker(selectedSticker.id)}
                        className="rounded-full bg-[var(--danger-soft)] p-1 text-[var(--danger)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Placed sticker selector chips */}
                {customization.cover.stickers.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1">
                    {customization.cover.stickers.map((stk, i) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => setSelectedStickerId(stk.id)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium capitalize ${
                          selectedStickerId === stk.id
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent)]'
                            : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {i + 1}. {stk.icon}
                      </button>
                    ))}
                  </div>
                )}

                {/* Add new sticker palette */}
                <div className="flex flex-wrap gap-1.5">
                  {STICKER_PALETTE.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={customization.cover.stickers.length >= 12}
                      onClick={() => handleAddSticker(item.id, item.defaultTint)}
                      className="flex items-center gap-1 rounded-full bg-[var(--surface-container)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] disabled:opacity-40"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.defaultTint }}
                      />
                      <span>+ {item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Bookmark Ribbons */}
              <div className="border-t border-[var(--outline-subtle)] pt-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Bookmark Ribbons ({customization.bookmarks.length}/3)
                  </span>
                  <button
                    type="button"
                    disabled={customization.bookmarks.length >= 3}
                    onClick={handleAddBookmark}
                    className="flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Ribbon</span>
                  </button>
                </div>
                <div className="space-y-1.5">
                  {customization.bookmarks.map((bm, idx) => (
                    <div
                      key={bm.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-container)] px-3 py-1.5"
                    >
                      <span className="text-[11px] font-medium text-[var(--text-primary)]">
                        Ribbon {idx + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {BOOKMARK_COLORS.map((bc) => (
                          <button
                            key={bc.hex}
                            type="button"
                            title={bc.name}
                            onClick={() =>
                              onUpdate((p) => ({
                                ...p,
                                bookmarks: p.bookmarks.map((b) =>
                                  b.id === bm.id ? { ...b, color: bc.hex, label: bc.name } : b,
                                ),
                              }))
                            }
                            className="h-4 w-4 rounded-full"
                            style={{
                              backgroundColor: bc.hex,
                              outline:
                                bm.color.toLowerCase() === bc.hex.toLowerCase()
                                  ? '2px solid var(--accent)'
                                  : '1px solid rgba(128,128,128,0.4)',
                              outlineOffset: '1px',
                            }}
                          />
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdate((p) => ({
                              ...p,
                              bookmarks: p.bookmarks.filter((b) => b.id !== bm.id),
                            }))
                          }
                          aria-label="Remove ribbon"
                          className="ml-1 rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'plant' && (
          <div className="space-y-3.5 text-xs">
            <div className="flex items-center justify-between rounded-2xl bg-[var(--surface-container)] px-4 py-2.5">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">Desk Plant</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Placed in the warm sunlight beside your diary
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdate((p) => ({ ...p, plant: { ...p.plant, visible: !p.plant.visible } }))
                }
                className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                  customization.plant.visible
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--surface)] text-[var(--text-secondary)]'
                }`}
              >
                {customization.plant.visible ? 'Shown' : 'Hidden'}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 font-semibold text-[var(--text-secondary)]">Pot Style</div>
                <div className="flex flex-wrap gap-1.5">
                  {POT_SHAPES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        onUpdate((p) => ({ ...p, plant: { ...p.plant, shape: s.id } }))
                      }
                      className={`rounded-full px-3 py-1.5 font-medium ${
                        customization.plant.shape === s.id
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                          : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-[var(--text-secondary)]">Species</div>
                <div className="flex flex-wrap gap-1.5">
                  {SPECIES_OPTIONS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() =>
                        onUpdate((p) => ({ ...p, plant: { ...p.plant, species: sp.id } }))
                      }
                      className={`rounded-full px-3 py-1.5 font-medium ${
                        customization.plant.species === sp.id
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                          : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 font-semibold text-[var(--text-secondary)]">Pot Color</div>
                <div className="flex flex-wrap gap-2">
                  {POT_COLORS.map((c) => {
                    const active = customization.plant.potColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() =>
                          onUpdate((p) => ({ ...p, plant: { ...p.plant, potColor: c.hex } }))
                        }
                        title={c.name}
                        className="flex items-center gap-1.5 rounded-full bg-[var(--surface-container)] py-1 pl-1 pr-2.5 text-[11px] text-[var(--text-primary)]"
                        style={{
                          outline: active ? '2px solid var(--accent)' : '1px solid var(--outline-subtle)',
                        }}
                      >
                        <span className="h-4 w-4 rounded-full" style={{ backgroundColor: c.hex }} />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-[var(--text-secondary)]">Size</div>
                <div className="flex gap-1.5">
                  {SIZE_OPTIONS.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() =>
                        onUpdate((p) => ({ ...p, plant: { ...p.plant, size: sz.id } }))
                      }
                      className={`rounded-full px-3.5 py-1.5 font-medium ${
                        customization.plant.size === sz.id
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                          : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'images' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-container)] p-3">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[var(--text-secondary)]">Add to</span>
                <div className="flex rounded-full bg-[var(--surface)] p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeSide('left')}
                    className={`rounded-full px-3 py-1 font-medium ${
                      activeSide === 'left'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Left Page
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSide('right')}
                    className={`rounded-full px-3 py-1 font-medium ${
                      activeSide === 'right'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Right Page
                  </button>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadImage(e)}
                className="hidden"
              />
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => void handleSelectPdf(e)}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!currentPageId || uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Adding...' : 'Upload Photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={!currentPageId || pdfBusy}
                  onClick={() => pdfInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--accent-soft)] disabled:opacity-50"
                >
                  {pdfBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  )}
                  <span>Add PDF</span>
                </button>
              </div>
            </div>

            {loadedPdf && (
              <div className="space-y-2.5 rounded-2xl bg-[var(--accent-soft)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
                    <span className="truncate font-semibold text-[var(--text-primary)]">
                      {loadedPdf.fileName}.pdf
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={pdfPageNum <= 1 || pdfBusy}
                      onClick={() => setPdfPageNum((n) => Math.max(1, n - 1))}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono-tabular px-1.5 text-[11px] font-medium text-[var(--text-primary)]">
                      Page {pdfPageNum}/{loadedPdf.numPages}
                    </span>
                    <button
                      type="button"
                      disabled={pdfPageNum >= loadedPdf.numPages || pdfBusy}
                      onClick={() => setPdfPageNum((n) => Math.min(loadedPdf.numPages, n + 1))}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoadedPdf(null)}
                      aria-label="Close PDF selector"
                      className="ml-1 flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={() => void handlePinPdfPage(false)}
                    className="rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--accent-contrast)] disabled:opacity-50"
                  >
                    Pin Page on {activeSide === 'left' ? 'Left' : 'Right'}
                  </button>
                  {onInsertText && (
                    <button
                      type="button"
                      disabled={pdfBusy}
                      onClick={() => void handlePinPdfPage(true)}
                      className="rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] disabled:opacity-50"
                    >
                      Pin Page + Insert Text
                    </button>
                  )}
                </div>
              </div>
            )}

            {pdfNotice && (
              <p className="rounded-2xl bg-[var(--surface-container)] px-3.5 py-2 text-[var(--accent-text)]">
                {pdfNotice}
              </p>
            )}

            {uploadError && (
              <p className="rounded-2xl bg-[var(--danger-soft)] px-3.5 py-2 text-[var(--danger)]">
                {uploadError}
              </p>
            )}

            <p className="text-[11px] text-[var(--text-muted)]">
              Polaroid photos ({cloudPhotos.length}/6 on this spread) compress automatically and sync across your devices. Imported PDF pages stay private on this device.
            </p>

            {cloudPhotos.length === 0 && localPdfImages.length === 0 ? (
              <div className="rounded-2xl bg-[var(--surface-container)] p-4 text-center text-[var(--text-muted)]">
                No photos or PDF pages on this spread yet. Upload a photo to sync it across devices.
              </div>
            ) : (
              <div className="space-y-2">
                {cloudPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="grid gap-3 rounded-2xl bg-[var(--surface-container)] p-3 sm:grid-cols-[64px_1fr]"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || 'Diary photo'}
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 rounded-lg object-cover shadow-sm"
                    />
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold capitalize text-[var(--text-primary)]">
                          {photo.pageSide} page · Cloud synced
                        </span>
                        <button
                          type="button"
                          onClick={() => currentPageId && void onDeleteCloudPhoto(currentPageId, photo.id)}
                          className="flex items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--danger)]"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={photo.caption}
                        maxLength={80}
                        onChange={(e) =>
                          currentPageId &&
                          onUpdateCloudPhoto(currentPageId, photo.id, {
                            pageSide: photo.pageSide,
                            x: photo.x,
                            y: photo.y,
                            width: photo.width,
                            rotation: photo.rotation,
                            caption: e.target.value,
                          })
                        }
                        placeholder="Optional Polaroid caption..."
                        className="w-full rounded-full bg-[var(--surface)] px-3 py-1 text-[11px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                      />
                      <div className="grid gap-2 text-[10px] text-[var(--text-muted)] sm:grid-cols-3">
                        <label className="flex items-center gap-2">
                          <span>Size</span>
                          <input
                            type="range"
                            min={0.22}
                            max={0.74}
                            step={0.02}
                            value={photo.width}
                            onChange={(e) =>
                              currentPageId &&
                              onUpdateCloudPhoto(currentPageId, photo.id, {
                                pageSide: photo.pageSide,
                                x: photo.x,
                                y: photo.y,
                                width: parseFloat(e.target.value),
                                rotation: photo.rotation,
                                caption: photo.caption,
                              })
                            }
                            className="w-full accent-[var(--accent)]"
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          <span>Y</span>
                          <input
                            type="range"
                            min={0.22}
                            max={0.82}
                            step={0.02}
                            value={photo.y}
                            onChange={(e) =>
                              currentPageId &&
                              onUpdateCloudPhoto(currentPageId, photo.id, {
                                pageSide: photo.pageSide,
                                x: photo.x,
                                y: parseFloat(e.target.value),
                                width: photo.width,
                                rotation: photo.rotation,
                                caption: photo.caption,
                              })
                            }
                            className="w-full accent-[var(--accent)]"
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          <span>Tilt</span>
                          <input
                            type="range"
                            min={-0.18}
                            max={0.18}
                            step={0.02}
                            value={photo.rotation}
                            onChange={(e) =>
                              currentPageId &&
                              onUpdateCloudPhoto(currentPageId, photo.id, {
                                pageSide: photo.pageSide,
                                x: photo.x,
                                y: photo.y,
                                width: photo.width,
                                rotation: parseFloat(e.target.value),
                                caption: photo.caption,
                              })
                            }
                            className="w-full accent-[var(--accent)]"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
                {localPdfImages.map((img) => (
                  <div
                    key={img.id}
                    className="grid gap-3 rounded-2xl bg-[var(--surface-container)] p-3 sm:grid-cols-[64px_1fr]"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.caption || 'Pinned PDF page'}
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 rounded-lg object-cover shadow-sm"
                    />
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold capitalize text-[var(--text-primary)]">
                          {img.side} page · PDF (this device)
                        </span>
                        <button
                          type="button"
                          onClick={() => removeImage(img.id)}
                          className="flex items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--danger)]"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={img.caption}
                        maxLength={40}
                        onChange={(e) => updateImage(img.id, { caption: e.target.value })}
                        placeholder="Optional caption..."
                        className="w-full rounded-full bg-[var(--surface)] px-3 py-1 text-[11px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                      />
                      <div className="grid gap-2 text-[10px] text-[var(--text-muted)] sm:grid-cols-3">
                        <label className="flex items-center gap-2">
                          <span>Size</span>
                          <input
                            type="range"
                            min={0.22}
                            max={0.74}
                            step={0.02}
                            value={img.width}
                            onChange={(e) => updateImage(img.id, { width: parseFloat(e.target.value) })}
                            className="w-full accent-[var(--accent)]"
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          <span>Y</span>
                          <input
                            type="range"
                            min={0.22}
                            max={0.82}
                            step={0.02}
                            value={img.y}
                            onChange={(e) => updateImage(img.id, { y: parseFloat(e.target.value) })}
                            className="w-full accent-[var(--accent)]"
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          <span>Tilt</span>
                          <input
                            type="range"
                            min={-0.18}
                            max={0.18}
                            step={0.02}
                            value={img.rotation}
                            onChange={(e) => updateImage(img.id, { rotation: parseFloat(e.target.value) })}
                            className="w-full accent-[var(--accent)]"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'scene' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-container)] px-4 py-3">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">Right-Side Sun Rays</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Warm diagonal light shafts and drifting dust motes
                </div>
              </div>
              <div className="flex gap-1">
                {SUN_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdate((p) => ({ ...p, sunRays: opt.id }))}
                    className={`rounded-full px-3 py-1 font-semibold ${
                      customization.sunRays === opt.id
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'bg-[var(--surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-[var(--surface-container)] px-4 py-3">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">Desk Shadows</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Soft directional shadows from the book, pens, lamp, and plant
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdate((p) => ({ ...p, shadows: !p.shadows }))}
                className={`rounded-full px-4 py-1.5 font-semibold ${
                  customization.shadows
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'bg-[var(--surface)] text-[var(--text-secondary)]'
                }`}
              >
                {customization.shadows ? 'On' : 'Off'}
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--surface-container)] px-4 py-3">
              <div className="mb-2 font-semibold text-[var(--text-primary)]">Performance Mode</div>
              <div className="grid gap-2 sm:grid-cols-3">
                {QUALITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdate((p) => ({ ...p, quality: opt.id }))}
                    className={`rounded-2xl px-3 py-2 text-left transition-colors ${
                      customization.quality === opt.id
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'bg-[var(--surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="font-semibold">{opt.label}</div>
                    <div
                      className={`text-[10px] ${
                        customization.quality === opt.id
                          ? 'opacity-85'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {opt.hint}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

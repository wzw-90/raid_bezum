import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getDefaultBossLayout, renderPoster } from './posterRenderer';
import {
  BackgroundItem,
  BossItem,
  FORMAT_DIMENSIONS,
  PosterFormat,
  PosterTextConfig,
  SelectedBoss,
} from './types';

const DEFAULT_TEXT: PosterTextConfig = {
  stampText: 'РЕЙД',
  titleText: 'Рейд на',
  targetText: 'I-3',
  raiderText: '',
  titleSize: 64,
  targetSize: 78,
  raiderSize: 32,
  targetColor: '#ffe629',
};

function resolveAsset(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base.endsWith('/') ? base : `${base}/`}${path.replace(/^\//, '')}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function App() {
  const [bosses, setBosses] = useState<BossItem[]>([]);
  const [backgrounds, setBackgrounds] = useState<BackgroundItem[]>([]);
  const [selectedBgId, setSelectedBgId] = useState<string>('classic-parchment');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'bosses' | 'backgrounds' | 'text'>('bosses');
  const [format, setFormat] = useState<PosterFormat>('landscape');
  const [selectedBosses, setSelectedBosses] = useState<SelectedBoss[]>([]);
  const [activeBossId, setActiveBossId] = useState<string | null>(null);
  const [textConfig, setTextConfig] = useState<PosterTextConfig>(DEFAULT_TEXT);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const parchmentRef = useRef<HTMLImageElement | null>(null);
  const tornPaperRef = useRef<HTMLImageElement | null>(null);
  const bgImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const bossImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [renderTick, setRenderTick] = useState(0);

  // Drag state on canvas
  const dragRef = useRef<{
    bossId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Load bosses manifest + static backgrounds
  useEffect(() => {
    fetch(resolveAsset('data/bosses.json'))
      .then((r) => r.json())
      .then((list: BossItem[]) => {
        setBosses(list);
        // Pre-select 2 bosses on initial load so the user sees a live poster immediately
        if (list.length >= 2) {
          const initial = [list[0], list[1]].map((boss, idx) => ({
            boss,
            ...getDefaultBossLayout(2, idx, 'landscape'),
            flipX: false,
          }));
          setSelectedBosses(initial);
        }
      })
      .catch((err) => console.error('Failed to load bosses.json', err));

    fetch(resolveAsset('data/backgrounds.json'))
      .then((r) => r.json())
      .then((list: BackgroundItem[]) => {
        setBackgrounds(list);
      })
      .catch((err) => console.error('Failed to load backgrounds.json', err));

    loadImage(resolveAsset('assets/bg-parchment.jpg')).then((img) => {
      parchmentRef.current = img;
      bgImagesRef.current.set('classic-parchment', img);
      setRenderTick((t) => t + 1);
    });
    loadImage(resolveAsset('assets/torn-paper.png')).then((img) => {
      tornPaperRef.current = img;
      setRenderTick((t) => t + 1);
    });
  }, []);

  // Load active background image when changed
  useEffect(() => {
    const bgItem = backgrounds.find((b) => b.id === selectedBgId);
    if (!bgItem) return;
    if (bgImagesRef.current.has(bgItem.id)) {
      parchmentRef.current = bgImagesRef.current.get(bgItem.id)!;
      setRenderTick((t) => t + 1);
      return;
    }
    let cancelled = false;
    loadImage(resolveAsset(bgItem.image)).then((img) => {
      if (cancelled) return;
      bgImagesRef.current.set(bgItem.id, img);
      parchmentRef.current = img;
      setRenderTick((t) => t + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedBgId, backgrounds]);

  // Load images for selected bosses
  useEffect(() => {
    let cancelled = false;
    for (const item of selectedBosses) {
      if (!bossImagesRef.current.has(item.boss.id)) {
        loadImage(resolveAsset(item.boss.image)).then((img) => {
          if (cancelled) return;
          bossImagesRef.current.set(item.boss.id, img);
          setRenderTick((t) => t + 1);
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [selectedBosses]);

  // Re-render poster on state or asset changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = FORMAT_DIMENSIONS[format];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      renderPoster(
        ctx,
        format,
        selectedBosses,
        textConfig,
        {
          parchment: parchmentRef.current,
          tornPaper: tornPaperRef.current,
          bossImages: bossImagesRef.current,
        },
        activeBossId
      );
    };

    draw();
    document.fonts?.ready.then(draw);
  }, [format, selectedBosses, textConfig, activeBossId, renderTick]);

  const filteredBosses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bosses;
    return bosses.filter((b) => b.name.toLowerCase().includes(q));
  }, [bosses, search]);

  const selectedIds = useMemo(
    () => new Set(selectedBosses.map((s) => s.boss.id)),
    [selectedBosses]
  );

  const relayout = (items: SelectedBoss[], targetFormat: PosterFormat): SelectedBoss[] =>
    items.map((item, idx) => ({
      ...item,
      ...getDefaultBossLayout(items.length, idx, targetFormat),
    }));

  const toggleBoss = (boss: BossItem) => {
    setSelectedBosses((prev) => {
      const exists = prev.some((s) => s.boss.id === boss.id);
      const next = exists
        ? prev.filter((s) => s.boss.id !== boss.id)
        : [...prev, { boss, x: 0.5, y: 0.5, scale: 1, flipX: false }];
      return relayout(next, format);
    });
    setActiveBossId(boss.id);
  };

  const handleFormatChange = (nextFormat: PosterFormat) => {
    setFormat(nextFormat);
    setSelectedBosses((prev) => relayout(prev, nextFormat));
  };

  const updateBoss = (id: string, patch: Partial<SelectedBoss>) => {
    setSelectedBosses((prev) =>
      prev.map((item) => (item.boss.id === id ? { ...item, ...patch } : item))
    );
  };

  const exportImage = (mime: 'image/png' | 'image/jpeg', ext: 'png' | 'jpg') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Render clean without selection outline
    const ctx = canvas.getContext('2d');
    if (ctx) {
      renderPoster(
        ctx,
        format,
        selectedBosses,
        textConfig,
        {
          parchment: parchmentRef.current,
          tornPaper: tornPaperRef.current,
          bossImages: bossImagesRef.current,
        },
        null
      );
    }
    const url = canvas.toDataURL(mime, 0.94);
    const safeTarget = (textConfig.targetText || 'raid').replace(/[^\wа-яА-ЯёЁ-]+/g, '_');
    const filename = `raid_${safeTarget}_${format}.${ext}`;

    const ipc = (window as unknown as { ipc?: { postMessage: (msg: string) => void } }).ipc;
    if (ipc) {
      ipc.postMessage(JSON.stringify({ action: 'save', filename, dataUrl: url }));
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
    }
    setRenderTick((t) => t + 1);
  };

  const copyToClipboard = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      renderPoster(
        ctx,
        format,
        selectedBosses,
        textConfig,
        {
          parchment: parchmentRef.current,
          tornPaper: tornPaperRef.current,
          bossImages: bossImagesRef.current,
        },
        null
      );
    }
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopyStatus('Скопировано!');
        setTimeout(() => setCopyStatus(null), 2000);
      } catch {
        setCopyStatus('Не удалось скопировать');
        setTimeout(() => setCopyStatus(null), 2000);
      }
      setRenderTick((t) => t + 1);
    }, 'image/png');
  };

  // Pointer dragging on canvas
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      nx: (e.clientX - rect.left) / rect.width,
      ny: (e.clientY - rect.top) / rect.height,
    };
  };

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (selectedBosses.length === 0) return;
    const { nx, ny } = getCanvasCoords(e);
    // Pick closest boss within reasonable radius
    let best: SelectedBoss | null = null;
    let bestDist = 0.22;
    for (let i = selectedBosses.length - 1; i >= 0; i--) {
      const b = selectedBosses[i];
      const d = Math.hypot(b.x - nx, b.y - ny);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    if (!best) {
      setActiveBossId(null);
      return;
    }
    setActiveBossId(best.boss.id);
    dragRef.current = {
      bossId: best.boss.id,
      startX: nx,
      startY: ny,
      origX: best.x,
      origY: best.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const { nx, ny } = getCanvasCoords(e);
    updateBoss(drag.bossId, {
      x: Math.max(0.05, Math.min(0.95, drag.origX + (nx - drag.startX))),
      y: Math.max(0.08, Math.min(0.88, drag.origY + (ny - drag.startY))),
    });
  };

  const onCanvasPointerUp = () => {
    dragRef.current = null;
  };

  const handleCustomBackground = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const customId = `custom-${Date.now()}`;
      const customItem: BackgroundItem = {
        id: customId,
        name: file.name.replace(/\.[^.]+$/, ''),
        image: dataUrl,
      };
      loadImage(dataUrl).then((img) => {
        bgImagesRef.current.set(customId, img);
        setBackgrounds((prev) => [customItem, ...prev]);
        setSelectedBgId(customId);
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div>
            <h1 className="brand-title">БЕЗУМИЕ — РЕЙДЫ</h1>
            <div className="brand-sub">Буйных: {bosses.length} • Фонов: {backgrounds.length}</div>
          </div>
          {selectedBosses.length > 0 && (
            <button
              className="mini-btn"
              onClick={() => {
                setSelectedBosses([]);
                setActiveBossId(null);
              }}
            >
              Очистить ({selectedBosses.length})
            </button>
          )}
        </div>

        <div className="tabs">
          <button
            className={`tab-btn ${activeTab === 'bosses' ? 'active' : ''}`}
            onClick={() => setActiveTab('bosses')}
          >
            Буйные ({selectedBosses.length})
          </button>
          <button
            className={`tab-btn ${activeTab === 'backgrounds' ? 'active' : ''}`}
            onClick={() => setActiveTab('backgrounds')}
          >
            Фон ({backgrounds.length})
          </button>
          <button
            className={`tab-btn ${activeTab === 'text' ? 'active' : ''}`}
            onClick={() => setActiveTab('text')}
          >
            Текст
          </button>
        </div>

        <div className="sidebar-body">
          {activeTab === 'bosses' ? (
            <>
              {selectedBosses.length > 0 && (
                <div className="selected-list">
                  <div className="field-header">
                    <label style={{ fontSize: 11, color: '#9f927e', fontWeight: 700 }}>
                      НА ПОСТЕРЕ (МОЖНО ДВИГАТЬ МЫШКОЙ)
                    </label>
                    <button
                      className="mini-btn"
                      onClick={() => setSelectedBosses((prev) => relayout(prev, format))}
                    >
                      Выровнять
                    </button>
                  </div>
                  {selectedBosses.map((item) => (
                    <div
                      key={item.boss.id}
                      className={`selected-card ${activeBossId === item.boss.id ? 'active' : ''}`}
                      onClick={() => setActiveBossId(item.boss.id)}
                    >
                      <div className="selected-top">
                        <img className="selected-thumb" src={resolveAsset(item.boss.image)} alt={item.boss.name} />
                        <span className="selected-name">{item.boss.name}</span>
                        <button
                          className="mini-btn"
                          title="Отзеркалить"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateBoss(item.boss.id, { flipX: !item.flipX });
                          }}
                        >
                          ⇄
                        </button>
                        <button
                          className="mini-btn"
                          title="Убрать"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBoss(item.boss);
                          }}
                        >
                          ✕
                        </button>
                      </div>
                      <div className="selected-controls">
                        <span>Размер</span>
                        <input
                          type="range"
                          min={0.4}
                          max={1.8}
                          step={0.02}
                          value={item.scale}
                          onChange={(e) =>
                            updateBoss(item.boss.id, { scale: parseFloat(e.target.value) })
                          }
                        />
                        <span>{Math.round(item.scale * 100)}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="search-row">
                <input
                  className="input"
                  type="text"
                  placeholder="Поиск буйного по названию..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button className="mini-btn" onClick={() => setSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              <div className="boss-grid">
                {filteredBosses.map((boss) => {
                  const isChecked = selectedIds.has(boss.id);
                  return (
                    <button
                      key={boss.id}
                      type="button"
                      className={`boss-card ${isChecked ? 'checked' : ''}`}
                      onClick={() => toggleBoss(boss)}
                    >
                      <span className="boss-check">{isChecked ? '✓' : ''}</span>
                      <img
                        className="boss-thumb"
                        src={resolveAsset(boss.image)}
                        alt={boss.name}
                        loading="lazy"
                      />
                      <span className="boss-name">{boss.name}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : activeTab === 'backgrounds' ? (
            <>
              <div className="field-header">
                <label style={{ fontSize: 11, color: '#9f927e', fontWeight: 700 }}>
                  КОМНАТЫ И ФОНЫ ({backgrounds.length})
                </label>
                <label className="mini-btn" style={{ cursor: 'pointer' }}>
                  + Свой фон
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleCustomBackground}
                  />
                </label>
              </div>
              <div className="bg-grid">
                {backgrounds.map((bg) => {
                  const isChecked = selectedBgId === bg.id;
                  const thumbSrc = bg.image.startsWith('data:')
                    ? bg.image
                    : resolveAsset(bg.image);
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      className={`bg-card ${isChecked ? 'checked' : ''}`}
                      onClick={() => setSelectedBgId(bg.id)}
                    >
                      <span className="boss-check">{isChecked ? '✓' : ''}</span>
                      <img className="bg-thumb" src={thumbSrc} alt={bg.name} loading="lazy" />
                      <span className="bg-name">{bg.name}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label>Штамп на бумаге (справа вверху)</label>
                <input
                  className="input"
                  value={textConfig.stampText}
                  onChange={(e) => setTextConfig({ ...textConfig, stampText: e.target.value })}
                />
              </div>

              <div className="field">
                <label>Заголовок</label>
                <input
                  className="input"
                  value={textConfig.titleText}
                  onChange={(e) => setTextConfig({ ...textConfig, titleText: e.target.value })}
                />
              </div>

              <div className="field">
                <div className="field-header">
                  <label>Цель / Код рейда</label>
                  <button
                    className="mini-btn"
                    type="button"
                    onClick={() => {
                      const names = selectedBosses.map((s) => s.boss.name).join(' + ');
                      if (names) {
                        setTextConfig({ ...textConfig, targetText: names });
                      }
                    }}
                  >
                    Из выбранных
                  </button>
                </div>
                <textarea
                  className="textarea"
                  value={textConfig.targetText}
                  onChange={(e) => setTextConfig({ ...textConfig, targetText: e.target.value })}
                />
              </div>

              <div className="field">
                <label>Рейдер / Подпись</label>
                <input
                  className="input"
                  placeholder="Необязательно (например: рейдер Ник)"
                  value={textConfig.raiderText}
                  onChange={(e) => setTextConfig({ ...textConfig, raiderText: e.target.value })}
                />
              </div>

              <div className="sliders-grid">
                <label>
                  Заголовок: {textConfig.titleSize}px
                  <input
                    type="range"
                    min={32}
                    max={96}
                    value={textConfig.titleSize}
                    onChange={(e) =>
                      setTextConfig({ ...textConfig, titleSize: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Цель: {textConfig.targetSize}px
                  <input
                    type="range"
                    min={34}
                    max={120}
                    value={textConfig.targetSize}
                    onChange={(e) =>
                      setTextConfig({ ...textConfig, targetSize: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Подпись: {textConfig.raiderSize}px
                  <input
                    type="range"
                    min={18}
                    max={52}
                    value={textConfig.raiderSize}
                    onChange={(e) =>
                      setTextConfig({ ...textConfig, raiderSize: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Цвет цели
                  <input
                    type="color"
                    value={textConfig.targetColor}
                    onChange={(e) => setTextConfig({ ...textConfig, targetColor: e.target.value })}
                    style={{ width: '100%', height: 28, border: 'none', background: 'transparent' }}
                  />
                </label>
              </div>

              <button className="mini-btn" onClick={() => setTextConfig(DEFAULT_TEXT)}>
                Сбросить текст к стандарту
              </button>
            </>
          )}
        </div>
      </aside>

      <main className="workspace">
        <header className="toolbar">
          <div className="format-group">
            {(['landscape', 'portrait'] as PosterFormat[]).map((fmt) => (
              <button
                key={fmt}
                className={`format-btn ${format === fmt ? 'active' : ''}`}
                onClick={() => handleFormatChange(fmt)}
              >
                {FORMAT_DIMENSIONS[fmt].label}
              </button>
            ))}
          </div>

          <div className="export-group">
            <button className="btn-secondary" onClick={copyToClipboard}>
              {copyStatus ?? 'Копировать'}
            </button>
            <button className="btn-secondary" onClick={() => exportImage('image/jpeg', 'jpg')}>
              Скачать JPG
            </button>
            <button className="btn-primary" onClick={() => exportImage('image/png', 'png')}>
              Скачать PNG
            </button>
          </div>
        </header>

        <div className="canvas-stage">
          <canvas
            ref={canvasRef}
            className="poster-canvas"
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerUp}
            onPointerCancel={onCanvasPointerUp}
          />
          <div className="stage-hint">
            Совет: перетаскивайте буйных прямо на постере, чтобы точно настроить композицию
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;

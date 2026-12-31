import React from 'react';

export interface IqdBanknote {
  value: number;
  label: string;
  image: string;
}

export const IQD_BANKNOTES: IqdBanknote[] = [
  { value: 250, label: '250 د.ع', image: '/iqd/iqd_250.webp' },
  { value: 500, label: '500 د.ع', image: '/iqd/iqd_500.webp' },
  { value: 1000, label: '1,000 د.ع', image: '/iqd/iqd_1000.webp' },
  { value: 5000, label: '5,000 د.ع', image: '/iqd/iqd_5000.webp' },
  { value: 10000, label: '10,000 د.ع', image: '/iqd/iqd_10000.webp' },
  { value: 25000, label: '25,000 د.ع', image: '/iqd/iqd_25000.webp' },
  { value: 50000, label: '50,000 د.ع', image: '/iqd/iqd_50000.webp' },
];

const DESC_BANKNOTES = [...IQD_BANKNOTES].sort((a, b) => b.value - a.value);

export function getIqdBanknoteImage(amount?: number | null): string | null {
  if (!amount || amount <= 0) return null;
  const exact = IQD_BANKNOTES.find((b) => b.value === Number(amount));
  if (exact) return exact.image;
  const fallback = DESC_BANKNOTES.find((b) => Number(amount) >= b.value);
  return fallback ? fallback.image : IQD_BANKNOTES[0].image;
}

/**
 * تفكيك أي مبلغ بالدينار العراقي إلى الأوراق النقدية المكوّنة له (مثلاً 3000 -> 3 × 1000)
 */
export function decomposeIqdAmount(amount: number): Array<{ note: IqdBanknote; count: number }> {
  let rem = Math.floor(Number(amount) || 0);
  if (rem <= 0) return [];
  const result: Array<{ note: IqdBanknote; count: number }> = [];
  for (const note of DESC_BANKNOTES) {
    if (rem >= note.value) {
      const count = Math.floor(rem / note.value);
      result.push({ note, count });
      rem -= count * note.value;
    }
  }
  return result;
}

export function IqdBanknotePreview({
  amount,
  caption = 'ستظهر هذه العملات للسائق مع إشعار المكافأة',
}: {
  amount: number;
  caption?: string;
}) {
  const parts = decomposeIqdAmount(amount);
  if (parts.length === 0) return null;

  return (
    <div
      style={{
        marginBottom: 12,
        padding: 12,
        borderRadius: 14,
        background: 'var(--bg-page)',
        border: '1px solid var(--border)',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 10,
        }}
      >
        {parts.map(({ note, count }) => {
          const stackCount = Math.min(count, 4);
          return (
            <div
              key={note.value}
              style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                paddingTop: (stackCount - 1) * 5,
                paddingRight: (stackCount - 1) * 6,
              }}
            >
              {Array.from({ length: stackCount }).map((_, idx) => (
                <img
                  key={idx}
                  src={note.image}
                  alt={note.label}
                  style={{
                    width: parts.length === 1 ? 156 : 114,
                    height: parts.length === 1 ? 74 : 56,
                    objectFit: 'contain',
                    borderRadius: 7,
                    position: idx === stackCount - 1 ? 'relative' : 'absolute',
                    top: idx * 5,
                    right: idx * 6,
                    boxShadow: '0 4px 10px rgba(15, 23, 42, 0.14)',
                    background: '#fff',
                  }}
                />
              ))}
              {count > 1 && (
                <span
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: -6,
                    background: 'var(--primary)',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 900,
                    padding: '2px 7px',
                    borderRadius: 999,
                    boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                    direction: 'ltr',
                  }}
                >
                  ×{count}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {caption && (
        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 8, fontWeight: 600 }}>
          {caption}
        </div>
      )}
    </div>
  );
}

interface IqdDenominationPickerProps {
  selectedAmount: number;
  onSelect: (value: number) => void;
  title?: string;
  compact?: boolean;
}

export default function IqdDenominationPicker({
  selectedAmount,
  onSelect,
  title = 'اضغط على العملة لإضافتها (يمكن التكرار مثل 2,000 أو 3,000)',
  compact = false,
}: IqdDenominationPickerProps) {
  const safeAmount = Math.max(0, Math.floor(Number(selectedAmount) || 0));
  const breakdown = decomposeIqdAmount(safeAmount);
  const countMap = new Map<number, number>(breakdown.map((p) => [p.note.value, p.count]));

  const handleAdd = (val: number) => {
    onSelect(safeAmount + val);
  };

  const handleSubtract = (val: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = Math.max(0, safeAmount - val);
    onSelect(next);
  };

  return (
    <div style={{ marginBottom: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
          {title}
        </span>
        {safeAmount > 0 && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 800,
                color: '#047857',
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                padding: '2px 9px',
                borderRadius: 999,
              }}
            >
              المجموع: {safeAmount.toLocaleString('en-US')} د.ع
            </span>
            <button
              type="button"
              onClick={() => onSelect(0)}
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: '#dc2626',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                padding: '2px 8px',
                borderRadius: 999,
                cursor: 'pointer',
              }}
              title="تصفير المبلغ"
            >
              تصفير
            </button>
          </div>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact
            ? 'repeat(auto-fill, minmax(98px, 1fr))'
            : 'repeat(auto-fill, minmax(122px, 1fr))',
          gap: 8,
        }}
      >
        {IQD_BANKNOTES.map((note) => {
          const count = countMap.get(note.value) || 0;
          const isSelected = count > 0;
          const canSubtract = safeAmount >= note.value;

          return (
            <div
              key={note.value}
              onClick={() => handleAdd(note.value)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleAdd(note.value);
                }
              }}
              title={`اضغط لإضافة ${note.label}`}
              style={{
                position: 'relative',
                padding: 6,
                borderRadius: 12,
                border: isSelected
                  ? '2px solid var(--primary)'
                  : '1.5px solid var(--border)',
                background: isSelected
                  ? 'var(--primary-bg)'
                  : 'var(--bg-page)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                transition: 'all 0.16s ease',
                userSelect: 'none',
                boxShadow: isSelected
                  ? '0 6px 16px -6px rgba(92, 115, 255, 0.35)'
                  : 'none',
              }}
            >
              {isSelected && (
                <span
                  style={{
                    position: 'absolute',
                    top: 4,
                    left: 4,
                    minWidth: 22,
                    height: 20,
                    padding: '0 6px',
                    borderRadius: 999,
                    background: 'var(--primary)',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 900,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 2,
                    direction: 'ltr',
                  }}
                >
                  ×{count}
                </span>
              )}

              <img
                src={note.image}
                alt={note.label}
                loading="lazy"
                style={{
                  width: '100%',
                  height: compact ? 42 : 52,
                  objectFit: 'contain',
                  borderRadius: 6,
                  display: 'block',
                }}
              />

              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 4,
                  marginTop: 2,
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAdd(note.value);
                  }}
                  aria-label={`إضافة ${note.label}`}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 7,
                    border: 'none',
                    background: 'var(--primary)',
                    color: '#fff',
                    fontSize: 14,
                    fontWeight: 900,
                    lineHeight: 1,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  +
                </button>

                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: isSelected ? 'var(--primary)' : 'var(--text-primary)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {note.label}
                </span>

                <button
                  type="button"
                  disabled={!canSubtract}
                  onClick={(e) => handleSubtract(note.value, e)}
                  aria-label={`إنقاص ${note.label}`}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 7,
                    border: '1px solid var(--border)',
                    background: canSubtract ? '#fef2f2' : 'transparent',
                    color: canSubtract ? '#dc2626' : 'var(--text-muted)',
                    fontSize: 14,
                    fontWeight: 900,
                    lineHeight: 1,
                    cursor: canSubtract ? 'pointer' : 'not-allowed',
                    opacity: canSubtract ? 1 : 0.4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  −
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

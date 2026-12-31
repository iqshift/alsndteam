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

export function getIqdBanknoteImage(amount?: number | null): string | null {
  if (!amount) return null;
  const exact = IQD_BANKNOTES.find((b) => b.value === Number(amount));
  return exact ? exact.image : null;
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
  title = 'اختر فئة العملة (الدينار العراقي)',
  compact = false,
}: IqdDenominationPickerProps) {
  const selectedNote = IQD_BANKNOTES.find((b) => b.value === selectedAmount);

  return (
    <div style={{ marginBottom: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        }}
      >
        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
          {title}
        </span>
        {selectedNote && (
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 800,
              color: '#047857',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              padding: '2px 8px',
              borderRadius: 999,
            }}
          >
            المختارة: {selectedNote.label}
          </span>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact
            ? 'repeat(auto-fill, minmax(96px, 1fr))'
            : 'repeat(auto-fill, minmax(118px, 1fr))',
          gap: 8,
        }}
      >
        {IQD_BANKNOTES.map((note) => {
          const isSelected = selectedAmount === note.value;
          return (
            <button
              key={note.value}
              type="button"
              onClick={() => onSelect(note.value)}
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
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: 'var(--primary)',
                    color: '#fff',
                    fontSize: 11,
                    fontWeight: 900,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 2,
                  }}
                >
                  ✓
                </span>
              )}
              <img
                src={note.image}
                alt={note.label}
                loading="lazy"
                style={{
                  width: '100%',
                  height: compact ? 44 : 54,
                  objectFit: 'contain',
                  borderRadius: 6,
                  display: 'block',
                }}
              />
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  color: isSelected ? 'var(--primary)' : 'var(--text-primary)',
                }}
              >
                {note.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

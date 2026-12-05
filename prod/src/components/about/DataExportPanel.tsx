import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import type { BogorZone } from '@/api/types';
import { ZONES } from '@/api/types';
import { downloadExport, exportUrl, type ExportFormat } from '@/api/endpoints';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Inputs';
import { useToast } from '@/components/ui/Toast';
import { formatIdNumber } from '@/lib/format';

function useStaticSize(file: string): number | null {
  const [size, setSize] = useState<number | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/data/${file}`, { method: 'HEAD', signal: ctrl.signal })
      .then((r) => {
        const n = Number(r.headers.get('content-length'));
        if (r.ok && n > 0) setSize(n);
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [file]);
  return size;
}

function formatBytes(n: number): string {
  return n >= 1024 * 1024 ? `${formatIdNumber(n / (1024 * 1024), 1)} MB` : `${formatIdNumber(n / 1024, 0)} KB`;
}

/**
 * Working export panel (§10, closes TD-04). Downloads go to `/api/v1/export/kecamatan`; when the
 * backend is down the same files are produced from the static mirror.
 */
export function DataExportPanel() {
  const [zona, setZona] = useState<BogorZone | ''>('');
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const toast = useToast();
  const geoSize = useStaticSize('kecamatan.geojson');

  const run = async (format: ExportFormat) => {
    setBusy(format);
    try {
      await downloadExport(format, zona || undefined);
      toast.show('Berkas diunduh');
    } catch {
      toast.show('Unduhan gagal. Coba lagi');
    } finally {
      setBusy(null);
    }
  };

  const rows: { format: ExportFormat; title: string; ext: string; meta: string; action: string }[] = [
    {
      format: 'geojson',
      title: 'GeoJSON, 40 kecamatan',
      ext: '.geojson',
      meta: `MultiPolygon, WGS84 (EPSG:4326)${geoSize && !zona ? ` · ${formatBytes(geoSize)}` : ''}`,
      action: 'Unduh GeoJSON',
    },
    { format: 'csv', title: 'CSV, atribut', ext: '.csv', meta: 'Kode, nama, zona, luas, peringkat, titik pusat, ciri, profil', action: 'Unduh CSV' },
  ];

  return (
    <div className="rounded-card border border-hairline bg-surface">
      <div className="flex flex-col gap-3 border-b border-hairline px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-caption text-ink-2">Pilih cakupan zona sebelum mengunduh</p>
        <Select label="Zona" value={zona} onChange={(e) => setZona(e.target.value as BogorZone | '')} wrapperClassName="sm:w-60">
          <option value="">Semua zona</option>
          {ZONES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </Select>
      </div>
      <ul className="divide-y divide-hairline">
        {rows.map((r) => (
          <li key={r.format} className="flex min-h-14 flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col">
              <span className="text-body font-medium text-ink-1">
                {r.title} <span className="font-normal text-ink-3">{r.ext}</span>
              </span>
              <span className="text-meta text-ink-3">{r.meta}</span>
            </div>
            <Button
              variant="secondary"
              onClick={() => void run(r.format)}
              disabled={busy !== null}
              aria-busy={busy === r.format}
              data-href={exportUrl(r.format, zona || undefined)}
            >
              <Download size={16} strokeWidth={1.5} aria-hidden />
              {busy === r.format ? 'Mengunduh…' : r.action}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
